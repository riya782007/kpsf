"use client";

import { useRef, useState } from "react";
import { MessageCircleQuestion, Send, Loader2 } from "lucide-react";
import clsx from "clsx";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
}

const SUGGESTIONS = [
  "Who funds this NGO?",
  "What are their biggest risks?",
  "How many people do they reach?",
  "Is their funding sustainable?",
];

/**
 * NotebookLM-style chat over the grantee's documents.
 * Every answer is grounded in retrieved chunks and cites its sources.
 */
export function ChatPanel({ granteeId }: { granteeId: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || loading) return;
    setInput("");
    const nextMessages: Message[] = [...messages, { role: "user", content: q }];
    setMessages(nextMessages);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grantee_id: granteeId,
          question: q,
          history: nextMessages.slice(-7, -1).map(({ role, content }) => ({
            role,
            content,
          })),
        }),
      });
      const json = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.ok
            ? json.answer
            : `Sorry — ${json.error ?? "something went wrong."}`,
          sources: res.ok ? json.sources : undefined,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Network error — please try again." },
      ]);
    } finally {
      setLoading(false);
      setTimeout(
        () =>
          scrollRef.current?.scrollTo({
            top: scrollRef.current.scrollHeight,
            behavior: "smooth",
          }),
        50
      );
    }
  }

  return (
    <section className="card px-6 py-6">
      <div className="mb-1 flex items-center gap-2">
        <MessageCircleQuestion className="h-4 w-4 text-gold-600" />
        <h2 className="font-display text-lg font-semibold text-navy-900">
          Ask the Documents
        </h2>
      </div>
      <p className="mb-4 text-xs text-navy-400">
        Answers come only from this NGO&apos;s uploaded documents, with
        citations.
      </p>

      {messages.length === 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ask(s)}
              className="rounded-full border border-navy-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-600 transition-colors hover:border-gold-400 hover:bg-gold-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div
          ref={scrollRef}
          className="mb-4 max-h-96 space-y-3 overflow-y-auto pr-1"
        >
          {messages.map((m, i) => (
            <div
              key={i}
              className={clsx(
                "max-w-[92%] rounded-xl px-4 py-3 text-sm leading-relaxed",
                m.role === "user"
                  ? "ml-auto bg-navy-950 text-white"
                  : "bg-navy-50 text-navy-800"
              )}
            >
              <p className="whitespace-pre-wrap">{m.content}</p>
              {m.sources && m.sources.length > 0 && (
                <p className="mt-2 border-t border-navy-100 pt-2 text-[11px] text-navy-400">
                  Sources: {m.sources.join(" · ")}
                </p>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Reading the documents…
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask anything about this NGO…"
          maxLength={1000}
          className="min-w-0 flex-1 rounded-lg border border-navy-200 px-4 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-gold-300"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="btn-primary !px-4"
          aria-label="Send question"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
