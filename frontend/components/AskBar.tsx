"use client";

// The review page's tutor: one input line with suggestions. Replies appear above it once
// the student has asked something.

import { useEffect, useRef, useState } from "react";
import RichText from "./RichText";
import type { ChatMessage } from "@/lib/types";

interface Props {
  messages: ChatMessage[];
  onSend: (message: string) => Promise<void>;
  suggestions?: string[];
  placeholder?: string;
}

export default function AskBar({ messages, onSend, suggestions = [], placeholder }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy]);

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
    <div className="ask">
      {(messages.length > 0 || busy) && (
        <div className="ask-thread" ref={listRef}>
          {messages.map((m, i) => (
            <div key={i} className={`x-bubble ${m.role === "student" ? "me" : "tutor"}`}>
              <RichText text={m.text} />
            </div>
          ))}
          {busy && <div className="x-bubble tutor typing">…</div>}
        </div>
      )}
      <form
        className="ask-bar"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <span className="ask-spark" aria-hidden="true">
          ✦
        </span>
        <label htmlFor="ask-input" className="sr-only">
          Ask the tutor
        </label>
        <input
          id="ask-input"
          value={text}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder ?? "Anything unclear? Ask before you start…"}
        />
        <button type="submit" className="ask-send" disabled={busy || !text.trim()} aria-label="Send">
          →
        </button>
      </form>
      {suggestions.length > 0 && (
        <div className="x-chips">
          {suggestions.map((s) => (
            <button key={s} type="button" disabled={busy} onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
