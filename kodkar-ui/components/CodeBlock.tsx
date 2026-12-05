"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { HighlightedLine } from "@/lib/highlight";
import { cn } from "@/lib/utils";

/**
 * The one way Kodkar source is shown outside the editor.
 *
 * No fake macOS traffic lights. Every language site worth copying — Rust, Go,
 * Bun, Astro — presents code as a plain framed well with a filename and an
 * action or two. The window chrome is decoration that costs vertical space and
 * says nothing. What a reader actually wants is: what is this file called,
 * what does it print, and can I run it.
 */
interface CodeBlockProps {
  code: string;
  /** Shown in the header strip. Omit for an unlabelled snippet. */
  filename?: string;
  /** Expected stdout, rendered as an attached console strip below the code. */
  output?: string[];
  /** When given, renders a "Run it" link into the playground. */
  playgroundHref?: string;
  /** Line numbers are off by default; short docs examples read better without. */
  lineNumbers?: boolean;
  className?: string;
}

export default function CodeBlock({
  code,
  filename,
  output,
  playgroundHref,
  lineNumbers = false,
  className,
}: CodeBlockProps) {
  const lines = code.replace(/\n+$/, "").split("\n");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked (insecure origin, denied permission). The code stays
      // selectable either way, so there is nothing useful to report.
    }
  }, [code]);

  const hasHeader = Boolean(filename) || Boolean(playgroundHref);

  return (
    <figure className={cn("overflow-hidden rounded-lg border border-line bg-surface", className)}>
      {hasHeader && (
        <div className="flex h-9 items-center justify-between gap-2 border-b border-line bg-surface-2 pr-1 pl-3">
          <span className="truncate font-mono text-xs text-fg-subtle">
            {filename ?? " "}
          </span>
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={copy}
              className="flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-2 text-xs font-medium text-fg-subtle transition-colors duration-150 hover:bg-surface-3 hover:text-fg"
              aria-label={copied ? "Copied" : "Copy code"}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-ok" aria-hidden />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden />
              )}
              <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
            </button>
            {playgroundHref && (
              <Link
                href={playgroundHref}
                className="flex h-7 items-center gap-1 rounded-sm px-2 text-xs font-medium text-brand transition-colors duration-150 hover:bg-brand-soft"
              >
                Run it
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="scroll-thin overflow-x-auto">
        <pre className="w-fit min-w-full px-4 py-3.5 font-mono text-sm leading-[1.7]">
          <code>
            {lines.map((line, i) => (
              <span key={i} className="block">
                {lineNumbers && (
                  <span
                    className="nums mr-4 inline-block w-6 shrink-0 text-right text-fg-faint select-none"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                )}
                <HighlightedLine line={line} />
              </span>
            ))}
          </code>
        </pre>
      </div>

      {output && output.length > 0 && (
        <figcaption className="border-t border-line bg-surface-2 px-4 py-3">
          <p className="mb-1.5 font-mono text-micro font-medium tracking-[0.14em] text-fg-faint uppercase">
            Output
          </p>
          <div className="scroll-thin overflow-x-auto">
            <pre className="w-fit min-w-full font-mono text-sm leading-[1.7] text-fg-muted">
              {output.join("\n")}
            </pre>
          </div>
        </figcaption>
      )}
    </figure>
  );
}
