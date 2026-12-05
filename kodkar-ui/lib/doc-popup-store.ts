import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { KEYWORD_ENTRIES } from "./tutorials";

const DEFAULT_KEYWORD = "boldo";
const KNOWN_KEYWORDS = new Set(KEYWORD_ENTRIES.map((e) => e.keyword));

export interface DocPopupState {
  isOpen: boolean;
  selectedKeyword: string;
  position: { x: number; y: number } | null;
  open: (keyword: string) => void;
  close: () => void;
  select: (keyword: string) => void;
  setPosition: (x: number, y: number) => void;
}

function normalizeKeyword(keyword: string): string {
  if (KNOWN_KEYWORDS.has(keyword)) return keyword;
  console.warn(`[doc-popup] unknown keyword "${keyword}", falling back to "${DEFAULT_KEYWORD}"`);
  return DEFAULT_KEYWORD;
}

export const useDocPopupStore = create<DocPopupState>()(
  persist(
    (set) => ({
      isOpen: false,
      selectedKeyword: DEFAULT_KEYWORD,
      position: null,
      open: (keyword) => set({ isOpen: true, selectedKeyword: normalizeKeyword(keyword) }),
      close: () => set({ isOpen: false }),
      select: (keyword) => set({ selectedKeyword: normalizeKeyword(keyword) }),
      setPosition: (x, y) => set({ position: { x, y } }),
    }),
    {
      name: "kodkar:doc-popup",
      storage: createJSONStorage(() => localStorage),
      // Persist only position + selectedKeyword. Never persist isOpen — popup does not auto-reopen.
      partialize: (s) => ({ position: s.position, selectedKeyword: s.selectedKeyword }),
      // On rehydrate, clamp off-screen positions back to default.
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const p = state.position;
        if (!p) return;
        const w = typeof window !== "undefined" ? window.innerWidth : 1440;
        const h = typeof window !== "undefined" ? window.innerHeight : 900;
        if (p.x < 0 || p.y < 0 || p.x > w - 100 || p.y > h - 50) {
          state.position = null;
        }
      },
    },
  ),
);
