"use client";

// Page 4: the quiz. Progress is counted in concepts mastered (the agent decides how many questions
// it needs). After a wrong answer the root-cause card shows where the agent thinks the gap is; the
// tutor chat on the right shows every tool call the agent made, inline. End quiz -> the summary.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import QuestionCard from "@/components/QuestionCard";
import QuizChat from "@/components/QuizChat";
import QuizSettings from "@/components/QuizSettings";
import RichText from "@/components/RichText";
import RootCauseCard from "@/components/RootCauseCard";
import * as api from "@/lib/api";
import type { AnswerResponse, Concept, Mastery, MasteryLabel, PreferencesUpdate, Question, SessionState, TraceEvent } from "@/lib/types";

export default function QuizPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();

  const [state, setState] = useState<SessionState | null>(null);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [current, setCurrent] = useState<Question | null>(null);
  const [result, setResult] = useState<AnswerResponse | null>(null);
  const [mastery, setMastery] = useState<Record<string, Mastery>>({});
  const [answered, setAnswered] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [starred, setStarred] = useState<Set<string>>(new Set());
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  const summaryHref = `/session/${encodeURIComponent(sessionId)}/summary`;

  const nameOf = useMemo(() => {
    const names = new Map(concepts.map((c) => [c.id, c.name]));
    return (id: string) => names.get(id) ?? id;
  }, [concepts]);
  const labelOf = (id: string): MasteryLabel => mastery[id]?.label ?? "untested";

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    (async () => {
      try {
        const s = await api.getSession(sessionId);
        if (s.done) {
          router.replace(summaryHref);
          return;
        }
        setState(s);
        setCurrent(s.current_question);
        setMastery(Object.fromEntries(s.mastery.map((m) => [m.concept_id, m])));
        setAnswered(s.answered);
        const [c, b] = await Promise.all([api.getConcepts(s.lecture_id), api.getBookmarks(s.lecture_id)]);
        setConcepts(c.concepts);
        setStarred(new Set(b.items.map((i) => i.question.id)));
      } catch (e) {
        setError(api.errorMessage(e));
      }
    })();
  }, [sessionId, router, summaryHref]);

  // the agent's tool calls, for the timeline in the chat
  useEffect(() => {
    if (!state || done) return;
    let lastStep = 0;
    let busy = false;
    let cancelled = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await api.getTrace(sessionId, lastStep);
        if (!cancelled && r.events.length) {
          lastStep = r.events[r.events.length - 1].step;
          setEvents((prev) => {
            const max = prev.length ? prev[prev.length - 1].step : 0;
            return [...prev, ...r.events.filter((e) => e.step > max)];
          });
        }
      } catch {
        // next tick
      } finally {
        busy = false;
      }
    };
    tick();
    const timer = setInterval(tick, 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [sessionId, state, done]);

  async function submit(answer: string) {
    if (!current) return;
    setSubmitting(true);
    setError(null);
    try {
      const r = await api.submitAnswer(sessionId, current.id, answer);
      setResult(r);
      setMastery(Object.fromEntries(r.mastery.map((m) => [m.concept_id, m])));
      setAnswered((n) => n + 1);
    } catch (e) {
      setError(api.errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  function next() {
    if (!result) return;
    const q = result.next_action === "done" ? null : result.next_questions[0] ?? null;
    setResult(null);
    setCurrent(q);
    if (!q) {
      setDone(true);
      router.push(summaryHref);
    }
  }

  async function star(questionId: string) {
    if (!state) return;
    try {
      const r = await api.toggleBookmark(state.lecture_id, questionId, sessionId);
      setStarred(new Set(r.items.map((i) => i.question.id)));
    } catch (e) {
      setError(api.errorMessage(e));
    }
  }

  async function send(message: string) {
    try {
      await api.chat(sessionId, message);
      setState(await api.getSession(sessionId));
    } catch (e) {
      setError(api.errorMessage(e));
    }
  }

  async function changePrefs(update: PreferencesUpdate) {
    try {
      const s = await api.setPreferences(sessionId, update);
      setState(s);
      if (!result) setCurrent(s.current_question); // not answered yet: swap in a question of the new type
    } catch (e) {
      setError(api.errorMessage(e));
    }
  }

  async function end() {
    if (!state) return;
    if (answered === 0 && !window.confirm("End the quiz without answering any questions?")) return;
    setEnding(true);
    try {
      await api.finishSession(sessionId);
      setDone(true);
      router.push(summaryHref);
    } catch (e) {
      setError(api.errorMessage(e));
      setEnding(false);
    }
  }

  if (error && !state) return <p className="x-error x-narrow">{error}</p>;
  if (!state) {
    return (
      <p className="x-loading">
        <span className="spinner" /> Loading your quiz…
      </p>
    );
  }

  const scope = state.concept_ids;
  const scopeSet = new Set(scope);
  const masteredCount = scope.filter((id) => mastery[id]?.label === "mastered").length;
  const number = answered + (result ? 0 : 1);
  const nextQ = result?.next_questions[0];
  const outside = current && !scopeSet.has(current.concept_id);

  const nextLabel = !result
    ? ""
    : result.next_action === "done"
      ? "See your summary →"
      : result.next_action === "test_prerequisite" && nextQ
        ? `Check ${nameOf(nextQ.concept_id)} →`
        : result.next_action === "explain" && nextQ
          ? `Try ${nameOf(nextQ.concept_id)} again →`
          : "Next question →";

  const verdict = result?.correct ? "Correct." : "Not quite.";
  const feedback = (result?.feedback ?? "").replace(/^\s*(Correct|Not quite)[.!]?\s*/i, "");

  return (
    <div className="qz-layout">
      <div className="qz-main">
        <div className="qz-top">
          <Link href={`/session/${encodeURIComponent(sessionId)}`} className="x-back">
            ← Back to review
          </Link>
          <div className="qz-controls">
            <QuizSettings prefs={state.preferences} onChange={changePrefs} />
            <button type="button" className="qz-link" disabled={ending || done} onClick={end}>
              {ending ? "Ending…" : "End quiz"}
            </button>
          </div>
        </div>

        <div className="qz-progress">
          <div className="qz-track">
            <i style={{ width: `${scope.length ? (masteredCount / scope.length) * 100 : 0}%` }} />
          </div>
          <span>
            <b>Question {number}</b> · {masteredCount} of {scope.length} concept{scope.length === 1 ? "" : "s"} mastered
          </span>
        </div>

        {error && <p className="x-error">{error}</p>}

        {current ? (
          <section className="qz-card">
            <div className="qz-meta">
              <span>
                {nameOf(current.concept_id)} · {current.type === "multiple_choice" ? "Multiple choice" : "Short answer"}
                {outside && <span className="qz-pre">prerequisite check</span>}
              </span>
              <button
                type="button"
                className={`qz-save ${starred.has(current.id) ? "on" : ""}`}
                aria-pressed={starred.has(current.id)}
                onClick={() => star(current.id)}
                title="Save this question to practise again"
              >
                {starred.has(current.id) ? "★ Saved" : "☆ Save"}
              </button>
            </div>

            <QuestionCard
              key={current.id}
              question={current}
              conceptName={nameOf(current.concept_id)}
              locked={result !== null}
              submitting={submitting}
              onSubmit={submit}
              result={result}
            />

            {result && (
              <>
                <p className={`qz-feedback ${result.correct ? "ok" : "bad"}`}>
                  <b>{verdict}</b> <RichText text={feedback} />
                </p>
                {result.citation && (
                  <p className="qz-from">
                    From your slides <span className="x-pages">p. {result.citation.page}</span>
                    {result.citation.quote && <span className="qz-quote"> · “{result.citation.quote}”</span>}
                  </p>
                )}
                {result.focus ? (
                  <RootCauseCard focus={result.focus} nameOf={nameOf} labelOf={labelOf} action={{ label: nextLabel, onClick: next }} />
                ) : (
                  <button type="button" className="x-btn yellow qz-next" onClick={next}>
                    {nextLabel}
                  </button>
                )}
              </>
            )}
          </section>
        ) : (
          <p className="x-loading">
            <span className="spinner" /> {done ? "Building your summary…" : "Preparing your question…"}
          </p>
        )}
      </div>

      <QuizChat messages={state.chat} events={events} live={!done} onSend={send} />
    </div>
  );
}
