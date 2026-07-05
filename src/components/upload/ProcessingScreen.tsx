"use client";

import { useEffect, useState } from "react";
import { BookOpen, Search, Calculator, Sparkles, Check, Loader2 } from "lucide-react";
import clsx from "clsx";

const STEPS = [
  { label: "Reading documents", icon: BookOpen },
  { label: "Extracting evidence", icon: Search },
  { label: "Checking finances", icon: Calculator },
  { label: "Generating recommendation", icon: Sparkles },
];

/**
 * Demo-friendly processing screen. Steps advance on a timer for now;
 * Phase 2/4 will drive this from real pipeline status.
 */
export function ProcessingScreen() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t = setInterval(
      () => setStep((s) => Math.min(s + 1, STEPS.length - 1)),
      12000
    );
    return () => clearInterval(t);
  }, []);

  return (
    <div className="card px-8 py-12">
      <div className="mx-auto max-w-md">
        <h2 className="text-center font-display text-xl font-semibold text-navy-900">
          Evaluating this NGO…
        </h2>
        <p className="mt-1 text-center text-sm text-navy-500">
          This usually takes 60–90 seconds.
        </p>

        <ol className="mt-8 space-y-4">
          {STEPS.map(({ label, icon: Icon }, i) => {
            const done = i < step;
            const active = i === step;
            return (
              <li
                key={label}
                className={clsx(
                  "flex items-center gap-4 rounded-lg px-4 py-3 transition-colors",
                  active && "bg-gold-50",
                  done && "opacity-70"
                )}
              >
                <span
                  className={clsx(
                    "flex h-9 w-9 items-center justify-center rounded-full",
                    done
                      ? "bg-emerald-100 text-emerald-600"
                      : active
                        ? "bg-gold-100 text-gold-600"
                        : "bg-navy-50 text-navy-300"
                  )}
                >
                  {done ? (
                    <Check className="h-4 w-4" />
                  ) : active ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </span>
                <span
                  className={clsx(
                    "text-sm font-medium",
                    active ? "text-navy-900" : "text-navy-500"
                  )}
                >
                  {label}
                  {active && " →"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
