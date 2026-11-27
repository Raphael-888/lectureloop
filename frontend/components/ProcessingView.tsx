"use client";

// "Reading your lecture…": the progress screen between upload and the concept map.
// The backend reports its stage (parse -> extract -> render -> done) and how long each took;
// the percentage is an estimate that eases forward while the model works.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import * as api from "@/lib/api";
import type { ConceptsResponse } from "@/lib/types";

interface Props {
  lectureId: string;
  fileName: string;
  onFailed: (message: string) => void;
}

const ORDER = ["parse", "extract", "render", "done"] as const;

function secs(t?: number) {
  return t === undefined ? "" : `${t.toFixed(1)} s`;
}

export default function ProcessingView({ lectureId, fileName, onFailed }: Props) {
  const router = useRouter();
  const [data, setData] = useState<ConceptsResponse | null>(null);
  const [now, setNow] = useState(Date.now());
  const stageStarted = useRef<{ stage: string; at: number }>({ stage: "parse", at: Date.now() });
  const failed = useRef(onFailed);
  failed.current = onFailed;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (let i = 0; i < 400 && !cancelled; i++) {
        try {
          const c = await api.getConcepts(lectureId);
          if (cancelled) return;
          setData(c);
          if (c.status === "ready") {
            setTimeout(() => router.push(`/lecture/${encodeURIComponent(lectureId)}`), 500);
            return;
          }
          if (c.status === "failed") return failed.current(c.error || "The lecture could not be processed. Try another PDF.");
        } catch (e) {
          if (!cancelled) return failed.current(api.errorMessage(e));
        }
        await new Promise((r) => setTimeout(r, 1200));
      }
      if (!cancelled) failed.current("Processing is taking too long. Please try again.");
    })();
    const tick = setInterval(() => setNow(Date.now()), 400);
    return () => {
      cancelled = true;
      clearInterval(tick);
    };
  }, [lectureId, router]);

  const stage = data?.status === "ready" ? "done" : data?.stage ?? "parse";
  if (stageStarted.current.stage !== stage) stageStarted.current = { stage, at: Date.now() };
  const inStage = (now - stageStarted.current.at) / 1000;
  const at = ORDER.indexOf(stage);
  const t = data?.timings ?? {};
  const links = (data?.concepts ?? []).reduce((n, c) => n + c.prerequisites.length, 0);

  // estimated percentage: parse 0-12, extract 12-82 (eases toward 82 while the model works), render 82-98
  const ease = (span: number, tau: number) => span * (1 - Math.exp(-inStage / tau));
  const pct =
    stage === "parse" ? ease(12, 3) : stage === "extract" ? 12 + ease(70, 20) : stage === "render" ? 82 + ease(16, 3) : 100;

  const steps = [
    {
      title: at > 0 ? `Parsed ${data?.page_count ?? 0} slides` : "Parsing slides",
      detail: at > 0 ? `${data?.content_pages ?? 0} with text the agent can read` : "Reading the text on every page",
      time: secs(t.parse_s),
      state: at > 0 ? "done" : "running",
    },
    {
      title: at > 1 ? `Found ${data?.concepts.length ?? 0} concepts` : "Finding concepts",
      detail: at > 1 ? "Every concept is tied to the slides it comes from" : "The agent reads the slides and names each idea",
      time: secs(t.extract_s),
      state: at > 1 ? "done" : at === 1 ? "running" : "todo",
    },
    {
      title: at > 1 ? `Linked ${links} prerequisites` : "Linking prerequisites",
      detail: at > 1 ? "Checked: no cycles, no links to missing concepts" : "",
      time: "",
      state: at > 1 ? "done" : "todo",
    },
    {
      title: "Drawing your concept map",
      detail: at > 2 ? "Done" : at === 2 ? "Rendering the slide images" : "",
      time: secs(t.render_s),
      state: at > 2 ? "done" : at === 2 ? "running" : "todo",
    },
  ];

  const r = 46;
  const circ = 2 * Math.PI * r;

  return (
    <div className="pr-page">
      <div className="pr-ring" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <svg viewBox="0 0 110 110" width="110" height="110">
          <circle cx="55" cy="55" r={r} className="pr-track" />
          <circle cx="55" cy="55" r={r} className="pr-bar" strokeDasharray={circ} strokeDashoffset={circ * (1 - pct / 100)} />
        </svg>
        <span>{Math.round(pct)}%</span>
      </div>
      <h1 className="pr-title">Reading your lecture…</h1>
      <p className="pr-sub">{fileName} · usually under a minute</p>

      <ol className="pr-steps">
        {steps.map((s) => (
          <li key={s.title} className={`pr-step ${s.state}`}>
            <span className="pr-icon" aria-hidden="true">
              {s.state === "done" ? "✓" : ""}
            </span>
            <div className="pr-text">
              <strong>{s.title}</strong>
              {s.detail && <span>{s.detail}</span>}
            </div>
            <span className="pr-time">{s.state === "running" ? "running" : s.state === "done" ? s.time : ""}</span>
          </li>
        ))}
      </ol>
      <p className="pr-foot">Your slides are only used to build this session.</p>
    </div>
  );
}
