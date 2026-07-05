"use client";

import { useState } from "react";
import { FileText, Loader2, Copy, Check } from "lucide-react";

/**
 * On-demand board memo: fetches GET /api/brief/:id and renders the
 * McKinsey-style markdown memo, with one-click copy for pasting into an
 * email or board pack.
 */
export function BoardMemo({ granteeId }: { granteeId: string }) {
  const [memo, setMemo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/brief/${granteeId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Memo generation failed.");
      setMemo(json.memo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!memo) return;
    await navigator.clipboard.writeText(memo);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="card px-6 py-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-gold-600" />
          <h2 className="font-display text-lg font-semibold text-navy-900">
            Board Memo
          </h2>
        </div>
        {memo && (
          <button
            type="button"
            onClick={copy}
            className="btn-secondary !px-3 !py-1.5 text-xs"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </div>

      {!memo && !loading && (
        <div className="text-center">
          <p className="mb-4 text-sm text-navy-500">
            Generate a concise leadership memo from this evaluation — ready to
            paste into a board pack.
          </p>
          <button type="button" onClick={generate} className="btn-primary">
            Generate memo
          </button>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-navy-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Drafting memo…
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {memo && (
        <div className="whitespace-pre-wrap rounded-lg bg-navy-50/60 px-5 py-4 font-sans text-sm leading-relaxed text-navy-800">
          {memo}
        </div>
      )}
    </section>
  );
}
