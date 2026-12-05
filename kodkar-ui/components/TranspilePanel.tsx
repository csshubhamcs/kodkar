"use client";

import { useState } from "react";
import { HighlightedLine, HighlightedTargetLine } from "@/lib/highlight";
import { TRANSPILE_SOURCE, TRANSPILE_TARGETS, type TranspileTargetId } from "@/lib/homepage-data";
import { cn } from "@/lib/utils";

/**
 * The credibility panel: the same program on the left, and what the compiler
 * actually emits on the right.
 *
 * Languages that transpile — Elm, Gleam, Svelte, TypeScript — all show this
 * somewhere on their front page, because it is the single display that answers
 * "is this a real compiler or a toy?". Tabs rather than three columns: a
 * reader compares one target against the source at a time, and three columns
 * of code at 1152px leaves nothing legible.
 */
export default function TranspilePanel() {
  const [target, setTarget] = useState<TranspileTargetId>("java");
  const active = TRANSPILE_TARGETS.find((t) => t.id === target) ?? TRANSPILE_TARGETS[0];

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="grid md:grid-cols-2">
        {/* Source */}
        <div className="border-b border-line md:border-r md:border-b-0">
          <div className="flex h-9 items-center border-b border-line bg-surface-2 px-3">
            <span className="font-mono text-xs text-fg-subtle">marks.kod</span>
          </div>
          <div className="scroll-thin overflow-x-auto">
            <pre className="w-fit min-w-full px-4 py-4 font-mono text-sm leading-[1.7]">
              <code>
                {TRANSPILE_SOURCE.split("\n").map((line, i) => (
                  <span key={i} className="block">
                    <HighlightedLine line={line} />
                  </span>
                ))}
              </code>
            </pre>
          </div>
        </div>

        {/* Target */}
        <div className="bg-surface-2/40">
          <div
            role="tablist"
            aria-label="Compile target"
            className="flex h-9 items-center gap-0.5 border-b border-line bg-surface-2 px-1.5"
          >
            {TRANSPILE_TARGETS.map((t) => {
              const isActive = t.id === target;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setTarget(t.id)}
                  className={cn(
                    "cursor-pointer rounded-sm px-2.5 py-1 font-mono text-xs",
                    "transition-colors duration-150 ease-[var(--ease-out)]",
                    isActive
                      ? "bg-surface text-fg raised-sm"
                      : "text-fg-subtle hover:text-fg",
                  )}
                >
                  {t.filename}
                </button>
              );
            })}
          </div>
          <div className="scroll-thin overflow-x-auto">
            <pre className="w-fit min-w-full px-4 py-4 font-mono text-sm leading-[1.7]">
              <code>
                {active.code.split("\n").map((line, i) => (
                  <span key={i} className="block">
                    <HighlightedTargetLine line={line} />
                  </span>
                ))}
              </code>
            </pre>
          </div>
        </div>
      </div>

      <p className="border-t border-line bg-surface-2 px-4 py-2.5 text-xs text-fg-subtle">
        {active.note}
      </p>
    </div>
  );
}
