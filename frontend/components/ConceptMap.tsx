"use client";

// The concept map: concepts laid out in columns by prerequisite depth (START HERE on the left,
// BUILDS TOWARD on the right), with an arrow from each prerequisite to the concept that uses it.
// Selected concepts turn dark; their direct prerequisites get a dashed "Prerequisite" outline,
// because the tutor checks those first when you slip. Scrolls sideways when it is wider than the page.

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { pageRuns } from "./RichText";
import type { Concept, Mastery, MasteryLabel } from "@/lib/types";

const W = 232; // card width
const H = 132; // card height
const GAP_Y = 26;
const MIN_GAP_X = 56;

export const STATUS: Record<MasteryLabel, { text: string; icon: string }> = {
  not_mastered: { text: "Needs work", icon: "✕" },
  confused: { text: "Getting there", icon: "◐" },
  mastered: { text: "Mastered", icon: "✓" },
  untested: { text: "Not reviewed", icon: "" },
};

export function pagesLabel(pages: number[]): string {
  const runs = pageRuns(pages).map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
  return `${pages.length > 1 ? "pp." : "p."} ${runs.join(", ")}`;
}

interface Props {
  concepts: Concept[];
  mastery: Record<string, Mastery>;
  selected: Set<string>;
  onToggle: (id: string) => void;
  disabled?: boolean;
}

interface Placed {
  c: Concept;
  col: number;
  slot: number;
}

function layout(concepts: Concept[]): { placed: Placed[]; cols: number; slots: number } {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const depth = new Map<string, number>();
  const visit = (id: string, seen = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0; // cycle guard (the backend rejects cycles)
    seen.add(id);
    const parents = (byId.get(id)?.prerequisites ?? []).filter((p) => byId.has(p));
    const d = parents.length ? 1 + Math.max(...parents.map((p) => visit(p, seen))) : 0;
    depth.set(id, d);
    return d;
  };
  concepts.forEach((c) => visit(c.id));
  const cols = Math.max(0, ...depth.values()) + 1;
  const first = (c: Concept) => Math.min(...c.pages);
  const slotOf = new Map<string, number>();
  const placed: Placed[] = [];
  for (let col = 0; col < cols; col++) {
    const here = concepts.filter((c) => depth.get(c.id) === col);
    // barycentre: sit next to your prerequisites, so arrows stay short and mostly flat
    const bary = (c: Concept) => {
      const ps = c.prerequisites.filter((p) => slotOf.has(p)).map((p) => slotOf.get(p)!);
      return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : first(c) / 1000;
    };
    here.sort((a, b) => bary(a) - bary(b) || first(a) - first(b));
    let next = 0;
    for (const c of here) {
      const want = col === 0 ? next : Math.round(bary(c));
      const slot = Math.max(next, want);
      slotOf.set(c.id, slot);
      placed.push({ c, col, slot });
      next = slot + 1;
    }
  }
  const slots = Math.max(0, ...placed.map((p) => p.slot)) + 1;
  return { placed, cols, slots };
}

export default function ConceptMap({ concepts, mastery, selected, onToggle, disabled }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  const { placed, cols, slots } = useMemo(() => layout(concepts), [concepts]);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // spread the columns over the page; below that, keep a minimum gap and scroll sideways
  const gapX = cols > 1 ? Math.max(MIN_GAP_X, (width - cols * W) / (cols - 1)) : 0;
  const canvasW = cols * W + (cols - 1) * gapX;
  const canvasH = slots * H + (slots - 1) * GAP_Y;
  const pos = new Map(placed.map((p) => [p.c.id, { x: p.col * (W + gapX), y: p.slot * (H + GAP_Y) }]));

  // direct prerequisites of the selection that are not selected themselves
  const prereq = new Set<string>();
  for (const id of selected) for (const p of concepts.find((c) => c.id === id)?.prerequisites ?? []) if (!selected.has(p)) prereq.add(p);
  const lit = new Set([...selected, ...prereq]);

  const edges = concepts.flatMap((c) =>
    c.prerequisites
      .filter((p) => pos.has(p))
      .map((p) => {
        const a = pos.get(p)!;
        const b = pos.get(c.id)!;
        const x1 = a.x + W + 4;
        const y1 = a.y + H / 2;
        const x2 = b.x - 8;
        const y2 = b.y + H / 2;
        const dx = Math.max(40, (x2 - x1) / 2);
        return {
          key: `${p}->${c.id}`,
          d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
          active: lit.has(p) && lit.has(c.id),
        };
      }),
  );

  return (
    <div className="cm-scroll" ref={wrapRef}>
      <div className="cm-labels" style={{ width: canvasW }}>
        <span>Start here</span>
        {cols > 1 && <span>Builds toward →</span>}
      </div>
      <div className="cm-canvas" style={{ width: canvasW, height: canvasH }}>
        <svg className="cm-edges" width={canvasW} height={canvasH} aria-hidden="true">
          <defs>
            <marker id="cm-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 1 1 L 8 5 L 1 9" fill="none" stroke="#c9c6bd" strokeWidth="1.6" />
            </marker>
            <marker id="cm-arrow-on" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 1 1 L 8 5 L 1 9" fill="none" stroke="#16171b" strokeWidth="2" />
            </marker>
          </defs>
          {edges
            .sort((a, b) => Number(a.active) - Number(b.active))
            .map((e) => (
              <path key={e.key} d={e.d} className={`cm-edge ${e.active ? "on" : ""}`} markerEnd={`url(#${e.active ? "cm-arrow-on" : "cm-arrow"})`} />
            ))}
        </svg>

        {placed.map(({ c }) => {
          const p = pos.get(c.id)!;
          const label = mastery[c.id]?.label ?? "untested";
          const isSel = selected.has(c.id);
          const isPre = prereq.has(c.id);
          const st = STATUS[label];
          return (
            <button
              key={c.id}
              type="button"
              className={`cm-card ${isSel ? "sel" : ""} ${isPre ? "pre" : ""}`}
              style={{ left: p.x, top: p.y, width: W, height: H }}
              onClick={() => onToggle(c.id)}
              disabled={disabled}
              aria-pressed={isSel}
              title={c.summary}
            >
              <span className="cm-name">{c.name}</span>
              <span className="cm-pages">{pagesLabel(c.pages)}</span>
              {isSel ? (
                <span className="cm-check on" aria-hidden="true">
                  ✓
                </span>
              ) : label === "untested" && !isPre ? (
                <span className="cm-check" aria-hidden="true" />
              ) : null}
              {isPre ? (
                <span className="cm-status pre">↳ Prerequisite</span>
              ) : !isSel && label !== "untested" ? (
                <span className={`cm-status m-${label}`}>
                  <i>{st.icon}</i>
                  {st.text}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MapLegend() {
  return (
    <div className="cm-legend">
      {(["not_mastered", "confused", "mastered", "untested"] as MasteryLabel[]).map((l) => (
        <span key={l} className={`cm-status m-${l}`}>
          <i>{STATUS[l].icon}</i>
          {STATUS[l].text}
        </span>
      ))}
    </div>
  );
}
