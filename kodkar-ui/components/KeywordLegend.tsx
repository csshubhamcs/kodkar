import Link from "next/link";
import { orderedKeywords, stripTitlePrefix } from "@/lib/kodkar-keywords";
import { GLOSS } from "@/lib/devanagari";
import { cn } from "@/lib/utils";

/** Matches lib/highlight.tsx — the three call-like keywords take the vermillion. */
const BUILTINS = new Set(["boldo", "pucho", "num"]);

/**
 * The whole language on one screen.
 *
 * This is the section that could not exist on any other language's site, so it
 * is the section that carries the identity. Every keyword is shown three ways:
 * as you type it, as it is actually spelled in Devanagari, and as it literally
 * translates. The joke and the documentation are the same object — `manlo` is
 * not a made-up token, it is मान लो, "suppose that", which is exactly what a
 * variable declaration means.
 *
 * Laid out as a lattice of hairlines rather than sixteen cards: a specimen
 * sheet, not a pricing grid. The lattice is also the jaali reference — a
 * perforated screen is a grid before it is an ornament.
 */
export default function KeywordLegend() {
  return (
    <div className="border-t border-l border-line">
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {orderedKeywords.map((k) => {
          const g = GLOSS[k.keyword];
          const role = stripTitlePrefix(k.hover.title);
          return (
            <li key={k.keyword} className="border-r border-b border-line">
              <Link
                href={`/docs#${k.tutorialId}`}
                className="group flex h-full flex-col gap-1 px-4 py-3.5 transition-colors duration-150 ease-[var(--ease-out)] hover:bg-surface-2"
              >
                <span
                  className={cn(
                    "font-mono text-body font-medium",
                    BUILTINS.has(k.keyword) ? "text-code-builtin" : "text-code-keyword",
                  )}
                >
                  {k.keyword}
                </span>

                <span className="text-sm text-fg">
                  {g && <span className="deva">{g.deva}</span>}
                  {g && <span className="mx-1.5 text-fg-faint">·</span>}
                  <span className="text-fg-muted">{g?.literal}</span>
                </span>

                <span className="mt-auto pt-1 text-xs text-fg-subtle">{role}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
