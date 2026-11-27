"use client";

// One concept on the review page: the idea in one line, the key formula, the common mistake,
// what it builds on (the prerequisites the tutor checks first) and its slides.
// Page numbers anywhere on the card open that page in the slides pane.

import { LABEL_TEXT } from "./ConceptCloud";
import RichText, { pageRuns } from "./RichText";
import type { Concept, ConceptCard, MasteryLabel } from "@/lib/types";

interface Props {
  index: number;
  concept: Concept;
  card: ConceptCard;
  labelOf: (conceptId: string) => MasteryLabel;
  nameOf: (conceptId: string) => string;
  onPage: (page: number) => void;
}

export function StatusDot({ label }: { label: MasteryLabel }) {
  return <span className={`status-dot m-${label}`} aria-hidden="true" />;
}

export default function ConceptReviewCard({ index, concept, card, labelOf, nameOf, onPage }: Props) {
  const label = labelOf(concept.id);
  const formulas = (card.formula ?? "").split(/\s{3,}/).filter((f) => f.trim());

  return (
    <section className="card concept-review" id={`concept-${concept.id}`}>
      <header className="cr-head">
        <span className="cr-index">{index}</span>
        <h2>{concept.name}</h2>
        <span className={`cr-status m-${label}`}>
          <StatusDot label={label} />
          {LABEL_TEXT[label]}
        </span>
      </header>

      <div className="cr-row">
        <div className="cr-key">In one line</div>
        <div className="cr-val">
          <RichText text={card.one_line} onPage={onPage} />
        </div>
      </div>

      {formulas.length > 0 && (
        <div className="cr-row">
          <div className="cr-key">Key formula</div>
          <div className="cr-val cr-formula">
            {formulas.map((f, i) => (
              <span key={i}>{f.trim()}</span>
            ))}
          </div>
        </div>
      )}

      {card.common_mistake && (
        <div className="cr-row cr-mistake">
          <div className="cr-key">Common mistake</div>
          <div className="cr-val">
            <RichText text={card.common_mistake} onPage={onPage} />
          </div>
        </div>
      )}

      <div className="cr-row">
        <div className="cr-key">Builds on</div>
        <div className="cr-val">
          {concept.prerequisites.length === 0 ? (
            <span className="muted">Nothing — this is a starting concept.</span>
          ) : (
            <>
              <div className="cr-chips">
                {concept.prerequisites.map((id) => (
                  <span key={id} className="cr-chip">
                    <StatusDot label={labelOf(id)} />
                    {nameOf(id)}
                  </span>
                ))}
              </div>
              <div className="cr-hint">
                If you miss questions here, the tutor checks {concept.prerequisites.length === 1 ? "this one" : "these"} first.
              </div>
            </>
          )}
        </div>
      </div>

      <div className="cr-row">
        <div className="cr-key">Slides</div>
        <div className="cr-val cr-chips">
          {pageRuns(concept.pages).map(([a, b]) => (
            <button key={a} type="button" className="page-chip" onClick={() => onPage(a)} title={`Show slide ${a}`}>
              {a === b ? `p. ${a}` : `pp. ${a}–${b}`} ↗
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
