"use client";

// The printable mistake book: every question answered wrong in a session, with the right answer,
// the root cause and what to remember. Opens the print dialog, where "Save as PDF" makes the file.

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import RichText from "@/components/RichText";
import * as api from "@/lib/api";
import type { SessionSummary } from "@/lib/types";

export default function MistakesPrintPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSummary(sessionId)
      .then((s) => {
        setSummary(s);
        setTimeout(() => window.print(), 400);
      })
      .catch((e) => setError(api.errorMessage(e)));
  }, [sessionId]);

  if (error) return <p className="x-error x-narrow">{error}</p>;
  if (!summary) return <p className="x-loading">Preparing your mistakes…</p>;

  const nameOf = (id: string) => summary.concepts.find((c) => c.concept_id === id)?.name ?? id;
  const date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  return (
    <article className="pm">
      <div className="pm-bar no-print">
        <span>Use “Save as PDF” in the print dialog.</span>
        <button type="button" className="x-btn yellow" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
      </div>
      <header>
        <div className="x-eyebrow">LectureLoop · mistake notes · {date}</div>
        <h1>{summary.lecture_title}</h1>
        <p>
          {summary.answered} questions · {summary.mistakes.length} answered wrong · {summary.mastered} of {summary.scope_total} concepts
          mastered
        </p>
      </header>

      {summary.root_causes.length > 0 && (
        <section>
          <h2>Root causes</h2>
          {summary.root_causes.map((r) => (
            <div key={`${r.symptom}-${r.root}`} className="pm-root">
              <strong>
                {r.hidden ? `${nameOf(r.symptom)} → traced back to ${nameOf(r.root)}` : `${nameOf(r.root)} (the concept itself)`}
              </strong>
              <p>{r.explanation}</p>
              {r.pages.length > 0 && <span className="x-pages">Slides p. {r.pages.join(", ")}</span>}
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Questions to look at again</h2>
        {summary.mistakes.map((m) => (
          <div key={m.question_id} className="pm-q">
            <div className="pm-q-head">
              Q{m.number} · {nameOf(m.concept_id)}
              {m.page ? ` · p. ${m.page}` : ""}
              {m.root_of ? " · root cause" : m.traced_to ? ` · traced to ${nameOf(m.traced_to)}` : ""}
            </div>
            <p className="pm-prompt">
              <RichText text={m.prompt} />
            </p>
            <p className="pm-bad">
              ✕ Your answer: <RichText text={m.your_answer} />
            </p>
            <p className="pm-ok">
              ✓ Correct: <RichText text={m.correct_answer} />
            </p>
            {m.explanation && <p className="pm-why">{m.explanation}</p>}
          </div>
        ))}
      </section>

      {summary.notes.length > 0 && (
        <section>
          <h2>Remember</h2>
          <ol>
            {summary.notes.map((n) => (
              <li key={n.concept_id}>
                <RichText text={n.text} /> <span className="x-pages">(p. {n.page})</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
