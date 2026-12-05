"use client";

import { useEffect, useRef } from "react";
import { CircleAlert, CornerDownLeft } from "lucide-react";

interface Props {
  output: string[];
  error: string | null;
  isRunning: boolean;
  inputPrompt: string | null;
  onInputSubmit: (value: string) => void;
}

export type ConsoleStatus = {
  tone: "neutral" | "brand" | "ok" | "danger" | "haldi";
  label: string;
};

/**
 * What the console strip should say. Lives here rather than in the pane that
 * draws it so the wording and the body can never drift apart.
 */
export function consoleStatus(
  output: string[],
  error: string | null,
  isRunning: boolean,
  inputPrompt: string | null,
): ConsoleStatus {
  if (inputPrompt !== null) return { tone: "haldi", label: "Waiting for input" };
  if (isRunning) return { tone: "brand", label: "Running" };
  if (error) return { tone: "danger", label: "Error" };
  if (output.length > 0) return { tone: "ok", label: "Done" };
  return { tone: "neutral", label: "Idle" };
}

/**
 * The console body.
 *
 * Styled as a transcript rather than a log viewer: program output, the prompts
 * it asks for, and the answers that were typed all sit in one column in
 * reading order, because that is how a terminal session actually reads back.
 * Printed lines carry no marker at all — a `>` in front of every line is noise
 * that makes real output harder to scan. Prompts and errors are what get
 * marked, because they are the interruptions.
 */
export default function OutputPanel({
  output,
  error,
  isRunning,
  inputPrompt,
  onInputSubmit,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // An empty-string prompt is still a prompt — only `null` means "no input expected".
  const awaitingInput = inputPrompt !== null;

  useEffect(() => {
    if (awaitingInput) inputRef.current?.focus();
  }, [awaitingInput]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [output, inputPrompt, error]);

  return (
    <div
      ref={scrollRef}
      className="scroll-thin h-full min-h-0 overflow-auto bg-surface px-3 py-3 font-mono text-sm leading-[1.7]"
      role="log"
      aria-live="polite"
      aria-label="Program output"
    >
      {output.length === 0 && !error && !isRunning && !awaitingInput && (
        <p className="px-1 text-fg-faint">
          Kuch chala nahi abhi. Run dabao — output yahan aayega.
        </p>
      )}

      {output.map((line, i) => (
        <div key={i} className="px-1 break-words whitespace-pre-wrap text-fg">
          {line === "" ? " " : line}
        </div>
      ))}

      {awaitingInput && (
        <div className="mt-2 rounded-md border border-haldi-line bg-haldi-soft p-2.5">
          {inputPrompt && (
            <p className="mb-2 px-0.5 break-words whitespace-pre-wrap text-haldi">{inputPrompt}</p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = inputRef.current?.value ?? "";
              onInputSubmit(val);
              if (inputRef.current) inputRef.current.value = "";
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="kodkar-stdin" className="sr-only">
              {inputPrompt || "Program input"}
            </label>
            <input
              id="kodkar-stdin"
              ref={inputRef}
              type="text"
              autoComplete="off"
              className="well min-w-0 flex-1 rounded-sm border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-sm text-fg placeholder:text-fg-faint focus:border-haldi focus:outline-none"
              placeholder="Jawab likho…"
            />
            <button
              type="submit"
              className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm border border-line-strong bg-surface px-2.5 text-xs font-medium text-fg transition-colors duration-150 hover:bg-surface-2"
            >
              <CornerDownLeft className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Bhejo</span>
            </button>
          </form>
        </div>
      )}

      {error && (
        <div className="mt-2 rounded-md border border-danger-line bg-danger-soft p-2.5">
          <p className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold text-danger">
            <CircleAlert className="h-3.5 w-3.5" aria-hidden />
            Kuch galat ho gaya
          </p>
          <p className="break-words whitespace-pre-wrap text-danger">{error}</p>
        </div>
      )}
    </div>
  );
}
