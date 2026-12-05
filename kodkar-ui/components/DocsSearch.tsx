"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Fuse from "fuse.js";
import { CornerDownLeft, Search } from "lucide-react";
import { tutorials } from "@/lib/tutorials";
import { examples } from "@/lib/examples";
import { GLOSS } from "@/lib/devanagari";
import { Kbd } from "@/components/ui";
import { cn } from "@/lib/utils";

type Hit = {
  id: string;
  anchor: string;
  kind: "keyword" | "example";
  title: string;
  detail: string;
};

const MAX_HITS = 12;

/**
 * ⌘K search over the keyword reference and every example program.
 *
 * A dialog rather than an inline box in the rail. Every docs site built in the
 * last few years — Deno, Astro, val.town, Effect — landed on the same place,
 * and the reason is that a modal can be summoned from anywhere on a long
 * single-page reference without first scrolling back to the sidebar.
 *
 * Keywords are searchable by their Devanagari and by their literal meaning as
 * well as by the token you type, so someone who remembers "the one that means
 * 'say it'" can still find `boldo`.
 */
export default function DocsSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  const corpus = useMemo<Hit[]>(() => {
    const keywordHits: Hit[] = tutorials.map((t) => {
      const glosses = t.keyword
        .split("/")
        .map((k) => k.trim())
        .map((k) => GLOSS[k])
        .filter(Boolean);
      return {
        id: `kw-${t.id}`,
        anchor: t.id,
        kind: "keyword",
        title: t.keyword,
        detail: [t.title, ...glosses.map((g) => `${g.deva} ${g.literal}`), t.english].join(" · "),
      };
    });
    const exampleHits: Hit[] = examples.map((e) => ({
      id: `ex-item-${e.id}`,
      anchor: `ex-${e.group}`,
      kind: "example",
      title: e.title,
      detail: e.code.split("\n").slice(0, 2).join(" ").slice(0, 80),
    }));
    return [...keywordHits, ...exampleHits];
  }, []);

  const fuse = useMemo(
    () =>
      new Fuse(corpus, {
        keys: [
          { name: "title", weight: 3 },
          { name: "detail", weight: 1 },
        ],
        threshold: 0.4,
        ignoreLocation: true,
        minMatchCharLength: 2,
      }),
    [corpus],
  );

  const trimmed = query.trim();
  const hits = useMemo(() => {
    if (!trimmed) {
      return corpus.filter((h) => h.kind === "keyword").slice(0, MAX_HITS);
    }
    return fuse.search(trimmed).slice(0, MAX_HITS).map((r) => r.item);
  }, [trimmed, fuse, corpus]);

  // Reset the highlight when the query changes. Done during render rather than
  // in an effect — React's documented way to adjust state when an input
  // changes, and it avoids rendering one frame with a stale highlight.
  const [lastQuery, setLastQuery] = useState(trimmed);
  if (lastQuery !== trimmed) {
    setLastQuery(trimmed);
    setActive(0);
  }

  const openDialog = useCallback(() => {
    restoreFocus.current = document.activeElement as HTMLElement | null;
    setOpen(true);
  }, []);

  const closeDialog = useCallback(() => {
    setOpen(false);
    setQuery("");
    restoreFocus.current?.focus();
  }, []);

  // Global shortcuts: ⌘K / Ctrl+K anywhere, and `/` when not already typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) closeDialog();
        else openDialog();
        return;
      }
      if (e.key === "/" && !typing && !open) {
        e.preventDefault();
        openDialog();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, openDialog, closeDialog]);

  // Focusing is a DOM effect, not state — this is what effects are for.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (hit: Hit) => {
    closeDialog();
    // A same-document jump: the reference is one long page, so scroll to the
    // section and record the anchor, exactly as an in-page link would.
    document.getElementById(hit.anchor)?.scrollIntoView({ block: "start" });
    window.history.replaceState(null, "", `#${hit.anchor}`);
  };

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-fg-subtle transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
      >
        <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate">Search docs</span>
        <Kbd className="ml-auto">⌘K</Kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh]"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              closeDialog();
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => (hits.length ? (i + 1) % hits.length : 0));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => (hits.length ? (i - 1 + hits.length) % hits.length : 0));
            }
            if (e.key === "Enter" && hits[active]) {
              e.preventDefault();
              go(hits[active]);
            }
          }}
        >
          <div
            className="absolute inset-0 bg-bg/70"
            onClick={closeDialog}
            aria-hidden
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search documentation"
            className="raised relative flex w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line-strong bg-surface shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-3.5">
              <Search className="h-4 w-4 shrink-0 text-fg-faint" aria-hidden />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Keyword, matlab, ya example…"
                aria-label="Search documentation"
                autoComplete="off"
                className="h-11 min-w-0 flex-1 bg-transparent text-body text-fg placeholder:text-fg-faint focus:outline-none"
              />
              <Kbd>esc</Kbd>
            </div>

            {hits.length === 0 ? (
              <p className="px-3.5 py-6 text-sm text-fg-subtle">
                Kuch nahi mila “{trimmed}” ke liye.
              </p>
            ) : (
              <ul ref={listRef} className="scroll-thin max-h-[52vh] overflow-y-auto p-1.5">
                {hits.map((hit, i) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(hit)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-left",
                        i === active ? "bg-surface-2" : "hover:bg-surface-2",
                      )}
                    >
                      <span
                        className={cn(
                          "shrink-0 font-mono text-xs",
                          hit.kind === "keyword" ? "text-code-keyword" : "text-fg-faint",
                        )}
                      >
                        {hit.kind === "keyword" ? "kw" : "ex"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base text-fg">{hit.title}</span>
                        <span className="block truncate text-xs text-fg-subtle">{hit.detail}</span>
                      </span>
                      {i === active && (
                        <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-fg-faint" aria-hidden />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-3 border-t border-line bg-surface-2 px-3.5 py-2 text-xs text-fg-subtle">
              <span className="flex items-center gap-1.5">
                <Kbd className="h-4">↑</Kbd>
                <Kbd className="h-4">↓</Kbd>
                navigate
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd className="h-4">↵</Kbd>
                open
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
