"use client";

import { cn } from "@/lib/utils";

/* ── Badge ───────────────────────────────────────────────────────────────
   The only pill shape in the system. Every other corner is squared off. */

type Tone = "neutral" | "brand" | "ok" | "danger" | "indigo" | "haldi";

const TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-fg-muted border-line",
  brand: "bg-brand-soft text-brand border-brand-line",
  ok: "bg-ok-soft text-ok border-ok-line",
  danger: "bg-danger-soft text-danger border-danger-line",
  indigo: "bg-indigo-soft text-indigo border-indigo-line",
  haldi: "bg-haldi-soft text-haldi border-haldi-line",
};

export function Badge({
  tone = "neutral",
  mono = false,
  className,
  children,
}: {
  tone?: Tone;
  mono?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        mono && "font-mono",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ── Eyebrow ─────────────────────────────────────────────────────────────
   The small tracked label above a section heading. Used once per section and
   never twice in a row. */

export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "font-mono text-micro font-medium tracking-[0.16em] text-fg-subtle uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}

/* ── Kbd ─────────────────────────────────────────────────────────────────── */

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-line-strong",
        "raised-sm bg-surface px-1.5 font-sans text-micro font-medium text-fg-subtle",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/* ── Status dot ──────────────────────────────────────────────────────────
   Colour alone never carries the meaning — every use pairs this with a text
   label, so it stays legible to anyone who cannot separate the hues. */

export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  const fill: Record<Tone, string> = {
    neutral: "bg-fg-faint",
    brand: "bg-brand",
    ok: "bg-ok",
    danger: "bg-danger",
    indigo: "bg-indigo",
    haldi: "bg-haldi",
  };
  return (
    <span
      aria-hidden
      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", fill[tone], className)}
    />
  );
}

/* ── Indeterminate progress ──────────────────────────────────────────────
   A 2px sweep for work of unknown duration (compile, then run). Deliberately
   not a percentage bar — we cannot know how long a user's program will take,
   and a fake percentage is worse than an honest "still going". */

export function ProgressSweep({ active, className }: { active: boolean; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label="Running"
      aria-busy={active}
      className={cn(
        "pointer-events-none relative h-0.5 shrink-0 overflow-hidden bg-transparent",
        active && "progress-sweep",
        className,
      )}
    />
  );
}

/* ── Switch ──────────────────────────────────────────────────────────────
   A switch, not a checkbox: it takes effect the moment it moves, with no
   confirming action anywhere. `text` renders a visible label inside the
   control so the words are part of the hit area rather than a separate thing
   sitting next to it — at toolbar density that difference is most of the
   target. When `text` is given it *is* the accessible name; `label` is the
   fallback for the bare track. */

export function Switch({
  checked,
  onChange,
  label,
  text,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  text?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={text ? undefined : label}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-sm px-1 py-1.5",
        "text-xs font-medium transition-colors duration-150 ease-[var(--ease-out)]",
        checked ? "text-fg" : "text-fg-subtle hover:text-fg",
        className,
      )}
    >
      {text ? <span className="whitespace-nowrap">{text}</span> : null}
      <span
        aria-hidden
        className={cn(
          "well relative block h-5 w-9 shrink-0 rounded-full border",
          "transition-colors duration-150 ease-[var(--ease-out)]",
          checked ? "border-brand-solid bg-brand-solid" : "border-line-strong bg-surface-3",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-3.5 w-3.5 rounded-full shadow-[var(--shadow-xs)]",
            "transition-[left] duration-150 ease-[var(--ease-out)]",
            checked ? "left-[18px] bg-brand-fg" : "left-0.5 bg-fg-subtle",
          )}
        />
      </span>
    </button>
  );
}

/* ── Segmented control ───────────────────────────────────────────────────
   Used for the compile target. A segmented control rather than a <select>
   because there are exactly two options and both deserve to be visible —
   "this language really does compile to both" is part of the pitch. */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (next: T) => void;
  /** `shortLabel`, when given, replaces `label` below the `sm` breakpoint. */
  options: ReadonlyArray<{ value: T; label: string; shortLabel?: string }>;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="well inline-flex items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "cursor-pointer rounded-xs px-2.5 py-1 text-xs font-medium",
              "transition-colors duration-150 ease-[var(--ease-out)]",
              active ? "raised-sm bg-surface text-fg" : "text-fg-subtle hover:text-fg",
            )}
          >
            {option.shortLabel ? (
              <>
                <span className="sm:hidden">{option.shortLabel}</span>
                <span className="hidden sm:inline">{option.label}</span>
              </>
            ) : (
              option.label
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── Panel chrome ────────────────────────────────────────────────────────
   The header strip shared by the editor, the console and the generated-code
   panel. A fixed 36px so all three line up across the split. */

export function PanelHeader({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-9 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-2 px-3",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Small label used inside panel headers. Monospaced, because it names a file. */
export function PanelTitle({
  icon: Icon,
  children,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-fg-muted">
      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0 text-fg-faint" /> : null}
      <span className="truncate font-mono">{children}</span>
    </span>
  );
}
