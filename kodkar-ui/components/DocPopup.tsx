"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { GripVertical, X } from "lucide-react";
import { useDocPopupStore } from "@/lib/doc-popup-store";
import { tutorials, KEYWORD_ENTRIES, KEYWORD_TO_TUTORIAL_ID } from "@/lib/tutorials";
import KeywordDocBody from "@/components/KeywordDocBody";
import { KeywordIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

const POPUP_WIDTH = 720;
const POPUP_HEIGHT = 560;

function defaultPosition() {
  if (typeof window === "undefined") return { x: 24, y: 24 };
  const x = Math.max(24, window.innerWidth - POPUP_WIDTH - 24);
  const y = Math.max(24, (window.innerHeight - POPUP_HEIGHT) / 2);
  return { x, y };
}

export default function DocPopup() {
  const isOpen = useDocPopupStore((s) => s.isOpen);
  const selectedKeyword = useDocPopupStore((s) => s.selectedKeyword);
  const position = useDocPopupStore((s) => s.position);
  const close = useDocPopupStore((s) => s.close);
  const select = useDocPopupStore((s) => s.select);
  const setPosition = useDocPopupStore((s) => s.setPosition);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{ offsetX: number; offsetY: number } | null>(null);
  const [localPos, setLocalPos] = useState<{ x: number; y: number } | null>(null);
  const localPosRef = useRef<{ x: number; y: number } | null>(null);
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    function check() { setIsNarrow(window.innerWidth < 768); }
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const onHeaderPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore pointer events that originate from the close button.
    if ((e.target as HTMLElement).closest("button")) return;
    const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    setDragState({ offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top });
    const start = { x: rect.left, y: rect.top };
    localPosRef.current = start;
    setLocalPos(start);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  useEffect(() => {
    if (!dragState) return;
    function clamp(x: number, y: number) {
      const maxX = window.innerWidth - 100; // keep at least 100px of popup on-screen
      const maxY = window.innerHeight - 40; // keep at least the header visible
      return {
        x: Math.min(Math.max(0, x), Math.max(0, maxX)),
        y: Math.min(Math.max(0, y), Math.max(0, maxY)),
      };
    }
    function onMove(e: PointerEvent) {
      const next = clamp(e.clientX - dragState!.offsetX, e.clientY - dragState!.offsetY);
      localPosRef.current = next;
      setLocalPos(next);
    }
    function onUp() {
      const final = localPosRef.current;
      if (final) setPosition(final.x, final.y);
      setDragState(null);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragState, setPosition]);

  // On window resize, if persisted position goes off-screen, clear it (use default).
  useEffect(() => {
    function onResize() {
      const p = useDocPopupStore.getState().position;
      if (!p) return;
      if (p.x < 0 || p.y < 0 || p.x > window.innerWidth - 100 || p.y > window.innerHeight - 40) {
        useDocPopupStore.setState({ position: null });
      }
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Escape key closes popup, but only when focus is inside it.
  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (dialogRef.current && dialogRef.current.contains(document.activeElement)) {
        close();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  if (!isOpen) return null;

  const tutorialId = KEYWORD_TO_TUTORIAL_ID[selectedKeyword] ?? "boldo";
  const tutorial = tutorials.find((t) => t.id === tutorialId) ?? tutorials[0];
  const pos = localPos ?? position ?? defaultPosition();

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="false"
      aria-label="Kodkar keyword documentation"
      className={cn(
        "fixed z-50 flex flex-col overflow-hidden border border-line-strong bg-surface",
        "shadow-[var(--shadow-lg)]",
        !isNarrow && "rounded-xl",
      )}
      style={
        isNarrow
          ? { left: 0, top: 0, width: "100vw", height: "100vh" }
          : {
              left: pos.x,
              top: pos.y,
              width: `min(${POPUP_WIDTH}px, 90vw)`,
              height: `min(${POPUP_HEIGHT}px, 85vh)`,
            }
      }
      tabIndex={-1}
    >
      {/* Header — also the drag handle on wide screens */}
      <div
        className={cn(
          "flex h-9 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-2 pr-1 pl-2.5 select-none",
          !isNarrow && "cursor-grab active:cursor-grabbing",
        )}
        onPointerDown={isNarrow ? undefined : onHeaderPointerDown}
        data-drag-handle
      >
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-fg-muted">
          {!isNarrow && <GripVertical className="h-3.5 w-3.5 shrink-0 text-fg-faint" aria-hidden />}
          <span className="truncate">Keyword reference</span>
        </span>
        <button
          type="button"
          onClick={close}
          aria-label="Close documentation"
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-subtle transition-colors duration-150 hover:bg-surface-3 hover:text-fg"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {/* Body: keyword list + content (a select on narrow screens) */}
      <div className={cn("min-h-0 flex-1", isNarrow ? "flex flex-col" : "flex")}>
        {isNarrow ? (
          <div className="shrink-0 border-b border-line bg-surface-2 px-3 py-2">
            <label
              htmlFor="docpopup-keyword"
              className="mb-1 block font-mono text-micro font-medium tracking-[0.14em] text-fg-faint uppercase"
            >
              Keyword
            </label>
            <select
              id="docpopup-keyword"
              value={selectedKeyword}
              onChange={(e) => select(e.target.value)}
              className="w-full cursor-pointer rounded-sm border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-sm text-fg focus:border-brand focus:outline-none"
            >
              {KEYWORD_ENTRIES.map((e) => (
                <option key={e.keyword} value={e.keyword}>
                  {e.keyword}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <aside
            className="scroll-thin w-40 shrink-0 overflow-y-auto border-r border-line bg-surface-2 p-1.5"
            role="listbox"
            aria-label="Kodkar keywords"
          >
            {KEYWORD_ENTRIES.map((e) => {
              const active = e.keyword === selectedKeyword;
              return (
                <button
                  type="button"
                  key={e.keyword}
                  role="option"
                  aria-selected={active}
                  onClick={() => select(e.keyword)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left font-mono text-xs",
                    "transition-colors duration-150 ease-[var(--ease-out)]",
                    active
                      ? "bg-brand-soft font-medium text-brand"
                      : "text-fg-muted hover:bg-surface-3 hover:text-fg",
                  )}
                >
                  <KeywordIcon
                    name={e.icon}
                    className={cn("h-3.5 w-3.5 shrink-0", active ? "text-brand" : "text-fg-faint")}
                  />
                  <span className="truncate">{e.keyword}</span>
                </button>
              );
            })}
          </aside>
        )}
        <div className="scroll-thin min-w-0 flex-1 overflow-y-auto p-4">
          <KeywordDocBody tutorial={tutorial} compact />
        </div>
      </div>
    </div>
  );
}
