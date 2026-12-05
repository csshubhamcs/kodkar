"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { Panel, Group, Separator } from "react-resizable-panels";
import { FileCode, Play } from "lucide-react";
import Navbar from "@/components/Navbar";
import OutputPane, { type OutputTab } from "@/components/OutputPane";
import DocPopup from "@/components/DocPopup";
import StatusBar from "@/components/StatusBar";
import { Button } from "@/components/ui/Button";
import { PanelHeader, PanelTitle, ProgressSweep, Segmented, Switch } from "@/components/ui";
import { useIsNarrow } from "@/lib/use-media-query";
import { execute, type Language, type ExecutionHandle } from "@/lib/engine/execute";
import { KodkarWSClient } from "@/lib/engine/ws-client";
import type { CursorState } from "@/components/KodkarEditor";

const KodkarEditor = dynamic(() => import("@/components/KodkarEditor"), { ssr: false });

const DEFAULT_CODE = `// Kodkar mein likho!
manlo naam = "Dost"
boldo("Namaste " + naam)

manlo marks = 85
yadi (marks > 60) {
  boldo("Accha hai!")
} anyatha {
  boldo("Aur mehnat karo")
}
`;

const TARGETS = [
  { value: "java" as const, label: "Java", shortLabel: "Java" },
  { value: "javascript" as const, label: "JavaScript", shortLabel: "JS" },
];

/**
 * The splitter: a 1px rule, nothing more.
 *
 * The library already widens the pointer hit area well past what it draws, so
 * there is no reason to paint a 12px slab of chrome between two panes — 12px
 * of nothing is 12px of code you cannot see. It lights up on hover and while
 * dragging so the affordance is still discoverable.
 */
function ResizeHandle({ orientation }: { orientation: "horizontal" | "vertical" }) {
  const horizontal = orientation === "horizontal";
  return (
    <Separator
      className={
        "bg-line transition-colors duration-150 ease-[var(--ease-out)] " +
        "hover:bg-brand-solid focus-visible:bg-brand-solid active:bg-brand-solid " +
        (horizontal ? "w-px cursor-col-resize" : "h-px cursor-row-resize")
      }
    />
  );
}

/**
 * `?code=` is how every "Run it" link on the site arrives, so it has to be the
 * editor's initial value rather than something applied in an effect — the
 * latter would flash the default program first. Safe to read during the lazy
 * initialiser because the editor itself is `ssr: false`, so nothing derived
 * from `code` is ever server-rendered.
 */
function initialCode(): string {
  if (typeof window === "undefined") return DEFAULT_CODE;
  return new URLSearchParams(window.location.search).get("code") ?? DEFAULT_CODE;
}

