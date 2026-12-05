import config from "@/lib/generated/kodkar-lang-config.json";

export interface KeywordHover {
  title: string;
  description: string;
  syntax?: string;
  example?: string;
}

export interface KeywordAutocomplete {
  label: string;
  detail: string;
  insertText: string;
  kind: string;
}

export interface KeywordConfig {
  order: number;
  icon: string;
  tutorialId: string;
  hover: KeywordHover;
  autocomplete: KeywordAutocomplete;
}

export type KeywordEntry = KeywordConfig & { keyword: string };

export interface SidebarEntry {
  keyword: string;
  tutorialId: string;
  icon: string;
}

const rawKeywords = config.keywords as Record<string, KeywordConfig>;

if (!rawKeywords || Object.keys(rawKeywords).length === 0) {
  throw new Error(
    "kodkar-lang-config.json has no keywords. Run `npm run sync-config` from kodkar-ui.",
  );
}

export const orderedKeywords: ReadonlyArray<KeywordEntry> = Object.freeze(
  Object.entries(rawKeywords)
    .map(([keyword, c]) => ({ keyword, ...c }))
    .sort((a, b) => a.order - b.order),
);

export const keywordNames: ReadonlyArray<string> = Object.freeze(
  orderedKeywords.map((k) => k.keyword),
);

export function getKeyword(name: string): KeywordConfig | undefined {
  return rawKeywords[name];
}

/**
 * JSON hover.title is stored as "keyword -- Short Title" to stay readable in the
 * config file; the UI displays only the short title. Backend does the same strip
 * in KodkarHoverService.formatHoverMarkdown.
 */
export function stripTitlePrefix(title: string): string {
  const idx = title.indexOf("--");
  return idx >= 0 ? title.slice(idx + 2).trim() : title;
}
