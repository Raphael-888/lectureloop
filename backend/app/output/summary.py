"""The session summary screen: what was answered, what moved, and which hidden gaps were found.

Built from stored session data only (no model call), like the notes, so it is instant and free.
"""

from __future__ import annotations

import re
from datetime import datetime

from app.agent.paths import context_of, prereq_path
from app.learner.bkt import MASTERY_THRESHOLD, label_for, params_for
from app.models import (
    Lecture,
    QuestionItem,
    Session,
    SessionSummary,
    SummaryConcept,
    SummaryMistake,
    SummaryNote,
    SummaryRootCause,
)
from app.output.notes import reviewed_concepts, weak_concepts

MAX_NOTES = 4
NOTE_CHARS = 220


def _time(iso: str) -> datetime | None:
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return None


def _seconds(session: Session) -> int:
    start = _time(session.created_at)
    end = _time(session.trace[-1].time) if session.trace else None
    return max(0, int((end - start).total_seconds())) if start and end else 0


def _short(text: str) -> str:
    """First sentence or two, at most NOTE_CHARS, cut on a word boundary."""
    text = " ".join(text.split())
    sentences = re.split(r"(?<=[.!?])\s+", text)
    out = sentences[0]
    for s in sentences[1:]:
        if len(out) + len(s) + 1 > NOTE_CHARS:
            break
        out += " " + s
    if len(out) > NOTE_CHARS:
        out = out[:NOTE_CHARS].rsplit(" ", 1)[0] + "…"
    return out


def build_summary(lecture: Lecture, session: Session) -> SessionSummary:
    prior = params_for()["prior"]
    by_id = {c.id: c for c in lecture.concepts}
    scope = session.targets or [c.id for c in lecture.concepts]

    def mastered(cid: str) -> bool:
        return session.p.get(cid, 0.0) >= MASTERY_THRESHOLD

    concepts = []
    for c in reviewed_concepts(lecture, session):
        tested = c.id in session.p
        p_after = session.p.get(c.id)
        concepts.append(
            SummaryConcept(
                concept_id=c.id,
                name=c.name,
                pages=c.pages,
                p_before=round(prior, 3),
                p_after=round(p_after, 3) if p_after is not None else None,
                label=label_for(p_after if tested else prior, tested=tested),
                in_scope=c.id in scope,
            )
        )

    roots = []
    for r in session.root_causes:
        if r.root not in by_id or r.symptom not in by_id:
            continue
        ex = session.explanations.get(r.root)
        pages = [ex.citation.page] if ex and ex.citation else []
        pages += [p for p in by_id[r.root].pages if p not in pages]
        path = prereq_path(lecture.concepts, r.root, r.symptom)
        roots.append(
            SummaryRootCause(
                symptom=r.symptom,
                root=r.root,
                path=path,
                context=context_of(lecture.concepts, r.root, set(session.p), path),
                hidden=r.root != r.symptom,
                fixed=mastered(r.root),
                explanation=_short(ex.text) if ex else by_id[r.root].summary,
                pages=pages[:3],
            )
        )

    cards = {c.concept_id: c for c in session.scope_cards}
    notes = []
    for cid in weak_concepts(lecture, session)[:MAX_NOTES]:
        concept = by_id[cid]
        ex = session.explanations.get(cid)
        card = cards.get(cid)
        if card and card.common_mistake:
            text, page = card.common_mistake, concept.pages[0]
        elif ex:
            text, page = _short(ex.text), ex.citation.page if ex.citation else concept.pages[0]
        else:
            text, page = concept.summary, concept.pages[0]
        notes.append(SummaryNote(concept_id=cid, text=text, page=page))

    mistakes = _mistakes(lecture, session, roots)

    responses = session.responses.values()
    return SessionSummary(
        session_id=session.id,
        lecture_id=lecture.id,
        lecture_title=lecture.title or lecture.filename,
        done=session.done,
        answered=len(session.answers),
        correct=sum(1 for r in responses if r.get("correct")),
        seconds=_seconds(session),
        mastered=sum(1 for cid in scope if mastered(cid)),
        scope_total=len(scope),
        concepts=concepts,
        root_causes=roots,
        notes=notes,
        mistakes=mistakes,
    )


def _option_text(item: QuestionItem, letter: str | None) -> str:
    for option in item.options or []:
        if letter and option[:1].upper() == letter.upper():
            return option[3:].strip() if option[1:3] in (". ", ") ") else option
    return letter or ""


def _mistakes(lecture: Lecture, session: Session, roots: list[SummaryRootCause]) -> list[SummaryMistake]:
    """Every question answered wrong, in the order it was asked, with the right answer beside it."""
    pages = {c.id: c.pages for c in lecture.concepts}
    root_of = {r.root: r.symptom for r in roots if r.hidden}
    traced_to = {r.symptom: r.root for r in roots if r.hidden}
    out = []
    for number, (qid, answer) in enumerate(session.answers.items(), start=1):
        response = session.responses.get(qid) or {}
        item = session.issued.get(qid)
        if item is None or response.get("correct", True):
            continue
        if item.type == "multiple_choice":
            yours = _option_text(item, (answer.strip()[:1] or "").upper()) or answer
            right = _option_text(item, item.answer)
        else:
            yours, right = answer.strip() or "(blank)", item.reference
        cid = item.concept_id
        out.append(
            SummaryMistake(
                number=number,
                question_id=qid,
                concept_id=cid,
                type=item.type,
                prompt=item.prompt,
                your_answer=yours[:400],
                correct_answer=right[:400],
                explanation=_short(item.reference) if item.type == "multiple_choice" and item.reference else "",
                page=item.page or (pages.get(cid) or [None])[0],
                root_of=root_of.get(cid),
                traced_to=traced_to.get(cid),
            )
        )
    return out
