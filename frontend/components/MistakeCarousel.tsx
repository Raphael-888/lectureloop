"use client";

// "Your mistakes" on the summary page: one question at a time; arrows, dots, arrow keys or a
// sideways swipe move between them.

import { useRef, useState } from "react";
import RichText from "./RichText";
import type { SummaryMistake } from "@/lib/types";

interface Props {
  mistakes: SummaryMistake[];
  nameOf: (id: string) => string;
}

export default function MistakeCarousel({ mistakes, nameOf }: Props) {
  const [i, setI] = useState(0);
  const startX = useRef<number | null>(null);
  const n = mistakes.length;

  if (n === 0) {
    return (
      <div className="mc-card mc-empty">
        <strong>No mistakes this time.</strong>
        <span>Every question in this session was answered correctly.</span>
      </div>
    );
  }

  const go = (to: number) => setI(((to % n) + n) % n);
  const m = mistakes[Math.min(i, n - 1)];

  return (
    <div
      className="mc"
      tabIndex={0}
      aria-roledescription="carousel"
      aria-label="Your mistakes"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(i - 1);
        if (e.key === "ArrowRight") go(i + 1);
      }}
      onPointerDown={(e) => {
        startX.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (startX.current === null) return;
        const dx = e.clientX - startX.current;
        startX.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? i + 1 : i - 1);
      }}
    >
      <div className="mc-card" key={m.question_id}>
        <div className="mc-q">
          Q{m.number} · <RichText text={m.prompt} />
        </div>
        <div className="mc-ans bad">
          <i>✕</i>
          <span>
            <RichText text={m.your_answer} />
          </span>
        </div>
        <div className="mc-ans ok">
          <i>✓</i>
          <span>
            <RichText text={m.correct_answer} />
          </span>
        </div>
        <div className="mc-foot">
          <span>
            {nameOf(m.concept_id)}
            {m.page ? ` · p. ${m.page}` : ""}
          </span>
          {m.root_of ? (
            <span className="mc-tag">root cause</span>
          ) : m.traced_to ? (
            <span className="mc-tag">traced to {nameOf(m.traced_to)}</span>
          ) : null}
        </div>
      </div>

      {n > 1 && (
        <div className="mc-nav">
          <button type="button" onClick={() => go(i - 1)} aria-label="Previous mistake">
            ‹
          </button>
          <div className="mc-dots">
            {mistakes.map((x, j) => (
              <button key={x.question_id} type="button" className={j === i ? "on" : ""} onClick={() => go(j)} aria-label={`Mistake ${j + 1}`} />
            ))}
          </div>
          <span className="mc-count">
            {i + 1} / {n}
          </span>
          <button type="button" onClick={() => go(i + 1)} aria-label="Next mistake">
            ›
          </button>
        </div>
      )}
    </div>
  );
}
