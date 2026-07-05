-- ============================================================================
-- KPSF Grantee Evaluation Agent — Database Schema (Migration 0001)
-- ----------------------------------------------------------------------------
-- HOW TO RUN:
--   Supabase Dashboard → SQL Editor → New query → paste this entire file → Run
--
-- This migration is idempotent — safe to re-run.
--
-- EMBEDDING DIMENSIONS:
--   Default is 1536 (OpenAI text-embedding-3-small).
--   If you switch to Voyage voyage-3-lite (512) or another model, change
--   the vector(1536) declarations below BEFORE ingesting any documents.
-- ============================================================================

-- ── Extensions ──────────────────────────────────────────────────────────────
create extension if not exists vector;        -- pgvector for RAG
create extension if not exists pgcrypto;      -- gen_random_uuid()

-- ── ENUM: document types ────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_type where typname = 'document_type') then
    create type document_type as enum (
      'proposal',
      'annual_report',
      'audited_financials',
      'supporting'
    );
  end if;
end$$;

-- ── ENUM: processing status ─────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_type where typname = 'processing_status') then
    create type processing_status as enum (
      'uploaded',
      'parsing',
      'chunking',
      'embedding',
      'ready',
      'failed'
    );
  end if;
end$$;

-- ============================================================================
-- 1. GRANTEES — one row per NGO under evaluation
-- ============================================================================
create table if not exists grantees (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ============================================================================
-- 2. DOCUMENTS — uploaded PDFs, one row per file
-- ============================================================================
create table if not exists documents (
  id            uuid primary key default gen_random_uuid(),
  grantee_id    uuid not null references grantees(id) on delete cascade,
  filename      text not null,
  document_type document_type not null default 'supporting',
  raw_text      text,                          -- full extracted text
  page_count    integer,
  status        processing_status not null default 'uploaded',
  error_message text,                          -- populated when status = 'failed'
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists idx_documents_grantee on documents(grantee_id);

-- ============================================================================
-- 3. CHUNKS — 500–800 token slices of documents, embedded for retrieval
-- ============================================================================
create table if not exists chunks (
  id               uuid primary key default gen_random_uuid(),
  document_id      uuid not null references documents(id) on delete cascade,
  chunk_index      integer not null,           -- order within document
  text             text not null,
  token_count      integer,
  embedding        vector(1536),               -- ⚠ match your embedding model dims
  source_reference text,                       -- e.g. "annual_report.pdf, p.12"
  page_number      integer,
  created_at       timestamptz not null default now()
);

create index if not exists idx_chunks_document on chunks(document_id);

-- ANN index for cosine similarity search (HNSW: good recall, no training step)
create index if not exists idx_chunks_embedding
  on chunks using hnsw (embedding vector_cosine_ops);

-- ============================================================================
-- 4. KPSF PRIORITY CORPUS — the foundation's strategy/priority statements,
--    embedded so NGO content can be semantically compared against them
-- ============================================================================
create table if not exists kpsf_priority_corpus (
  id         uuid primary key default gen_random_uuid(),
  text       text not null,
  category   text not null,                    -- e.g. 'education', 'livelihoods'
  weight     numeric not null default 1.0,     -- priority weighting for ranking
  embedding  vector(1536),
  created_at timestamptz not null default now()
);

create index if not exists idx_kpsf_corpus_embedding
  on kpsf_priority_corpus using hnsw (embedding vector_cosine_ops);

-- ============================================================================
-- 5. FINANCIAL METRICS — deterministic, code-computed numbers.
--    The LLM NEVER writes here; only backend calculation code does.
-- ============================================================================
create table if not exists financial_metrics (
  id                       uuid primary key default gen_random_uuid(),
  grantee_id               uuid not null references grantees(id) on delete cascade,
  fiscal_year              text,
  total_income             numeric,
  total_expenditure        numeric,
  total_budget             numeric,
  requested_grant_amount   numeric,
  grant_dependency_ratio   numeric,   -- requested_grant / total_budget
  funding_concentration    numeric,   -- top-donor share of income (HHI or top-1 %)
  months_of_runway         numeric,   -- reserves / avg monthly expenditure
  surplus_ratio            numeric,   -- (income - expenditure) / income
  source_figures           jsonb not null default '{}'::jsonb,  -- raw extracted line items w/ citations
  computed_at              timestamptz not null default now(),
  unique (grantee_id, fiscal_year)
);

create index if not exists idx_finmetrics_grantee on financial_metrics(grantee_id);

-- ============================================================================
-- 6. EVALUATIONS — full evaluation output per grantee run
-- ============================================================================
create table if not exists evaluations (
  id                  uuid primary key default gen_random_uuid(),
  grantee_id          uuid not null references grantees(id) on delete cascade,
  -- Five-vector scores:
  -- { organisation:{score,reason,evidence,citations[]}, leadership:{...},
  --   finance:{...}, impact:{...}, alignment:{...} }
  scores              jsonb not null default '{}'::jsonb,
  -- [{ category:'financial'|'governance'|'execution'|'dependency'|'missing_info',
  --    severity:'low'|'medium'|'high', detail, evidence, citation }]
  risks               jsonb not null default '[]'::jsonb,
  -- [{ question, rationale }]
  generated_questions jsonb not null default '[]'::jsonb,
  -- Strategic brief sections (plain-English memo)
  brief               jsonb not null default '{}'::jsonb,
  overall_alignment   numeric,       -- 0–100 composite used for ranking
  model_used          text,
  status              processing_status not null default 'ready',
  created_at          timestamptz not null default now()
);

create index if not exists idx_evaluations_grantee on evaluations(grantee_id);
create index if not exists idx_evaluations_alignment on evaluations(overall_alignment desc);

-- ============================================================================
-- 7. updated_at trigger for grantees
-- ============================================================================
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end$$;

drop trigger if exists trg_grantees_updated on grantees;
create trigger trg_grantees_updated
  before update on grantees
  for each row execute function set_updated_at();

-- ============================================================================
-- 8. RPC: match_chunks — RAG retrieval over a grantee's documents
-- ============================================================================
create or replace function match_chunks(
  query_embedding vector(1536),
  p_grantee_id    uuid,
  match_count     int default 12,
  min_similarity  float default 0.1
)
returns table (
  id               uuid,
  document_id      uuid,
  text             text,
  source_reference text,
  page_number      integer,
  similarity       float
)
language sql stable as $$
  select
    c.id,
    c.document_id,
    c.text,
    c.source_reference,
    c.page_number,
    1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  join documents d on d.id = c.document_id
  where d.grantee_id = p_grantee_id
    and c.embedding is not null
    and 1 - (c.embedding <=> query_embedding) >= min_similarity
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- ============================================================================
-- 9. RPC: match_kpsf_priorities — retrieve relevant KPSF priority statements
-- ============================================================================
create or replace function match_kpsf_priorities(
  query_embedding vector(1536),
  match_count     int default 8,
  min_similarity  float default 0.1
)
returns table (
  id         uuid,
  text       text,
  category   text,
  weight     numeric,
  similarity float
)
language sql stable as $$
  select
    k.id,
    k.text,
    k.category,
    k.weight,
    1 - (k.embedding <=> query_embedding) as similarity
  from kpsf_priority_corpus k
  where k.embedding is not null
    and 1 - (k.embedding <=> query_embedding) >= min_similarity
  order by k.embedding <=> query_embedding
  limit match_count;
$$;

-- ============================================================================
-- 10. Row Level Security
--     MVP runs server-side with the service-role key (bypasses RLS).
--     RLS is enabled with no public policies so the anon key exposes nothing.
-- ============================================================================
alter table grantees             enable row level security;
alter table documents            enable row level security;
alter table chunks               enable row level security;
alter table kpsf_priority_corpus enable row level security;
alter table financial_metrics    enable row level security;
alter table evaluations          enable row level security;

-- ============================================================================
-- 11. Seed: KPSF priority corpus (placeholder statements — replace with the
--     foundation's real strategy text; embeddings are backfilled by the app)
-- ============================================================================
insert into kpsf_priority_corpus (text, category, weight)
select * from (values
  ('KPSF prioritises education access and learning outcomes for underserved children in India, with emphasis on foundational literacy and numeracy.', 'education', 1.0),
  ('KPSF supports sustainable livelihoods programmes that build long-term earning capacity, especially for women and rural youth.', 'livelihoods', 1.0),
  ('KPSF values strong, transparent governance: independent boards, audited financials, and clear leadership succession.', 'governance', 1.0),
  ('KPSF prefers grantees with a credible path to scale or systems-level change rather than isolated pilot projects.', 'impact', 1.0),
  ('KPSF favours organisations that are not overly dependent on a single funder and demonstrate diversified, sustainable funding.', 'financial_sustainability', 1.0)
) as seed(text, category, weight)
where not exists (select 1 from kpsf_priority_corpus);

-- ============================================================================
-- Done. Verify with:
--   select table_name from information_schema.tables where table_schema='public';
-- ============================================================================
