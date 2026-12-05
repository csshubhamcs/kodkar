"use client";

import { useEffect, useRef } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { registerKodkarLanguage, KODKAR_LANGUAGE_ID } from "@/lib/kodkar-lang";
import { connectLsp, disconnectLsp, notifyDocumentChange } from "@/lib/engine/lsp-connection";
import { registerProviders, refreshLspProviders } from "@/lib/engine/lsp-providers";
import { useTheme } from "@/lib/theme-context";
import { useDocPopupStore } from "@/lib/doc-popup-store";

let docCommandRegistered = false;

function registerDocCommand(monaco: typeof import("monaco-editor")) {
  if (docCommandRegistered) return;
  docCommandRegistered = true;
  monaco.editor.registerCommand("kodkar.showDocs", (_accessor: unknown, keyword: string) => {
    if (typeof keyword !== "string" || !keyword) return;
    useDocPopupStore.getState().open(keyword);
  });
}

export interface CursorState {
  line: number;
  column: number;
  lineCount: number;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  /** Reports caret position and document length for the status bar. */
  onCursor?: (state: CursorState) => void;
}

export default function KodkarEditor({ value, onChange, onRun, onCursor }: Props) {
  const lspConnected = useRef(false);
  const monacoRef = useRef<typeof import("monaco-editor") | null>(null);
  const onRunRef = useRef(onRun);
  const onCursorRef = useRef(onCursor);
  const { monacoTheme } = useTheme();

  // Keep the latest callbacks reachable from the Monaco handlers, which are
  // registered once on mount and would otherwise close over the first render's
  // props forever.
  useEffect(() => {
    onRunRef.current = onRun;
    onCursorRef.current = onCursor;
  }, [onRun, onCursor]);

  useEffect(() => {
    monacoRef.current?.editor.setTheme(monacoTheme);
  }, [monacoTheme]);

  const handleMount: OnMount = (editor, monaco) => {
    monacoRef.current = monaco;
    registerKodkarLanguage(monaco);
    registerDocCommand(monaco);
    // Register all Monaco language providers synchronously so Shift+Alt+F and friends work
    // even if the LSP WebSocket is still opening (providers no-op gracefully when disconnected).
    registerProviders(monaco);
    monaco.editor.setTheme(monacoTheme);
    editor.focus();

    const report = () => {
      const pos = editor.getPosition();
      if (!pos) return;
      onCursorRef.current?.({
        line: pos.lineNumber,
        column: pos.column,
        lineCount: editor.getModel()?.getLineCount() ?? 1,
      });
    };
    report();
    editor.onDidChangeCursorPosition(report);

    // Cmd/Ctrl+Enter → Run
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current?.();
    });

    if (!lspConnected.current) {
      lspConnected.current = true;
      connectLsp(monaco, editor.getValue());
    }

    editor.onDidChangeModelContent(() => {
      const text = editor.getValue();
      notifyDocumentChange(text);
      // Tell Monaco to re-request inlay hints and semantic tokens for the new content.
      refreshLspProviders();
      report();
    });
  };

  useEffect(() => {
    return () => disconnectLsp();
  }, []);

  return (
    <Editor
      height="100%"
      defaultLanguage={KODKAR_LANGUAGE_ID}
      defaultValue={value}
      onChange={(v) => onChange(v ?? "")}
      onMount={handleMount}
      loading={<span className="text-sm text-fg-faint">Editor load ho raha hai…</span>}
      options={{
        fontSize: 15,
        lineHeight: 1.75,
        fontFamily: "var(--font-plex-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
        fontLigatures: false,
        minimap: { enabled: false },
        lineNumbers: "on",
        lineDecorationsWidth: 10,
        lineNumbersMinChars: 3,
        scrollBeyondLastLine: false,
        wordWrap: "on",
        tabSize: 2,
        automaticLayout: true,
        padding: { top: 14, bottom: 14 },
        renderLineHighlight: "line",
        overviewRulerBorder: false,
        overviewRulerLanes: 2,
        scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
        smoothScrolling: true,
        cursorBlinking: "smooth",
        autoClosingBrackets: "beforeWhitespace",
        autoClosingQuotes: "beforeWhitespace",
        bracketPairColorization: {
          enabled: true,
          independentColorPoolPerBracketType: true,
        },
        matchBrackets: "always",
        guides: {
          bracketPairs: true,
          highlightActiveBracketPair: true,
          indentation: true,
        },
      }}
    />
  );
}
