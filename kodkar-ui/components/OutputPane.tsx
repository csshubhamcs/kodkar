"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, FileCode, Terminal } from "lucide-react";
import OutputPanel, { consoleStatus } from "@/components/OutputPanel";
import DevPanel from "@/components/DevPanel";
import { Dot, PanelHeader } from "@/components/ui";
import type { Language } from "@/lib/engine/execute";
import { cn } from "@/lib/utils";

export type OutputTab = "console" | "generated";

interface Props {
  tab: OutputTab;
  onTabChange: (tab: OutputTab) => void;
  /** Dev mode off means the generated view does not exist at all. */
  devMode: boolean;
  /**
   * The language that produced `generatedCode`, set only when a run completed.
   * `null` until then. Everything the generated tab says about itself — its
   * filename, its syntax highlighting — is derived from this and never from
   * whatever the toolbar's target toggle currently reads.
   */
  generatedLanguage: Language | null;
  generatedCode: string;
  output: string[];
  error: string | null;
  isRunning: boolean;
  inputPrompt: string | null;
  onInputSubmit: (value: string) => void;
}

/** The file the compiler actually wrote. There is no third possibility. */
function generatedFilename(language: Language | null): string | null {
  if (language === "javascript") return "main.js";
  if (language === "java") return "Main.java";
  return null;
}

/**
 * The output half of the playground.
 *
 * Tabs rather than a third resizable panel. Gleam's playground (Output /
 * Compiled Erlang / Compiled JavaScript) and Svelte's (Result / JS output /
 * CSS output / AST) both settled on this, and the reason is the same for
 * Kodkar: the generated code is *another view of the same run*, not a separate
 * workspace.
 *
 * The invariant this component exists to hold: the filename on the tab and the
 * code in the pane always describe the same artifact. `main.js` never contains
 * Java. The only way to satisfy that is to name the tab after what was
 * generated rather than after what is selected — those are different facts, and
 * they diverge the instant the target toggle moves.
 */
export default function OutputPane({
  tab,
  onTabChange,
  devMode,
  generatedLanguage,
  generatedCode,
  output,
  error,
  isRunning,
  inputPrompt,
  onInputSubmit,
}: Props) {
  // With dev mode off there is only one view, whatever `tab` happens to hold.
  const activeTab: OutputTab = devMode ? tab : "console";
  const status = consoleStatus(output, error, isRunning, inputPrompt);

  const filename = generatedCode ? generatedFilename(generatedLanguage) : null;
  const hasArtifact = filename !== null;
  const generatedLabel = filename ?? (isRunning ? "Generating…" : "Generated");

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
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable — the pane is selectable, so nothing to report.
    }
  }, [generatedCode]);

  const tabs: Array<{ id: OutputTab; label: string; icon: typeof Terminal; mono: boolean }> = [
    { id: "console", label: "Console", icon: Terminal, mono: false },
  ];
  if (devMode) {
    tabs.push({ id: "generated", label: generatedLabel, icon: FileCode, mono: hasArtifact });
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-surface" aria-label="Output">
      <PanelHeader className="pr-1 pl-1">
        <div role="tablist" aria-label="Output view" className="flex min-w-0 items-center gap-0.5">
          {tabs.map(({ id, label, icon: Icon, mono }) => {
            const active = id === activeTab;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className={cn(
                  "flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium",
                  "transition-colors duration-150 ease-[var(--ease-out)]",
                  active ? "raised-sm bg-surface text-fg" : "text-fg-subtle hover:text-fg",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className={cn("truncate", mono && "font-mono")}>{label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === "console" ? (
          /* The word is always present — the dot alone never carries meaning. */
          <span className="flex shrink-0 items-center gap-1.5 pr-2 text-xs text-fg-subtle">
            <Dot tone={status.tone} />
            <span className="hidden sm:inline">{status.label}</span>
          </span>
        ) : (
          hasArtifact && (
            <button
              type="button"
              onClick={copy}
              className="flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm px-2 text-xs font-medium text-fg-subtle transition-colors duration-150 hover:bg-surface-3 hover:text-fg"
              aria-label={copied ? "Copied" : `Copy generated ${filename}`}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-ok" aria-hidden />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden />
              )}
              <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
            </button>
          )
        )}
      </PanelHeader>

      <div className="min-h-0 flex-1">
        {activeTab === "console" ? (
          <OutputPanel
            output={output}
            error={error}
            isRunning={isRunning}
            inputPrompt={inputPrompt}
            onInputSubmit={onInputSubmit}
          />
        ) : (
          <DevPanel
            code={hasArtifact ? generatedCode : ""}
            language={hasArtifact ? generatedLanguage : null}
            pending={isRunning}
          />
        )}
      </div>
    </section>
  );
}
