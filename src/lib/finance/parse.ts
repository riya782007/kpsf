/**
 * Deterministic amount parsing — pure functions, unit-testable, no AI.
 *
 * Handles the formats Indian NGO financials actually use:
 *   "₹1,23,45,678"  "Rs. 45.2 lakhs"  "INR 3.5 crore"  "12,50,000"
 *   "$1.2 million"  "USD 500,000"  "2.3 Cr"  "45 L"
 */

export interface ParsedAmount {
  value: number; // normalised to base units (rupees/dollars)
  currency: "INR" | "USD" | "unknown";
  raw: string;
}

const MULTIPLIERS: [RegExp, number][] = [
  [/\bcrores?\b|\bcr\.?\b/i, 1e7],
  [/\blakhs?\b|\blacs?\b|(?<=\d\s?)L\b/, 1e5],
  [/\bmillions?\b|\bmn\.?\b|(?<=\d\s?)M\b/i, 1e6],
  [/\bbillions?\b|\bbn\.?\b/i, 1e9],
  [/\bthousands?\b|(?<=\d\s?)K\b/i, 1e3],
];

export function parseAmount(raw: string): ParsedAmount | null {
  if (!raw || typeof raw !== "string") return null;
  const text = raw.trim();

  const currency: ParsedAmount["currency"] = /₹|\brs\.?\b|\binr\b|rupee/i.test(
    text
  )
    ? "INR"
    : /\$|\busd\b|dollar/i.test(text)
      ? "USD"
      : "unknown";

  // Grab the first number (Indian or Western comma grouping, decimals).
  const match = text.match(/(\d{1,3}(?:[,.\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)/);
  if (!match) return null;

  // Strip grouping (commas/spaces). Keep a final decimal point if present.
  let numStr = match[1].replace(/\s/g, "");
  const parts = numStr.split(".");
  if (parts.length > 2) {
    // Dots used as grouping — join all but treat last group as decimals only
    // if it has 1–2 digits; otherwise all grouping.
    const last = parts[parts.length - 1];
    numStr =
      last.length <= 2
        ? parts.slice(0, -1).join("") + "." + last
        : parts.join("");
  }
  numStr = numStr.replace(/,/g, "");

  let value = Number(numStr);
  if (!Number.isFinite(value)) return null;

  for (const [pattern, mult] of MULTIPLIERS) {
    if (pattern.test(text)) {
      value *= mult;
      break;
    }
  }

  return { value, currency, raw };
}

/** Safe ratio: null when denominator missing/zero — never NaN/Infinity. */
export function safeRatio(
  numerator: number | null | undefined,
  denominator: number | null | undefined
): number | null {
  if (
    numerator == null ||
    denominator == null ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    denominator === 0
  ) {
    return null;
  }
  return numerator / denominator;
}

export function round(value: number | null, places = 4): number | null {
  if (value == null) return null;
  const f = 10 ** places;
  return Math.round(value * f) / f;
}
