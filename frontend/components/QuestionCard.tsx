"use client";

import { useState } from "react";
import RichText from "./RichText";
import type { AnswerResponse, Question } from "@/lib/types";

// "B. Bottom-up" -> "B" (the contract sends the option letter as the answer)
function optionLetter(option: string): string {
  const m = option.match(/^\s*([A-Za-z])[.)]\s/);
  return m ? m[1].toUpperCase() : option;
}

interface Props {
  question: Question;
  conceptName: string;
  locked: boolean; // true after submitting, until the student continues
  submitting: boolean;
  onSubmit: (answer: string) => void;
  result?: AnswerResponse | null; // after grading: colour the right option green, a wrong pick red
}

export default function QuestionCard({ question, conceptName, locked, submitting, onSubmit, result }: Props) {
  const [answer, setAnswer] = useState("");
  const disabled = locked || submitting;

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (answer.trim() && !disabled) onSubmit(answer);
      }}
    >
      <div className="eyebrow">{conceptName}</div>
      <h2 className="question-prompt">
        <RichText text={question.prompt} />
      </h2>

      {question.type === "multiple_choice" && question.options ? (
        <div className="options">
          {question.options.map((opt) => {
            const letter = optionLetter(opt);
            const right = result?.correct_option ? letter === result.correct_option : result?.correct && answer === letter;
            const picked = answer === letter;
            const state = !result ? (picked ? "selected" : "") : right ? "right" : picked ? "wrong" : "dim";
            return (
              <label key={opt} className={`option ${state}`}>
                <input
                  type="radio"
                  name={question.id}
                  value={letter}
                  checked={answer === letter}
                  disabled={disabled}
                  onChange={() => setAnswer(letter)}
                />
                {result && (right || picked) && (
                  <span className="option-mark" aria-hidden="true">
                    {right ? "✓" : "✕"}
                  </span>
                )}
                <span className="option-text">
                  <RichText text={opt} />
                </span>
                {result && right && <span className="option-tag">{picked ? "Your answer · correct" : "Correct answer"}</span>}
                {result && picked && !right && <span className="option-tag">Your answer</span>}
              </label>
            );
          })}
        </div>
      ) : (
        <textarea
          className="short-answer"
          rows={4}
          placeholder="Type your answer…"
          value={answer}
          disabled={disabled}
          onChange={(e) => setAnswer(e.target.value)}
        />
      )}

      {result && question.type === "short_answer" && result.model_answer && (
        <div className="model-answer">
          <span className="cr-key">Model answer</span>
          <p>
            <RichText text={result.model_answer} />
          </p>
        </div>
      )}

      {!locked && (
        <button className="btn primary" type="submit" disabled={!answer.trim() || submitting}>
          {submitting ? "Grading…" : "Submit answer"}
        </button>
      )}
    </form>
  );
}
