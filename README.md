# KPSF Grantee Evaluation Agent

AI-powered due diligence assistant for the **KP Singh Foundation**. Upload an NGO's proposal, annual report and audited financials — get a board-ready evaluation brief in 60–90 seconds: strategic summary, risk profile, five-vector alignment scores, and sharp pre-funding questions. Every claim is cited to a source document; every financial number is computed deterministically in code, never by the LLM.

## Tech stack

Next.js 15 (App Router, TypeScript), Tailwind CSS, Supabase PostgreSQL + pgvector for RAG, Claude for reasoning (behind a swappable `ModelProvider` abstraction), OpenAI/Voyage embeddings (behind an `EmbeddingProvider` abstraction). Vercel-deploy ready.

## Setup

1. **Create a Supabase project** at supabase.com.
2. **Run the migration**: open the SQL Editor in your Supabase dashboard, paste the entire contents of [`supabase/migrations/0001_kpsf_schema.sql`](supabase/migrations/0001_kpsf_schema.sql), and run it. It's idempotent — safe to re-run.
3. **Configure env**: `cp .env.example .env.local` and fill in your Supabase URL/keys, `ANTHROPIC_API_KEY`, and an embedding provider key.
4. **Install & run**:

```bash
npm install
npm run dev
```

5. Visit `http://localhost:3000/api/health` to verify the database connection.

> **Embedding dimensions**: the schema defaults to `vector(1536)` for OpenAI `text-embedding-3-small`. If you use Voyage `voyage-3-lite` (512 dims), edit the `vector(1536)` declarations in the migration **before** ingesting documents.

## Project structure

```
supabase/migrations/     Single-file SQL schema — run in Supabase SQL editor
src/
  app/                   Pages (dashboard, upload, evaluation) + API routes
    api/health           Env + DB connectivity check
    api/ingest           PDF ingestion pipeline (Phase 2)
    api/evaluate         Five-vector evaluation engine (Phase 4)
  components/            AppShell, ScoreRing, RiskBadge, upload UI
  lib/
    config.ts            Validated env config (fail fast)
    types.ts             Domain types mirroring the DB schema
    supabase/server.ts   Server-only Supabase client
    ai/provider.ts       ModelProvider abstraction (swap Claude later)
    ai/claude.ts         Claude adapter (JSON-mode prefill)
    ai/embeddings.ts     OpenAI/Voyage embedding service layer
    ai/prompts.ts        Evaluation / brief / question prompt library
    data/grantees.ts     Data-access layer
```

## Build phases

- [x] **Phase 1** — App structure, Supabase schema, UI layout
- [x] **Phase 2** — Ingestion: upload → parse PDF → chunk → embed → store
- [x] **Phase 3** — RAG retrieval (multi-query search, context assembly, citation guard)
- [x] **Phase 4** — Evaluation engine + deterministic financial calculations
- [x] **Phase 5** — Ranking leaderboard, evaluation-page polish, board memo

## Core principles

1. **No hallucinated numbers** — ratios (grant dependency, funding concentration, runway) are computed in backend code from extracted figures with citations; the LLM only quotes them.
2. **Evidence or silence** — every claim cites a source document; missing evidence returns "insufficient information".
3. **Swappable AI** — model and embedding providers sit behind interfaces; changing vendors is a one-line change.
