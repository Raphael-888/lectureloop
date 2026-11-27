"use client";

// The top bar on every page: logo (back to upload) and the four steps, worked out from the URL.

import Link from "next/link";
import { usePathname } from "next/navigation";

const STEPS = ["Upload", "Concepts", "Review", "Quiz"];

function stepOf(path: string): number {
  if (path.startsWith("/lecture/")) return 2;
  if (/^\/session\/[^/]+\/quiz/.test(path)) return 4;
  if (/^\/session\/[^/]+\/(summary|notes|mistakes)/.test(path)) return 5; // all four done
  if (path.startsWith("/session/")) return 3;
  return 1;
}

export default function SiteHeader() {
  const current = stepOf(usePathname() ?? "/");
  return (
    <header className="site-header">
      <Link href="/" className="site-logo" title="Upload another lecture">
        <span className="site-logo-mark" aria-hidden="true">
          ↻
        </span>
        LectureLoop
      </Link>
      <nav className="site-steps" aria-label="Steps">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const state = n < current ? "done" : n === current ? "now" : "todo";
          return (
            <span key={s} className={`site-step ${state}`} aria-current={state === "now" ? "step" : undefined}>
              <i>{state === "done" ? "✓" : n}</i>
              {s}
            </span>
          );
        })}
      </nav>
    </header>
  );
}
