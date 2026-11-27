"use client";

// Inline text from the model: `code`, **bold** and page references ("p. 9", "pp. 13–14", "p. 5, 7").
// Every page number becomes a button that opens that page in the slides pane.
// Nothing else is interpreted, so slide text can never inject markup.

import type { ReactNode } from "react";

// "p. 9" | "pp. 13–14" | "p. 5, 7" | "pp. 9 and 13"
const PAGE_REF = /\b(pp?\.)\s?(\d+(?:\s*[–-]\s*\d+)?(?:\s*(?:,|and|&)\s*\d+(?:\s*[–-]\s*\d+)?)*)/g;

function withPages(text: string, onPage: ((page: number) => void) | undefined, key: string): ReactNode[] {
  if (!onPage) return [text];
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(PAGE_REF)) {
    const start = m.index ?? 0;
    out.push(text.slice(last, start), `${m[1]} `);
    const nums = m[2];
    let i = 0;
    for (const n of nums.matchAll(/\d+/g)) {
      const at = n.index ?? 0;
      out.push(nums.slice(i, at));
      const page = Number(n[0]);
      out.push(
        <button key={`${key}-${start}-${at}`} type="button" className="page-ref" onClick={() => onPage(page)} title={`Show slide ${page}`}>
          {n[0]}
        </button>,
      );
      i = at + n[0].length;
    }
    out.push(nums.slice(i));
    last = start + m[0].length;
  }
  out.push(text.slice(last));
  return out.filter((x) => x !== "");
}

export default function RichText({ text, onPage }: { text: string; onPage?: (page: number) => void }) {
  // `code` first (its contents stay literal), then **bold** in the rest
  const chunks = text.split(/`([^`\n]+)`/g); // odd indexes are code
  return (
    <>
      {chunks.map((chunk, c) =>
        c % 2 === 1 ? (
          <code key={c} className="x-code">
            {chunk}
          </code>
        ) : (
          chunk.split(/\*\*(.+?)\*\*/g).map((part, i) =>
            i % 2 === 1 ? (
              <strong key={`${c}-${i}`}>{withPages(part, onPage, `b${c}-${i}`)}</strong>
            ) : (
              <span key={`${c}-${i}`}>{withPages(part, onPage, `t${c}-${i}`)}</span>
            ),
          )
        ),
      )}
    </>
  );
}

/** [9, 13, 14] -> [[9, 9], [13, 14]] */
export function pageRuns(pages: number[]): [number, number][] {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const p of sorted) {
    const run = runs[runs.length - 1];
    if (run && p === run[1] + 1) run[1] = p;
    else runs.push([p, p]);
  }
  return runs;
}
