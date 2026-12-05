"use client";

import Editor from "@monaco-editor/react";
import type { Language } from "@/lib/engine/execute";
import { useTheme } from "@/lib/theme-context";
import { registerKodkarLanguage } from "@/lib/kodkar-lang";

interface Props {
  /** The generated source. Empty until a run has actually produced some. */
  code: string;
  /**
   * The language that *produced* `code` — never the language currently selected
   * in the toolbar. `null` means nothing has been generated yet, in which case
   * there is no artifact to name and none to syntax-highlight.
   */
  language: Language | null;
  /** A regeneration is in flight. Show that, never stale code under a new name. */
  pending: boolean;
}

/**
 * The generated-code body. Read-only, same Monaco, same theme — the compiler's
 * output is presented with exactly as much care as its input, which is the
 * whole reason to show it at all.
 *
 * The panel is a window onto an artifact that exists. If no artifact exists it
 * says so rather than drawing an empty editor, and while one is being rebuilt
 * it says that instead of leaving the previous one on screen wearing the wrong
 * name.
 */
export default function DevPanel({ code, language, pending }: Props) {
  const { monacoTheme } = useTheme();

  if (pending) {
    return (
      <div className="flex h-full items-start bg-surface px-4 py-3">
        <p className="font-mono text-sm text-fg-subtle">Compile ho raha hai…</p>
      </div>
    );
  }

  if (!code || !language) {
    return (
      <div className="flex h-full items-start bg-surface px-4 py-3">
        <p className="font-mono text-sm text-fg-faint">
          Abhi tak kuch generate nahi hua. Run dabao — generated code yahan dikhega.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 bg-surface">
      <Editor
        height="100%"
        language={language === "javascript" ? "javascript" : "java"}
        path={language === "javascript" ? "kodkar-generated/main.js" : "kodkar-generated/Main.java"}
        value={code}
        theme={monacoTheme}
        beforeMount={(monaco) => registerKodkarLanguage(monaco)}
        options={{
          readOnly: true,
          domReadOnly: true,
          fontSize: 13,
          lineHeight: 1.7,
          fontFamily: "var(--font-plex-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
          fontLigatures: false,
          minimap: { enabled: false },
          lineNumbers: "on",
          lineDecorationsWidth: 8,
          lineNumbersMinChars: 3,
          scrollBeyondLastLine: false,
          wordWrap: "on",
          renderLineHighlight: "none",
          overviewRulerLanes: 0,
          scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
          padding: { top: 10, bottom: 10 },
          automaticLayout: true,
        }}
      />
    </div>
  );
}
