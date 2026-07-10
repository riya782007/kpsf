import { NextRequest, NextResponse } from "next/server";
import { getModelProvider } from "@/lib/ai/provider";
import { retrieveChunks } from "@/lib/rag/retrieval";
import { assembleChunkContext } from "@/lib/rag/context";
import { getFinancialMetrics } from "@/lib/data/rank";
import { getGrantee } from "@/lib/data/grantees";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/chat — NotebookLM-style Q&A over a grantee's documents.
 * Body: { grantee_id, question, history?: [{ role: "user"|"assistant", content }] }
 *
 * Grounding rules match the evaluation engine: answer only from retrieved
 * document excerpts + pre-computed financial metrics, cite sources, and say
 * so when the documents don't contain the answer.
 */

const CHAT_SYSTEM = `You are a due-diligence analyst for the KP Singh Foundation (KPSF), answering questions about ONE specific NGO based on its uploaded documents.

STRICT RULES:
1. Answer ONLY from the document excerpts and pre-computed financial metrics provided. No outside knowledge about the organisation.
2. Cite the source after each factual claim, in square brackets, e.g. [annual_report.pdf, p.12].
3. Financial figures: quote the pre-computed metrics verbatim. Never calculate new numbers.
4. If the documents don't contain the answer, say plainly: "The uploaded documents don't cover this." Then suggest it as a question for the NGO.
5. Be concise and direct — 2 to 6 sentences for most answers. Plain English, no filler.`;

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: NextRequest) {
  let body: {
    grantee_id?: string;
    question?: string;
    history?: ChatMessage[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const granteeId = body.grantee_id?.trim();
  const question = body.question?.trim();
  if (!granteeId || !question) {
    return NextResponse.json(
      { error: "grantee_id and question are required." },
      { status: 400 }
    );
  }
  if (question.length > 1000) {
    return NextResponse.json(
      { error: "Question too long (max 1000 characters)." },
      { status: 400 }
    );
  }

  const grantee = await getGrantee(granteeId).catch(() => null);
  if (!grantee) {
    return NextResponse.json({ error: "Grantee not found." }, { status: 404 });
  }

  try {
    // Retrieve relevant chunks for this question
    const chunks = await retrieveChunks(granteeId, question, 10, 0.05);
    const context = assembleChunkContext(chunks, 8000);

    const metrics = await getFinancialMetrics(granteeId).catch(() => null);
    const metricsBlock = metrics
      ? JSON.stringify(
          {
            fiscal_year: metrics.fiscal_year,
            total_income: metrics.total_income,
            total_expenditure: metrics.total_expenditure,
            total_budget: metrics.total_budget,
            requested_grant_amount: metrics.requested_grant_amount,
            grant_dependency_ratio: metrics.grant_dependency_ratio,
            funding_concentration: metrics.funding_concentration,
            months_of_runway: metrics.months_of_runway,
            surplus_ratio: metrics.surplus_ratio,
          },
          null,
          2
        )
      : "not computed yet";

    // Keep only the recent turns to bound prompt size
    const history = (body.history ?? []).slice(-6);
    const historyBlock =
      history.length > 0
        ? history
            .map((m) => `${m.role === "user" ? "Q" : "A"}: ${m.content}`)
            .join("\n")
        : "(none)";

    const provider = getModelProvider();
    const response = await provider.complete({
      system: CHAT_SYSTEM,
      user: `NGO: ${grantee.name}

DOCUMENT EXCERPTS (retrieved for this question):
${context.text || "(nothing relevant found in the documents)"}

PRE-COMPUTED FINANCIAL METRICS (quote verbatim):
${metricsBlock}

CONVERSATION SO FAR:
${historyBlock}

QUESTION: ${question}`,
      maxTokens: 1200,
      temperature: 0.2,
    });

    return NextResponse.json({
      answer: response.text.trim(),
      sources: context.sources,
    });
  } catch (e) {
    console.error("Chat failed:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Chat failed." },
      { status: 500 }
    );
  }
}
