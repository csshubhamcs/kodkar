"use client";

import { useEffect, useRef } from "react";
import CodeBlock from "@/components/CodeBlock";

/** Degrees of rotation at the very corner of the card. Small on purpose. */
const MAX_TILT = 5;
/** Where the card sits when nobody is pointing at it. */
const REST_X = 1.2;
const REST_Y = -3;
/** Per-frame approach factor. 0.14 settles in ~5 frames without overshoot. */
const SPRING = 0.14;

interface Vec {
  rx: number;
  ry: number;
  gx: number;
  gy: number;
  lift: number;
}

const REST: Vec = { rx: REST_X, ry: REST_Y, gx: 50, gy: 0, lift: 0 };

/**
 * The hero's focal point: `namaste.kod` as an object rather than a screenshot.
 *
 * The card holds a small resting tilt at all times, which is what makes it read
 * as a physical thing on a phone, in a screenshot, and for anyone who has asked
 * for reduced motion. On a machine with a real pointer it additionally leans a
 * few degrees toward the cursor, its shadow sliding the other way and a
 * specular highlight tracking underneath — the three cues that, together, are
 * the difference between "3D" and "a div with a box-shadow".
 *
 * Nothing here re-renders React. The spring writes five custom properties
 * straight onto the DOM node each frame, and CSS composes them into one
 * transform. Two guards switch the tracking off entirely: `prefers-reduced-
 * motion`, and any device without a fine hovering pointer.
 */
export default function HeroEditorCard({
  code,
  filename,
  output,
  playgroundHref,
}: {
  code: string;
  filename: string;
  output: string[];
  playgroundHref: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const target = useRef<Vec>({ ...REST });
  const current = useRef<Vec>({ ...REST });
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const tracks = () => fine.matches && !still.matches;

    const write = (v: Vec) => {
      el.style.setProperty("--tilt-rx", v.rx.toFixed(3));
      el.style.setProperty("--tilt-ry", v.ry.toFixed(3));
      el.style.setProperty("--tilt-gx", `${v.gx.toFixed(2)}%`);
      el.style.setProperty("--tilt-gy", `${v.gy.toFixed(2)}%`);
      el.style.setProperty("--tilt-lift", v.lift.toFixed(3));
    };

    const tick = () => {
      const c = current.current;
      const t = target.current;
      let moving = false;
      for (const k of ["rx", "ry", "gx", "gy", "lift"] as const) {
        const delta = t[k] - c[k];
        if (Math.abs(delta) > 0.01) {
          c[k] += delta * SPRING;
          moving = true;
        } else {
          c[k] = t[k];
        }
      }
      write(c);
      frame.current = moving ? requestAnimationFrame(tick) : null;
    };

    const start = () => {
      if (frame.current === null) frame.current = requestAnimationFrame(tick);
    };

    const onMove = (event: PointerEvent) => {
      if (!tracks()) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const px = (event.clientX - r.left) / r.width;
      const py = (event.clientY - r.top) / r.height;
      target.current = {
        rx: (0.5 - py) * 2 * MAX_TILT,
        ry: (px - 0.5) * 2 * MAX_TILT,
        gx: px * 100,
        gy: py * 100,
        lift: 1,
      };
      start();
    };

    const onLeave = () => {
      target.current = { ...REST };
      start();
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("pointercancel", onLeave);

    // Someone turning reduced motion on mid-visit should see it settle back.
    still.addEventListener("change", onLeave);
    fine.addEventListener("change", onLeave);

    write(current.current);

    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointercancel", onLeave);
      still.removeEventListener("change", onLeave);
      fine.removeEventListener("change", onLeave);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, []);

  return (
    <div ref={rootRef} className="tilt-root">
      <div aria-hidden className="tilt-shadow pointer-events-none" />
      <div className="tilt-stage">
        <div aria-hidden className="tilt-sheet pointer-events-none" />
        <div className="relative">
          <CodeBlock
            code={code}
            filename={filename}
            output={output}
            playgroundHref={playgroundHref}
            lineNumbers
            /* Only the top-edge catch and a hairline drop. The real shadow is
               the one under the whole stage, which moves. */
            className="raised-sm"
          />
          <div aria-hidden className="tilt-sheen pointer-events-none" />
        </div>
      </div>
    </div>
  );
}
