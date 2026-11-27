"use client";

// Page 3: "Before the quiz". One section per selected concept (prerequisites first): the key idea,
// the formula, the mistake students make most, and what it builds on. The slides stay folded on the
// right (click to open them as PDF pages beside the concepts). The tutor input sits underneath.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import AskBar from "@/components/AskBar";
import { pagesLabel } from "@/components/ConceptMap";
import PdfFan from "@/components/PdfFan";
import PdfPages from "@/components/PdfPages";
import RichText from "@/components/RichText";
import SplitPane from "@/components/SplitPane";
import * as api from "@/lib/api";
import type { Concept, ConceptCard, LecturePage, SessionState } from "@/lib/types";

const SUGGESTIONS = ["Explain this more simply", "Give me an example", "What do students get wrong here?"];
const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** Selected concepts ordered prerequisites-first (depth in the whole lecture's graph, then first slide). */
function byPrerequisite(ids: string[], concepts: Concept[]): string[] {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const depth = new Map<string, number>();
  const visit = (id: string): number => {
    if (depth.has(id)) return depth.get(id)!;
    depth.set(id, 0);
    const parents = byId.get(id)?.prerequisites ?? [];
    const d = parents.length ? 1 + Math.max(...parents.map(visit)) : 0;
    depth.set(id, d);
    return d;
  };
  const first = (id: string) => Math.min(...(byId.get(id)?.pages ?? [Infinity]));
  return [...ids].sort((a, b) => visit(a) - visit(b) || first(a) - first(b));
}

function joinNames(names: string[]) {
  if (names.length <= 1) return names;
  return names.flatMap((n, i) => (i === 0 ? [n] : [i === names.length - 1 ? " and " : ", ", n]));
}

export default function ReviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [state, setState] = useState<SessionState | null>(null);
  const [starting, setStarting] = useState(false);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [pages, setPages] = useState<LecturePage[] | null>(null);
  const [showPdf, setShowPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(concepts.map((c) => [c.id, c])), [concepts]);
  const nameOf = (id: string) => byId.get(id)?.name ?? id;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await api.getSession(sessionId);
        if (cancelled) return;
        setState(s);
        const c = await api.getConcepts(s.lecture_id);
        if (!cancelled) setConcepts(c.concepts);
      } catch (e) {
        if (!cancelled) setError(api.errorMessage(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // load the slides up front: the folded stack on the right shows the first three
  useEffect(() => {
    if (pages !== null || !state) return;
    api
      .getPages(state.lecture_id, state.concept_ids)
      .then((r) => setPages(r.pages))
      .catch((e) => setError(api.errorMessage(e)));
  }, [pages, state]);

  async function send(message: string) {
    try {
      await api.chat(sessionId, message);
      setState(await api.getSession(sessionId));
    } catch (e) {
      setError(api.errorMessage(e));
    }
  }

  // A finished session cannot be quizzed again: start a fresh one on the same concepts.
  async function startQuiz() {
    if (!state) return;
    if (!state.done) return router.push(`/session/${encodeURIComponent(sessionId)}/quiz`);
    setStarting(true);
    try {
      const r = await api.startSession(state.lecture_id, state.concept_ids);
      router.push(`/session/${encodeURIComponent(r.session_id)}/quiz`);
    } catch (e) {
      setError(api.errorMessage(e));
      setStarting(false);
    }
  }

  if (error && !state) return <p className="x-error x-narrow">{error}</p>;
  if (!state || concepts.length === 0) {
    return (
      <p className="x-loading">
        <span className="spinner" /> Preparing your review…
      </p>
    );
  }

  const ordered = byPrerequisite(
    state.concept_ids.filter((id) => byId.has(id)),
    concepts,
  );
  const cardOf = new Map((state.scope_cards ?? []).map((c) => [c.concept_id, c]));
  const card = (id: string): ConceptCard => cardOf.get(id) ?? { concept_id: id, one_line: byId.get(id)?.summary || nameOf(id) };
  const n = ordered.length;
  const questions = 3 * n; // rough: BKT needs 2 right answers per concept, more after a mistake
  const minutes = Math.max(1, Math.round(questions * 0.8));

  const left = (
    <div className="rv-left">
      <div className="rv-card">
        {ordered.map((id, i) => {
          const c = byId.get(id)!;
          const k = card(id);
          const formulas = (k.formula ?? "").split(/\s{3,}/).filter((f) => f.trim());
          const builds = c.prerequisites.filter((p) => byId.has(p));
          return (
            <section key={id} className="rv-concept">
              <div className="rv-num" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </div>
              <div className="rv-body">
                <h2>{c.name}</h2>
                <div className="x-pages">{pagesLabel(c.pages)}</div>
                <p className="rv-idea">
                  <RichText text={k.one_line} />
                </p>
                {formulas.length > 0 && (
                  <div className="rv-formula">
                    <span className="rv-key">Formula</span>
                    <span className="rv-math">
                      {formulas.map((f, j) => (
                        <span key={j}>{f.trim()}</span>
                      ))}
                    </span>
                  </div>
                )}
                {k.common_mistake && (
                  <div className="rv-mistake">
                    <span className="rv-bang" aria-hidden="true">
                      !
                    </span>
                    <div>
                      <div className="rv-key">Common mistake</div>
                      <p>
                        <RichText text={k.common_mistake} />
                      </p>
                    </div>
                  </div>
                )}
                <p className="rv-builds">
                  {builds.length === 0 ? (
                    "A starting concept — it doesn't build on anything else in this lecture."
                  ) : (
                    <>
                      Builds on{" "}
                      {joinNames(builds.map(nameOf)).map((part, j) => (j % 2 === 0 ? <b key={j}>{part}</b> : <span key={j}>{part}</span>))}{" "}
                      — the tutor checks {builds.length === 1 ? "it" : "them"} first if you slip.
                    </>
                  )}
                </p>
              </div>
            </section>
          );
        })}
      </div>
      <AskBar messages={state.chat} onSend={send} suggestions={SUGGESTIONS} />
    </div>
  );

  return (
    <div className="rv-page">
      <Link href={`/lecture/${encodeURIComponent(state.lecture_id)}`} className="x-back">
        ← All concepts
      </Link>
      <h1 className="x-h1">Before the quiz</h1>
      <p className="x-lead">
        {WORDS[n] ?? n} concept{n === 1 ? "" : "s"}, each with its key idea and the mistake students make most.
      </p>

      {error && <p className="x-error">{error}</p>}

      {showPdf ? (
        <SplitPane
          initial={56}
          left={left}
          right={
            <section className="card pdf-pane">
              <div className="card-head">
                <div>
                  <h3>Slides for {n === 1 ? "this concept" : "these concepts"}</h3>
                  <span className="muted">{pages ? `${pages.length} pages` : ""}</span>
                </div>
                <button type="button" className="btn tiny" onClick={() => setShowPdf(false)}>
                  Close ✕
                </button>
              </div>
              <PdfPages
                lectureId={state.lecture_id}
                pages={pages ?? []}
                highlight={new Set(state.concept_ids)}
                nameOf={nameOf}
                loading={pages === null}
              />
            </section>
          }
        />
      ) : (
        <div className="rv-grid">
          {left}
          <aside className="rv-side">
            <div className="rv-side-head">
              <span className="x-eyebrow">Slides</span>
              <span className="muted">{pages ? `${pages.length} pages` : ""}</span>
            </div>
            <PdfFan lectureId={state.lecture_id} pages={pages} conceptCount={n} onOpen={() => setShowPdf(true)} />
          </aside>
        </div>
      )}

      <div className="x-dock">
        <span className="x-dock-text">
          {state.done ? (
            <span className="muted">You already finished a quiz on this.</span>
          ) : (
            <>
              <strong>About {questions} questions</strong> <span className="muted">· ~{minutes} min</span>
            </>
          )}
        </span>
        <button type="button" className="x-btn yellow" disabled={starting} onClick={startQuiz}>
          {starting ? "Preparing…" : state.done ? "Quiz again →" : "Start quiz →"}
        </button>
      </div>
    </div>
  );
}
