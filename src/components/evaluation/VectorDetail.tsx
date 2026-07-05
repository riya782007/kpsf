import { VECTOR_LABELS, type VectorKey, type VectorScore } from "@/lib/types";
import { ScoreRing } from "@/components/ui/ScoreRing";

/**
 * Per-vector detail: score, reasoning, evidence, and citations.
 * This is where "every claim has a source" becomes visible to the board.
 */
export function VectorDetail({
  vectorKey,
  score,
}: {
  vectorKey: VectorKey;
  score: VectorScore | undefined;
}) {
  if (!score) return null;
  return (
    <div className="flex gap-5 border-t border-navy-100 py-5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="shrink-0">
        <ScoreRing score={score.score} size={64} />
      </div>
      <div className="min-w-0">
        <h3 className="font-medium text-navy-900">
          {VECTOR_LABELS[vectorKey]}
        </h3>
        <p className="mt-1 text-sm text-navy-600">{score.reason}</p>
        {score.evidence && (
          <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-sm italic text-navy-600">
            “{score.evidence}”
          </p>
        )}
        {score.citations?.length > 0 && (
          <p className="mt-2 text-xs text-navy-400">
            Sources:{" "}
            {score.citations.map((c) => c.source_reference).join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}
