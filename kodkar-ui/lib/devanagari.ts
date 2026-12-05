import { keywordNames } from "@/lib/kodkar-keywords";

/**
 * The Devanagari source of every Kodkar keyword, plus its literal English
 * meaning.
 *
 * This is display data only — it never touches the tokenizer, the grammar, or
 * the keyword set, all of which stay in Latin transliteration exactly as the
 * backend defines them. Its purpose is to make the joke legible: Kodkar's
 * keywords are not invented words, they are ordinary Hindi imperatives that a
 * person already says out loud. `boldo` is not a print function, it is बोल दो
 * — "say it". Showing the Devanagari next to the transliteration is the most
 * honest way to carry the language's identity, and it does the job that a
 * decorative motif would otherwise be asked to do.
 *
 * `literal` is the word-for-word sense, which is the part that teaches; the
 * programming meaning already lives in `lib/tutorials.ts`.
 */
export interface Gloss {
  /** Devanagari spelling, spaced as the phrase would actually be written. */
  deva: string;
  /** Word-for-word English, not the programming term. */
  literal: string;
}

export const GLOSS: Record<string, Gloss> = {
  boldo: { deva: "बोल दो", literal: "say it" },
  pucho: { deva: "पूछो", literal: "ask" },
  num: { deva: "नंबर", literal: "number" },
  manlo: { deva: "मान लो", literal: "suppose that" },
  sach: { deva: "सच", literal: "true" },
  jhoot: { deva: "झूठ", literal: "false" },
  khali: { deva: "खाली", literal: "empty" },
  yadi: { deva: "यदि", literal: "if" },
  nahito: { deva: "नहीं तो", literal: "if not, then" },
  anyatha: { deva: "अन्यथा", literal: "otherwise" },
  jabtak: { deva: "जब तक", literal: "for as long as" },
  chalao: { deva: "चलाओ", literal: "run it" },
  se: { deva: "से", literal: "from" },
  badha: { deva: "बढ़ा", literal: "increase by" },
  kaam: { deva: "काम", literal: "a task" },
  wapas: { deva: "वापस", literal: "back" },
};

/** Look up a gloss, tolerating keywords that have not been glossed yet. */
export function gloss(keyword: string): Gloss | undefined {
  return GLOSS[keyword];
}

/**
 * `tutorials.ts` titles some entries with several keywords at once
 * ("yadi / nahito / anyatha"). Split those back apart so each can be glossed
 * individually.
 */
export function glossesFor(keywordField: string): Array<Gloss & { keyword: string }> {
  return keywordField
    .split("/")
    .map((k) => k.trim())
    .filter((k) => GLOSS[k])
    .map((k) => ({ keyword: k, ...GLOSS[k] }));
}

/**
 * Fails loudly during development if a keyword ships without a gloss. Running
 * at module load keeps this in step with the build-time keyword-drift check
 * rather than letting a blank space appear in the UI.
 */
if (process.env.NODE_ENV !== "production") {
  const missing = keywordNames.filter((k) => !GLOSS[k]);
  if (missing.length > 0) {
    console.warn(
      `[devanagari] no Devanagari gloss for: ${missing.join(", ")} — add them to lib/devanagari.ts`,
    );
  }
}
