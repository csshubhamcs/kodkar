import type { Tutorial } from "@/lib/tutorials";
import CodeBlock from "@/components/CodeBlock";
import { KeywordIcon } from "@/lib/icons";
import { glossesFor } from "@/lib/devanagari";
import { cn } from "@/lib/utils";

/** Matches lib/highlight.tsx — the three call-like keywords take the vermillion. */
const BUILTINS = new Set(["boldo", "pucho", "num"]);

interface Props {
  tutorial: Tutorial;
  /**
   * Tighter padding, smaller type and a single column, for the draggable doc
   * popup in the playground. Default (false) is the /docs page.
   */
  compact?: boolean;
}

/**
 * The etymology strip: every keyword this tutorial covers, shown as the token
 * you type, the Devanagari it comes from, and what that Devanagari literally
 * means.
 *
 * This is the part of the docs that does the teaching. `jabtak` is not a
 * while-loop keyword you have to memorise, it is जब तक — "for as long as" —
 * which is already the definition of a while loop. Put the two next to each
 * other and the documentation mostly writes itself.
 */
function Glosses({ keyword, compact }: { keyword: string; compact: boolean }) {
  const glosses = glossesFor(keyword);
  if (glosses.length === 0) return null;

  return (
    <dl
      className={cn(
        "flex flex-col divide-y divide-line overflow-hidden rounded-md border border-line bg-surface-2",
        compact ? "text-sm" : "text-base",
      )}
    >
      {glosses.map((g) => (
        <div key={g.keyword} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2">
          <dt
            className={cn(
              "font-mono font-medium",
              BUILTINS.has(g.keyword) ? "text-code-builtin" : "text-code-keyword",
            )}
          >
            {g.keyword}
          </dt>
          <dd className="flex flex-wrap items-baseline gap-x-2 text-fg">
            <span className="deva">{g.deva}</span>
            <span className="text-fg-faint">·</span>
            <span className="text-fg-muted">{g.literal}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Syntax({ syntax, compact }: { syntax: string; compact: boolean }) {
  return (
    <div>
      <p className="mb-1.5 font-mono text-micro font-medium tracking-[0.14em] text-fg-faint uppercase">
        Syntax
      </p>
      <div className="scroll-thin well overflow-x-auto rounded-md border border-line bg-surface-2 px-3 py-2">
        <pre
          className={cn(
            "w-fit min-w-full font-mono leading-[1.7] text-fg-muted",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {syntax}
        </pre>
      </div>
    </div>
  );
}

/**
 * One keyword's tutorial body — heading, etymology, description, syntax, and a
 * runnable example. Page chrome (hero, overview, examples index) is not part
 * of this component; both /docs and the playground's doc popup render it.
 */
export default function KeywordDocBody({ tutorial: t, compact = false }: Props) {
  return (
    <div className={cn("flex flex-col", compact ? "gap-4" : "gap-6")}>
      <header className="flex items-start gap-3">
        <span
          className={cn(
            "grid shrink-0 place-items-center rounded-md border border-brand-line bg-brand-soft text-brand",
            compact ? "h-8 w-8" : "h-9 w-9",
          )}
        >
          <KeywordIcon name={t.icon} className={compact ? "h-4 w-4" : "h-4 w-4"} />
        </span>
        <div className="min-w-0">
          <h2
            className={cn("font-semibold tracking-tight text-fg", compact ? "text-h4" : "text-h3")}
          >
            {t.title}
          </h2>
          <p className="mt-0.5 font-mono text-xs text-fg-subtle">{t.keyword}</p>
        </div>
      </header>

      <Glosses keyword={t.keyword} compact={compact} />

      <p className={cn("max-w-prose text-fg-muted", compact ? "text-base" : "text-body")}>
        {t.description}
      </p>

      <Syntax syntax={t.syntax} compact={compact} />

      <CodeBlock
        code={t.code}
        filename={`${t.id}.kod`}
        output={t.output}
        playgroundHref={`/playground?code=${encodeURIComponent(t.code)}`}
      />
    </div>
  );
}
