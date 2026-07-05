import "server-only";
import type { ParsedPdf } from "./pdf";

/**
 * Token-aware chunker.
 *
 * Target 500–800 tokens per chunk (≈4 chars/token heuristic — accurate enough
 * for chunk sizing; we never bill or truncate on this estimate). Chunks:
 *  - respect paragraph boundaries where possible
 *  - carry the page number where the chunk STARTS
 *  - overlap slightly so facts straddling a boundary aren't lost
 */

const CHARS_PER_TOKEN = 4;
const TARGET_TOKENS = 650;
const MAX_TOKENS = 800;
const OVERLAP_TOKENS = 80;

const TARGET_CHARS = TARGET_TOKENS * CHARS_PER_TOKEN;
const MAX_CHARS = MAX_TOKENS * CHARS_PER_TOKEN;
const OVERLAP_CHARS = OVERLAP_TOKENS * CHARS_PER_TOKEN;

export interface TextChunk {
  chunkIndex: number;
  text: string;
  tokenCount: number;
  pageNumber: number;
  sourceReference: string; // "annual_report.pdf, p.12"
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

interface Paragraph {
  text: string;
  pageNumber: number;
}

/** Flatten pages into paragraphs that remember their page of origin. */
function toParagraphs(parsed: ParsedPdf): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  for (const page of parsed.pages) {
    for (const para of page.text.split(/\n{2,}/)) {
      const trimmed = para.trim();
      if (trimmed) paragraphs.push({ text: trimmed, pageNumber: page.pageNumber });
    }
  }
  return paragraphs;
}

/** Hard-split a paragraph that alone exceeds MAX_CHARS (tables, dense text). */
function splitLongParagraph(p: Paragraph): Paragraph[] {
  if (p.text.length <= MAX_CHARS) return [p];
  const out: Paragraph[] = [];
  // Prefer sentence boundaries; fall back to raw slices.
  const sentences = p.text.match(/[^.!?\n]+[.!?\n]+|[^.!?\n]+$/g) ?? [p.text];
  let buf = "";
  for (const s of sentences) {
    if (buf.length + s.length > MAX_CHARS && buf) {
      out.push({ text: buf.trim(), pageNumber: p.pageNumber });
      buf = "";
    }
    if (s.length > MAX_CHARS) {
      for (let i = 0; i < s.length; i += MAX_CHARS) {
        out.push({
          text: s.slice(i, i + MAX_CHARS).trim(),
          pageNumber: p.pageNumber,
        });
      }
    } else {
      buf += s;
    }
  }
  if (buf.trim()) out.push({ text: buf.trim(), pageNumber: p.pageNumber });
  return out;
}

export function chunkDocument(parsed: ParsedPdf, filename: string): TextChunk[] {
  const paragraphs = toParagraphs(parsed).flatMap(splitLongParagraph);
  const chunks: TextChunk[] = [];

  let buf: Paragraph[] = [];
  let bufChars = 0;

  const flush = () => {
    if (buf.length === 0) return;
    const text = buf.map((p) => p.text).join("\n\n");
    const pageNumber = buf[0].pageNumber;
    chunks.push({
      chunkIndex: chunks.length,
      text,
      tokenCount: estimateTokens(text),
      pageNumber,
      sourceReference: `${filename}, p.${pageNumber}`,
    });
    // Seed the next chunk with trailing overlap for boundary continuity.
    const last = buf[buf.length - 1];
    const overlapText = last.text.slice(-OVERLAP_CHARS);
    buf = overlapText.length >= 200
      ? [{ text: `…${overlapText}`, pageNumber: last.pageNumber }]
      : [];
    bufChars = buf.reduce((n, p) => n + p.text.length, 0);
  };

  for (const para of paragraphs) {
    if (bufChars + para.text.length > TARGET_CHARS && bufChars > 0) flush();
    buf.push(para);
    bufChars += para.text.length;
    if (bufChars >= MAX_CHARS) flush();
  }
  // Final flush without overlap seeding.
  if (buf.length > 0) {
    const text = buf.map((p) => p.text).join("\n\n");
    // Skip if it's only the overlap remnant from the previous flush.
    if (!(buf.length === 1 && buf[0].text.startsWith("…"))) {
      chunks.push({
        chunkIndex: chunks.length,
        text,
        tokenCount: estimateTokens(text),
        pageNumber: buf[0].pageNumber,
        sourceReference: `${filename}, p.${buf[0].pageNumber}`,
      });
    }
  }

  return chunks;
}
