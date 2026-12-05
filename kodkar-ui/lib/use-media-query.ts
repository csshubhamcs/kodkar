"use client";

import { useSyncExternalStore } from "react";

/**
 * Subscribe to a media query.
 *
 * `useSyncExternalStore` rather than `useState` + `useEffect` so the server
 * snapshot is explicit: during SSR every query reports `false`, which means
 * layouts must be authored so the desktop arrangement is the one that renders
 * first and the narrow arrangement swaps in on the client. That is the right
 * way round — the split view degrades to tabs, not the other way.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Below Tailwind's `md` — where a side-by-side split stops being usable. */
export function useIsNarrow(): boolean {
  return useMediaQuery("(max-width: 767px)");
}