export default function PlaygroundPage() {
  const [code, setCode] = useState(initialCode);
  const [output, setOutput] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [generatedCode, setGeneratedCode] = useState("");
  /**
   * The language that actually produced `generatedCode`. Set only when a run
   * completes, cleared the moment one starts. This — not `language` — is what
   * the generated pane names itself after, which is the whole fix for the tab
   * that used to relabel itself `main.js` while still showing Java.
   */
  const [generatedLanguage, setGeneratedLanguage] = useState<Language | null>(null);
  const [language, setLanguage] = useState<Language>("java");
  const [devMode, setDevMode] = useState(false);
  const [outputTab, setOutputTab] = useState<OutputTab>("console");
  const [isRunning, setIsRunning] = useState(false);
  const [inputPrompt, setInputPrompt] = useState<string | null>(null);
  const [cursor, setCursor] = useState<CursorState>({ line: 1, column: 1, lineCount: 1 });

  const wsRef = useRef<KodkarWSClient | null>(null);
  const execHandleRef = useRef<ExecutionHandle | null>(null);
  const runIdRef = useRef(0);
  const isNarrow = useIsNarrow();

  useEffect(() => {
    const ws = new KodkarWSClient();
    ws.connect().catch(() => {});
    wsRef.current = ws;
    return () => ws.disconnect();
  }, []);

  /**
   * One run, for one explicitly named target.
   *
   * The target is a parameter rather than read from state so that a run
   * triggered by flipping the target toggle cannot race the state update and
   * compile the old language — and so that `generatedLanguage` is set from the
   * same value the compiler was handed.
   */
  const runWith = useCallback(
    async (target: Language, { focusConsole = false }: { focusConsole?: boolean } = {}) => {
      const runId = ++runIdRef.current;
      setIsRunning(true);
      setOutput([]);
      setError(null);
      setGeneratedCode("");
      // Nothing has been generated for the new target yet, so for the moment
      // there is no artifact to name. The pane says "generating", not a stale
      // file under a fresh label.
      setGeneratedLanguage(null);
      setInputPrompt(null);
      // Pressing Run always shows its own result — nobody presses Run to keep
      // staring at the code the last run produced. A regeneration caused by the
      // target toggle leaves you where you were looking, which is the generated
      // pane you just opened.
      if (focusConsole) setOutputTab("console");

      try {
        // Both languages need the backend WebSocket (JS source is generated
        // server-side from the shared Xtext grammar) — wait briefly if it is
        // still connecting.
        if (wsRef.current && !wsRef.current.isConnected) {
          await wsRef.current.whenConnected(8000);
        }

        const handle = execute(
          code,
          target,
          (line) => setOutput((prev) => (runId === runIdRef.current ? [...prev, line] : prev)),
          (message) => {
            if (runId === runIdRef.current) setInputPrompt(message);
          },
          wsRef.current ?? undefined,
        );
        execHandleRef.current = handle;

        const result = await handle.result;
        if (runId === runIdRef.current) {
          setError(result.error);
          setGeneratedCode(result.generatedCode);
          // Label and contents are committed together, from the same result.
          setGeneratedLanguage(result.generatedCode ? target : null);
        }
      } catch (e) {
        if (runId === runIdRef.current) {
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (runId === runIdRef.current) {
          setIsRunning(false);
          setInputPrompt(null);
          execHandleRef.current = null;
        }
      }
    },
    [code],
  );

  const handleRun = useCallback(() => {
    void runWith(language, { focusConsole: true });
  }, [runWith, language]);

  /**
   * Switching the compile target while the generated pane is open is a real
   * recompile, not a relabel. Until the new artifact exists the pane keeps
   * telling the truth about the old one (and then about nothing, while the new
   * one is built) — at no point does a filename describe code it did not come
   * from.
   */
  const handleTargetChange = useCallback(
    (next: Language) => {
      if (next === language) return;
      setLanguage(next);
      if (devMode && generatedLanguage !== null) {
        void runWith(next);
      }
    },
    [language, devMode, generatedLanguage, runWith],
  );

  const handleDevModeChange = useCallback((next: boolean) => {
    setDevMode(next);
    setOutputTab(next ? "generated" : "console");
  }, []);

  const handleInputSubmit = useCallback((value: string) => {
    setOutput((prev) => [...prev, `  ${value}`]);
    setInputPrompt(null);
    execHandleRef.current?.respondToPrompt(value);
  }, []);

  const editorPane = (
    <section className="flex h-full min-h-0 flex-col bg-surface" aria-label="Editor">
      <PanelHeader>
        <PanelTitle icon={FileCode}>editor.kod</PanelTitle>
      </PanelHeader>
      <div className="min-h-0 flex-1">
        <KodkarEditor value={code} onChange={setCode} onRun={handleRun} onCursor={setCursor} />
      </div>
    </section>
  );

  const outputPane = (
    <OutputPane
      tab={outputTab}
      onTabChange={setOutputTab}
      devMode={devMode}
      generatedLanguage={generatedLanguage}
      generatedCode={generatedCode}
      output={output}
      error={error}
      isRunning={isRunning}
      inputPrompt={inputPrompt}
      onInputSubmit={handleInputSubmit}
    />
  );

  return (
    <>
      <Navbar />

      {/* svh rather than vh so the mobile browser's collapsing chrome doesn't
          push the status bar off the bottom of the screen. */}
      <div className="flex h-[calc(100svh-3.25rem)] flex-col">
        {/* ── Toolbar ────────────────────────────────────────────────────────
            Three controls, and only three: run it, choose what it compiles to,
            and decide whether you want to see that. Run leads at the left the
            way it does in every playground worth copying; the developer switch
            sits at the far right because it is the one control most people will
            never touch. */}
        <div className="flex shrink-0 items-center gap-2 border-b border-line bg-surface-2 px-3 py-2">
          <Button
            variant="brand"
            size="sm"
            onClick={handleRun}
            disabled={isRunning}
            className="min-w-[5.5rem]"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
            {isRunning ? "Chal raha…" : "Run"}
          </Button>

          <Segmented
            label="Compile target"
            value={language}
            onChange={handleTargetChange}
            options={TARGETS}
          />

          <Switch
            className="ml-auto"
            checked={devMode}
            onChange={handleDevModeChange}
            label="Generated code"
            text="Generated code"
          />
        </div>

        {/* Honest feedback for work of unknown duration — compiling Java on the
            server can take a moment, and silence reads as breakage. */}
        <ProgressSweep active={isRunning} />

        <div className="min-h-0 flex-1">
          {/* Side by side on a real screen; stacked below md. Stacking rather
              than tab-switching is what Go, Rust, Gleam and Svelte all do, and
              it keeps both panes visible while you type on a phone. */}
          <Group
            key={isNarrow ? "stacked" : "split"}
            orientation={isNarrow ? "vertical" : "horizontal"}
            className="h-full"
          >
            <Panel defaultSize={isNarrow ? 58 : 50} minSize={20}>
              {editorPane}
            </Panel>
            <ResizeHandle orientation={isNarrow ? "vertical" : "horizontal"} />
            <Panel defaultSize={isNarrow ? 42 : 50} minSize={20}>
              {outputPane}
            </Panel>
          </Group>
        </div>

        <StatusBar
          line={cursor.line}
          column={cursor.column}
          lineCount={cursor.lineCount}
          target={language === "javascript" ? "JavaScript" : "Java"}
        />
      </div>

      <DocPopup />
    </>
  );
}
