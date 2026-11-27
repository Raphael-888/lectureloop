"use client";

// The card under a wrong answer: where the agent thinks the gap is, as a chain along prerequisite
// links (root -> ... -> the concept you missed). Two states, so it never claims more than it knows:
//   checking — a prerequisite is suspected and is tested next;
//   found    — the gap is confirmed (its own prerequisites check out) and is being re-taught.

import type { MasteryLabel, RootCauseFocus } from "@/lib/types";

interface Props {
  focus: RootCauseFocus;
  nameOf: (id: string) => string;
  labelOf: (id: string) => MasteryLabel;
  action: { label: string; onClick: () => void };
}

const STATE: Record<MasteryLabel, string> = {
  mastered: "✓ mastered",
  confused: "◐ getting there",
  not_mastered: "✕ needs work",
  untested: "○ not tested",
};

export default function RootCauseCard({ focus, nameOf, labelOf, action }: Props) {
  const { status, root, symptom, path, context } = focus;
  const same = root === symptom;
  const R = nameOf(root);
  const S = nameOf(symptom);

  const eyebrow = status === "checking" ? "Likely root cause · checking next" : "Root cause found";
  const title =
    status === "checking" ? `The gap may be in ${R}, not ${S}` : same ? `The gap is ${R} itself` : `The gap is in ${R}, not ${S}`;
  const text =
    status === "checking"
      ? `${R} comes before ${S} in this lecture. One quick question on it tells us for sure — fix that and the rest follows.`
      : same
        ? "Its prerequisites check out, so the fix is right here. Read the explanation above, then try a new question on it."
        : `Its own prerequisites check out, so this is where to fix it. Once ${R} clicks, ${S} usually follows.`;

  const nodes = [...context.map((id) => ({ id, role: "context" as const })), ...path.map((id) => ({ id, role: id === root ? ("root" as const) : id === symptom ? ("symptom" as const) : ("between" as const) }))];

  return (
    <section className="rc">
      <div className="rc-eyebrow">◎ {eyebrow}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      <div className="rc-chain">
        {nodes.map((n, i) => (
          <span key={n.id} className="rc-step">
            {i > 0 && (
              <span className="rc-arrow" aria-hidden="true">
                →
              </span>
            )}
            <span className={`rc-node ${n.role}`}>
              {nameOf(n.id)}
              <small>
                {n.role === "root"
                  ? status === "checking"
                    ? "○ checking…"
                    : "◎ root cause"
                  : n.role === "symptom"
                    ? "✕ your mistake"
                    : STATE[labelOf(n.id)]}
              </small>
            </span>
          </span>
        ))}
      </div>
      <button type="button" className="x-btn dark rc-cta" onClick={action.onClick}>
        {action.label}
      </button>
    </section>
  );
}
