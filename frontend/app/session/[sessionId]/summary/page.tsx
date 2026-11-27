"use client";

// Page 5: the session summary, after "End quiz" or the last question. The headline is the hidden
// gap the tutor found (a mistake traced back to another concept), drawn as the chain it followed;
// then what to remember, and the questions answered wrong, one at a time.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import MistakeCarousel from "@/components/MistakeCarousel";
import RichText from "@/components/RichText";
import * as api from "@/lib/api";
import type { MasteryLabel, SessionSummary, SummaryConcept } from "@/lib/types";

const LABEL: Record<MasteryLabel, string> = {
  mastered: "✓ mastered",
  confused: "keep going",
  not_mastered: "needs work",
  untested: "not tested",
};

function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function SummaryPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getSummary(sessionId)
      .then((s) => !cancelled && setSummary(s))
      .catch((e) => !cancelled && setError(api.errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (error && !summary) return <p className="x-error x-narrow">{error}</p>;
  if (!summary) {
    return (
      <p className="x-loading">
        <span className="spinner" /> Putting your summary together…
      </p>
    );
  }

  const byId = new Map(summary.concepts.map((c) => [c.concept_id, c]));
  const nameOf = (id: string) => byId.get(id)?.name ?? id.replace(/_/g, " ");
  const hidden = summary.root_causes.filter((r) => r.hidden);
  const fixed = hidden.filter((r) => r.fixed).length;
  const main = hidden[0] ?? summary.root_causes[0];

  let lead: string;
  let mark: string;
  let sub: string;
  if (hidden.length > 0) {
    lead = fixed === hidden.length ? "You found and fixed " : "You found ";
    mark = plural(hidden.length, "hidden gap");
    sub = `${nameOf(hidden[0].symptom)} wasn't the real problem — ${nameOf(hidden[0].root)} underneath it was.${
      fixed === hidden.length ? " Once that clicked, the rest followed." : " It's worth another look."
    }`;
  } else if (summary.answered === 0) {
    lead = "You ended ";
    mark = "before answering";
    sub = "Nothing was tested this time. Pick the concepts again whenever you're ready.";
  } else if (summary.mastered === summary.scope_total) {
    lead = "You mastered ";
    mark = summary.scope_total === 1 ? "this concept" : `all ${summary.scope_total} concepts`;
    sub = "No hidden gaps — the prerequisites checked out.";
  } else {
    lead = "You mastered ";
    mark = `${summary.mastered} of ${summary.scope_total} concepts`;
    sub = main ? `${nameOf(main.root)} is where the gap is. The mistakes below show where.` : "The mistakes below show what still needs work.";
  }

  // the chain on the hero card: the root cause path, or the picked concepts when nothing was traced
  const chainIds = main
    ? [...main.context, ...main.path]
    : summary.concepts.filter((c) => c.in_scope).map((c) => c.concept_id).slice(0, 4);
  const chain = chainIds.map((id) => byId.get(id)).filter((c): c is SummaryConcept => !!c);

  return (
    <div className="sm-page">
      <Link href={`/lecture/${encodeURIComponent(summary.lecture_id)}`} className="x-back">
        ← Concept map
      </Link>

      <section className="sm-hero">
        <div className="sm-eyebrow">
          {summary.done ? "Session complete" : "Session so far"} · {summary.lecture_title}
        </div>
        <h1>
          {lead}
          <span className="sm-mark">{mark}</span>
        </h1>
        <p className="sm-sub">{sub}</p>
        <div className="sm-meta">
          {plural(summary.answered, "question")} · {duration(summary.seconds)} · {summary.mastered} of {summary.scope_total}{" "}
          concepts mastered
        </div>

        {chain.length > 0 && (
          <div className={`sm-chain ${main ? "" : "plain"}`} style={{ gridTemplateColumns: chain.map(() => "minmax(0,1fr)").join(" 28px ") }}>
            {chain.map((c, i) => {
              const isRoot = main && c.concept_id === main.root;
              const p = c.p_after;
              return (
                <div key={c.concept_id} className="sm-tile-wrap">
                  {i > 0 && (
                    <span className="sm-arrow" aria-hidden="true">
                      {main ? "→" : ""}
                    </span>
                  )}
                  <div className={`sm-tile ${isRoot ? "root" : ""} m-${c.label}`}>
                    {isRoot && <span className="sm-badge">Root cause</span>}
                    <strong>{c.name}</strong>
                    <div className="sm-bar">
                      <i style={{ width: `${(p ?? 0) * 100}%` }} />
                    </div>
                    <div className="sm-tile-foot">
                      <span>{c.in_scope ? "you picked this" : "found by the tutor"}</span>
                      <b>{p === null ? "not tested" : `${p.toFixed(2)} · ${LABEL[c.label]}`}</b>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="sm-cols">
        <section>
          <div className="sm-sec">Remember from today</div>
          {summary.notes.length === 0 ? (
            <p className="muted">Nothing to flag — every concept checked out.</p>
          ) : (
            <ol className="sm-notes">
              {summary.notes.map((n, i) => (
                <li key={n.concept_id}>
                  <span className="sm-n">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <RichText text={n.text} />
                  </span>
                  <span className="x-pages">p. {n.page}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section>
          <div className="sm-sec">
            Your mistakes
            <span>{summary.mistakes.length ? `${plural(summary.mistakes.length, "question")} to look at again` : ""}</span>
          </div>
          <MistakeCarousel mistakes={summary.mistakes} nameOf={nameOf} />
          <div className="sm-actions">
            <a
              className={`x-btn yellow ${summary.mistakes.length ? "" : "disabled"}`}
              href={summary.mistakes.length ? `/session/${encodeURIComponent(sessionId)}/mistakes` : undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!summary.mistakes.length}
            >
              Download my mistakes (PDF) ↓
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
