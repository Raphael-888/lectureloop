"use client";

// Page 2: the concept map. Concepts in columns by prerequisite depth, coloured by how well the
// student knows each one. Pick the shaky ones and start a review; saved questions are one click away.

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import BookmarksDrawer from "@/components/BookmarksDrawer";
import ConceptMap, { MapLegend } from "@/components/ConceptMap";
import * as api from "@/lib/api";
import { useLecture } from "@/lib/useLecture";
import type { BookmarkItem, Mastery } from "@/lib/types";

export default function ConceptsPage() {
  const { lectureId } = useParams<{ lectureId: string }>();
  const router = useRouter();
  const { lecture, concepts, error: lectureError } = useLecture(lectureId);

  const [mastery, setMastery] = useState<Record<string, Mastery>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [m, b] = await Promise.all([api.getLectureMastery(lectureId), api.getBookmarks(lectureId)]);
      setMastery(Object.fromEntries(m.mastery.map((x) => [x.concept_id, x])));
      setBookmarks(b.items);
    } catch (e) {
      setError(api.errorMessage(e));
    }
  }, [lectureId]);

  useEffect(() => {
    if (lecture) refresh();
  }, [lecture, refresh]);

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function confirm(ids: string[]) {
    if (ids.length === 0) return;
    setStarting(true);
    setError(null);
    try {
      const r = await api.startSession(lectureId, ids);
      router.push(`/session/${encodeURIComponent(r.session_id)}`);
    } catch (e) {
      setError(api.errorMessage(e));
      setStarting(false);
    }
  }

  async function removeBookmark(item: BookmarkItem) {
    try {
      const r = await api.toggleBookmark(lectureId, item.question.id, item.session_id);
      setBookmarks(r.items);
    } catch (e) {
      setError(api.errorMessage(e));
    }
  }

  if (lectureError) return <p className="x-error x-narrow">{lectureError}</p>;
  if (!lecture) {
    return (
      <p className="x-loading">
        <span className="spinner" /> Loading the concept map…
      </p>
    );
  }

  const n = selected.length;

  return (
    <div className="cm-page">
      <div className="cm-head">
        <div>
          <div className="x-eyebrow">
            {lecture.page_count ?? 0} slides · {concepts.length} concepts
          </div>
          <h1 className="x-h1">{lecture.title || "Your lecture"}</h1>
          <p className="x-lead">Pick the concepts you&apos;re unsure about. Arrows show what each one builds on.</p>
        </div>
        <MapLegend />
      </div>

      {error && <p className="x-error">{error}</p>}

      <ConceptMap concepts={concepts} mastery={mastery} selected={new Set(selected)} onToggle={toggle} disabled={starting} />

      <div className="x-dock" role="toolbar" aria-label="Concept actions">
        {n === 0 ? (
          <>
            <span className="x-dock-text muted">Click the concepts you&apos;re unsure about</span>
            <button type="button" className="x-dock-ghost" onClick={() => setDrawer(true)}>
              ★ Saved{bookmarks.length ? ` (${bookmarks.length})` : ""}
            </button>
          </>
        ) : (
          <>
            <span className="x-dock-text">
              <strong>{n} selected</strong> <span className="muted">· prerequisites are checked too</span>
            </span>
            <button type="button" className="x-dock-ghost" disabled={starting} onClick={() => setSelected([])}>
              Clear
            </button>
            <button type="button" className="x-btn yellow" disabled={starting} onClick={() => confirm(selected)}>
              {starting ? "Preparing…" : `Review ${n} concept${n === 1 ? "" : "s"} →`}
            </button>
          </>
        )}
      </div>

      <BookmarksDrawer
        open={drawer}
        items={bookmarks}
        onClose={() => setDrawer(false)}
        onReview={(conceptId) => {
          setDrawer(false);
          confirm([conceptId]);
        }}
        onRemove={removeBookmark}
      />
    </div>
  );
}
