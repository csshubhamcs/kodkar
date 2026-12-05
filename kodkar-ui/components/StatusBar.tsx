"use client";

import { useEffect, useState } from "react";
import { subscribeLspStatus, type LspStatus } from "@/lib/engine/lsp-connection";
import { Dot, Kbd } from "@/components/ui";

/**
 * Offline is a first-class state, not an error. The backend may simply not be
 * running, and when it isn't the editor still highlights, still indents, still
 * lets you type — so the strip names what you still have rather than what
 * broke.
 */
const LSP: Record<LspStatus, { label: string; tone: "ok" | "haldi" | "neutral" }> = {
  ready: { label: "Language server", tone: "ok" },
  connecting: { label: "Connecting…", tone: "haldi" },
  offline: { label: "Offline — basic editing", tone: "neutral" },
};

interface Props {
  line: number;
  column: number;
  lineCount: number;
  target: string;
}

/**
 * The bottom strip of the playground — the same four things an IDE puts there:
 * whether intelligence is live, where the caret is, how big the file is, and
 * how to run it.
 */
export default function StatusBar({ line, column, lineCount, target }: Props) {
  const [lsp, setLsp] = useState<LspStatus>("offline");

  useEffect(() => subscribeLspStatus(setLsp), []);

  const status = LSP[lsp];

  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-line bg-surface-2 px-3 text-xs text-fg-subtle">
      <span className="flex min-w-0 items-center gap-1.5">
        <Dot tone={status.tone} />
        <span className="truncate">{status.label}</span>
      </span>

      <span className="ml-auto flex shrink-0 items-center gap-3 sm:gap-4">
        <span className="hidden items-center gap-1.5 lg:flex">
          Run
          <Kbd className="h-4">⌘</Kbd>
          <Kbd className="h-4">↵</Kbd>
        </span>
        <span className="nums hidden sm:inline">{target}</span>
        <span className="nums">
          Ln {line}, Col {column}
        </span>
        <span className="nums hidden md:inline">{lineCount} lines</span>
      </span>
    </footer>
  );
}
