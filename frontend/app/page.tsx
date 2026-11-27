"use client";

// Page 1: upload the slides. While the backend processes them, the same page shows the
// progress screen (components/ProcessingView.tsx), then goes to the concept map.

import { useState } from "react";
import ProcessingView from "@/components/ProcessingView";
import * as api from "@/lib/api";
import { MAX_UPLOAD_MB } from "@/lib/config";

const HOW = [
  { n: "01", icon: "⇪", title: "Upload", text: "Drop in the slides from one lecture." },
  { n: "02", icon: "⋔", title: "Map concepts", text: "See every concept and what it builds on." },
  { n: "04", icon: "◎", title: "Find the root cause", text: "Every mistake is traced back and re-taught.", key: true },
  { n: "03", icon: "▢", title: "Review", text: "Pick the shaky ones and skim the key ideas." },
];

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [lectureId, setLectureId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  function pick(f: File | undefined) {
    setError(null);
    if (!f) return;
    const isPdf = f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) return setError("Only PDF files are supported.");
    if (f.size > MAX_UPLOAD_MB * 1024 * 1024) return setError(`The file is larger than ${MAX_UPLOAD_MB} MB.`);
    setFile(f);
  }

  async function start() {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const res = await api.uploadLecture(file);
      setLectureId(res.lecture_id);
    } catch (e) {
      setError(api.errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  if (lectureId && file) {
    return (
      <ProcessingView
        lectureId={lectureId}
        fileName={file.name}
        onFailed={(message) => {
          setLectureId(null);
          setError(message);
        }}
      />
    );
  }

  const mb = file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : "";

  return (
    <div className="up-page">
      <section className="up-left">
        <div className="x-eyebrow">After the lecture</div>
        <h1 className="up-title">
          Which parts didn&apos;t <span className="x-hl">stick?</span>
        </h1>
        <p className="up-lead">
          Upload today&apos;s slides. LectureLoop quizzes you on what you&apos;re unsure about — and traces every mistake back
          to the idea you&apos;re actually missing.
        </p>

        <div
          className={`up-card ${dragging ? "dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!uploading) pick(e.dataTransfer.files[0]);
          }}
        >
          {file ? (
            <div className="up-file">
              <span className="up-file-icon" aria-hidden="true">
                ▤
              </span>
              <div className="up-file-text">
                <strong>{file.name}</strong>
                <span>
                  <b className="ok">✓ Ready</b> · {mb}
                </span>
              </div>
              <label className="up-change">
                Change
                <input type="file" accept="application/pdf,.pdf" hidden disabled={uploading} onChange={(e) => pick(e.target.files?.[0])} />
              </label>
            </div>
          ) : (
            <label className="up-drop">
              <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => pick(e.target.files?.[0])} />
              <span className="up-file-icon" aria-hidden="true">
                ▤
              </span>
              <strong>Drop lecture slides here or click to choose</strong>
              <span>PDF only, up to {MAX_UPLOAD_MB} MB</span>
            </label>
          )}
          <button type="button" className="x-btn yellow wide" disabled={!file || uploading} onClick={start}>
            {uploading ? "Uploading…" : "Upload and analyze →"}
          </button>
        </div>
        {error && <p className="x-error">{error}</p>}
      </section>

      <section className="up-how" aria-label="How it works">
        <div className="x-eyebrow">How it works</div>
        <div className="up-how-grid">
          {HOW.map((h) => (
            <div key={h.n} className={`up-step ${h.key ? "key" : ""}`}>
              {h.key && <span className="up-key">Key step</span>}
              <div className="up-step-top">
                <span className="up-step-icon" aria-hidden="true">
                  {h.icon}
                </span>
                <span className="up-step-n">{h.n}</span>
              </div>
              <strong>{h.title}</strong>
              <span>{h.text}</span>
            </div>
          ))}
          <span className="up-arrow a1" aria-hidden="true">→</span>
          <span className="up-arrow a2" aria-hidden="true">↓</span>
          <span className="up-arrow a3" aria-hidden="true">←</span>
        </div>
      </section>
    </div>
  );
}
