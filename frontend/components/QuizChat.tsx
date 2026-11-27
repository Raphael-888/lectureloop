"use client";

// The quiz page's right column: the tutor chat, with the agent's tool calls shown inline as a
// small timeline between messages ("What I did after your answer"). This replaces the separate
// agent-trace panel, so the agentic steps are always visible next to the conversation.

import { useEffect, useMemo, useRef, useState } from "react";
import RichText from "./RichText";
import type { ChatMessage, TraceEvent } from "@/lib/types";

interface Props {
  messages: ChatMessage[];
  events: TraceEvent[];
  live: boolean;
  onSend: (message: string) => Promise<void>;
}

type Item = { kind: "msg"; msg: ChatMessage; t: number } | { kind: "steps"; steps: TraceEvent[]; t: number; first: boolean };

const SUGGESTIONS = [
  { text: "Explain this again", hl: true },
  { text: "Give me a hint", hl: false },
  { text: "Make it easier", hl: false },
];

function time(iso?: string) {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

export default function QuizChat({ messages, events, live, onSend }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    const merged: { t: number; msg?: ChatMessage; ev?: TraceEvent; order: number }[] = [
      ...events.map((ev, i) => ({ t: time(ev.time), ev, order: i })),
      ...messages.map((msg, i) => ({ t: time(msg.time), msg, order: 10000 + i })),
    ].sort((a, b) => a.t - b.t || a.order - b.order);
    const out: Item[] = [];
    for (const m of merged) {
      const last = out[out.length - 1];
      if (m.ev) {
        // each answer starts a new group: the agent's work after that answer
        if (last?.kind === "steps" && m.ev.tool !== "grade_answer") last.steps.push(m.ev);
        else out.push({ kind: "steps", steps: [m.ev], t: m.t, first: !out.some((x) => x.kind === "steps") });
      } else if (m.msg) out.push({ kind: "msg", msg: m.msg, t: m.t });
    }
    return out;
  }, [messages, events]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [items.length, events.length, busy]);

  async function send(m: string) {
    const msg = m.trim();
    if (!msg || busy) return;
    setText("");
    setBusy(true);
    try {
      await onSend(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="qc" aria-label="Tutor">
      <div className="qc-head">
        <div>
          <strong>Tutor</strong>
          <span>Ask anything — it can see this question</span>
        </div>
        <span className={`qc-live ${live ? "on" : ""}`}>
          <i />
          {live ? "live" : "done"}
        </span>
      </div>

      <div className="qc-list" ref={listRef}>
        <div className="x-bubble tutor">Take your time — ask me if anything in a question is unclear, or tell me to change the quiz.</div>
        {items.map((it, i) =>
          it.kind === "msg" ? (
            <div key={i} className={`x-bubble ${it.msg.role === "student" ? "me" : "tutor"}`}>
              <RichText text={it.msg.text} />
            </div>
          ) : (
            <StepBlock key={i} steps={it.steps} first={it.first} details={details} onToggle={() => setDetails((v) => !v)} />
          ),
        )}
        {busy && <div className="x-bubble tutor typing">…</div>}
      </div>

      <div className="x-chips qc-chips">
        {SUGGESTIONS.map((s) => (
          <button key={s.text} type="button" className={s.hl ? "hl" : ""} disabled={busy} onClick={() => send(s.text)}>
            {s.hl ? "↻ " : ""}
            {s.text}
          </button>
        ))}
      </div>
      <form
        className="qc-form"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label htmlFor="qc-input" className="sr-only">
          Message the tutor
        </label>
        <input id="qc-input" value={text} disabled={busy} onChange={(e) => setText(e.target.value)} placeholder="Ask about this question…" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send">
          →
        </button>
      </form>
    </aside>
  );
}

function StepBlock({ steps, first, details, onToggle }: { steps: TraceEvent[]; first: boolean; details: boolean; onToggle: () => void }) {
  const secs = Math.max(0, (time(steps[steps.length - 1].time) - time(steps[0].time)) / 1000);
  // the agent's own reasoning when it traced a mistake, said by the tutor (no extra model call)
  const traced = steps.filter((s) => s.tool === "trace_root_cause");
  return (
    <>
      <div className="qc-steps">
        <div className="qc-steps-head">
          <span>{first ? "Getting your quiz ready" : "What I did after your answer"}</span>
          <button type="button" onClick={onToggle}>
            {details ? "hide details" : "details"}
          </button>
        </div>
        {steps.map((s, i) => (
          <div key={s.step} className={`qc-step ${i === steps.length - 1 ? "now" : ""}`}>
            <code>{s.tool}</code> {s.summary}
            {details && <div className="qc-reason">why: {s.reason}</div>}
          </div>
        ))}
        <div className="qc-meta">
          {steps.length} step{steps.length === 1 ? "" : "s"} · {secs < 1 ? "<1" : secs.toFixed(1)} s
        </div>
      </div>
      {traced.length > 0 && (
        <div className="x-bubble tutor">
          {traced.map((s) => `${s.reason}. ${s.summary}.`).join(" ")}
        </div>
      )}
    </>
  );
}
