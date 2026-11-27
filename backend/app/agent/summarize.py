"""Summaries shown before a quiz: the whole lecture (overview page) or the selected concepts.

Both are built from the slides and the concept graph. With a model the text is written for the
student; without one it is composed from C's concept summaries, so the pages always render.

The review page shows one card per selected concept (`ConceptCard`: the idea in one line, the key
formula, the common mistake). The cards and the short Markdown summary come from ONE model call,
so starting a session costs no extra latency.
"""

from __future__ import annotations

from app.agent.llm import UNTRUSTED, Asker, LLMError
from app.agent.search import MAX_CHUNK_CHARS
from app.models import ConceptCard, Lecture
from app.schemas import Concept

SYSTEM = f"""TASK: summarize
You write a short review for a university student who has already attended the lecture
and now wants to revise the concepts in "concepts". {UNTRUSTED}

1. "summary_markdown": Markdown that can be skimmed in 10 seconds:
   one bold sentence (at most 25 words) with the core idea of the selected concepts, then bullets,
   each at most 20 words, in the order given. With several concepts: one bullet per concept,
   "**Name** (p. X): the essential idea". With a single concept: 2-3 bullets on its key points or a
   common pitfall, and do not repeat the bold sentence. No headings, no questions, no advice.
2. "cards": one object per concept, same order, with
   - "concept_id": copied exactly from "concepts";
   - "one_line": the essential idea in one plain sentence (at most 30 words). You may bold the one
     key term with **double asterisks**. No formula here.
   - "formula": the concept's key formula(s) from the slides, written in plain Unicode math, not
     LaTeX (e.g. "ŷ = w₁x + w₀    rᵢ = tᵢ − ŷᵢ"); separate two formulas with four spaces.
     "" if the slides give no formula for it.
   - "common_mistake": one sentence (at most 30 words) naming a typical misunderstanding and the
     correct view, e.g. "Measuring residuals perpendicular to the line. They are **vertical** gaps."
     It must follow from what the slides say; "" if they give nothing to go on.
   Page numbers may be written as "p. N" or "pp. N–M"; use only numbers from "pages" or "slides".
Use ONLY what "slides" say. Skip example scenarios from the slides unless they are the idea itself.

Reply with JSON only:
{{"summary_markdown": "...", "cards": [{{"concept_id": "...", "one_line": "...", "formula": "", "common_mistake": ""}}]}}"""

MAX_SLIDES = 12
MAX_FIELD = 400


def fallback(concepts: list[Concept], intro: str = "") -> str:
    lines = [intro, ""] if intro else []
    for c in concepts:
        lines.append(f"- **{c.name}** (p. {', '.join(map(str, c.pages))}): {c.summary}")
    return "\n".join(lines).strip()


def fallback_card(concept: Concept) -> ConceptCard:
    return ConceptCard(concept_id=concept.id, one_line=concept.summary or concept.name)


def _text(value: object) -> str:
    return " ".join(value.split())[:MAX_FIELD] if isinstance(value, str) else ""


def parse_cards(raw: object, concepts: list[Concept]) -> list[ConceptCard]:
    """Model cards, validated: unknown ids dropped, missing concepts filled from the graph.

    Always returns exactly one card per concept, in the concepts' order, so the page never has
    a hole even when the model skips or invents a concept.
    """
    by_id: dict[str, ConceptCard] = {}
    wanted = {c.id for c in concepts}
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        cid = item.get("concept_id")
        one_line = _text(item.get("one_line"))
        if cid in wanted and cid not in by_id and one_line:
            by_id[cid] = ConceptCard(
                concept_id=cid,
                one_line=one_line,
                formula=_text(item.get("formula")),
                common_mistake=_text(item.get("common_mistake")),
            )
    return [by_id.get(c.id) or fallback_card(c) for c in concepts]


def summarize_scope(asker: Asker, lecture: Lecture, concepts: list[Concept]) -> tuple[str, list[ConceptCard]]:
    """(Markdown summary, one card per concept), written by the model or composed from the graph."""
    if not concepts:
        return "", []
    wanted = sorted({p for c in concepts for p in c.pages})[:MAX_SLIDES]
    payload = {
        "lecture": lecture.title or lecture.filename,
        "concepts": [{"id": c.id, "name": c.name, "summary": c.summary, "pages": c.pages} for c in concepts],
        "slides": [
            {"page": p.page, "text": p.text[:MAX_CHUNK_CHARS]} for p in lecture.pages if p.page in wanted
        ],
    }
    try:
        data = asker.ask("summarize", SYSTEM, payload)
        text = data.get("summary_markdown")
        if not isinstance(text, str) or len(text.strip()) < 20:
            raise LLMError("summarize: empty summary")
        return text.strip()[:1500], parse_cards(data.get("cards"), concepts)
    except LLMError:
        names = ", ".join(c.name for c in concepts[:-1])
        last = concepts[-1].name
        intro = (
            f"You are reviewing {len(concepts)} concepts: {names} and {last}."
            if len(concepts) > 1
            else f"You are reviewing one concept: {last}."
        )
        return fallback(concepts, intro), [fallback_card(c) for c in concepts]


def summarize(asker: Asker, lecture: Lecture, concepts: list[Concept]) -> str:
    """Markdown summary only (kept for callers and tests that need just the text)."""
    return summarize_scope(asker, lecture, concepts)[0]
