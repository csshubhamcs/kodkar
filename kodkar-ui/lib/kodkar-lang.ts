import type { languages, editor } from "monaco-editor";
import { keywordNames } from "@/lib/kodkar-keywords";

export const KODKAR_LANGUAGE_ID = "kodkar";

/**
 * Every operator the grammar accepts -- `Kodkar.xtext`'s `op=` alternatives plus the
 * structural `=` of `manlo x = ...`. `scripts/check-keyword-drift.mjs` fails the build
 * if this list and the grammar disagree, exactly as it does for keywords.
 *
 * The tokenizer below reads this list (`@operators`), so anything absent here is
 * absent from the editor too: symbols Kodkar has no meaning for (`**`, `+=`, `&`,
 * `?:`) take no operator colour and render in plain foreground. That is deliberate --
 * it is the earliest hint the user gets, ahead of the red squiggle the server sends
 * back. Colouring them like real operators would promise support that does not exist.
 */
export const kodkarOperators: ReadonlyArray<string> = Object.freeze([
  "=", "==", "!=", "<", ">", "<=", ">=", "+", "-", "*", "/", "%", "&&", "||", "!",
]);

export const kodkarLanguageDef: languages.IMonarchLanguage = {
  keywords: keywordNames,
  operators: kodkarOperators,
  tokenizer: {
    root: [
      [/\/\/.*$/, "comment"],
      [/"[^"]*"/, "string"],
      [/\d+(\.\d+)?/, "number"],
      [/[a-zA-Z_]\w*/, { cases: { "@keywords": "keyword", "@default": "identifier" } }],
      [/[{}()]/, "@brackets"],
      // Longest-match a run of symbol characters, then look it up in @operators.
      // An unknown run (`**`, `+=`, `&`) falls through to "" -- no colour, no crash.
      [/[=!<>+\-*/%&|]+/, { cases: { "@operators": "operator", "@default": "" } }],
      [/,/, "delimiter"],
      [/\s+/, "white"],
    ],
  },
};

/* ───────────────────────────────────────────────────────────────────────────
   Themes.

   These values are the literal twins of the `--color-code-*` and surface
   tokens in app/globals.css. Monaco cannot read CSS custom properties, so the
   hexes are repeated here — which makes this the one place in the codebase
   where raw colour is allowed to live. Keep the two in step: a keyword in the
   editor and the same keyword in a docs snippet must be the same pigment.

   Rules cover both token vocabularies the editor can be in:
     · Monarch  — `keyword` / `identifier` / `delimiter`, used while the
                  language server is offline ("offline — basic editing").
     · Semantic — `variable` / `function` / `operator`, pushed by the Xtext
                  server once it connects. `function` is what lets boldo,
                  pucho and num take the vermillion while flow keywords keep
                  the indigo.
   ─────────────────────────────────────────────────────────────────────────── */

export const kodkarTheme: editor.IStandaloneThemeData = {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "8fa8e8", fontStyle: "bold" }, // neel
    { token: "function", foreground: "ff8a66" }, // sindoor
    { token: "string", foreground: "6fcb93" }, // patina
    { token: "number", foreground: "f0be52" }, // haldi
    { token: "comment", foreground: "8a8074", fontStyle: "italic" },
    { token: "identifier", foreground: "f4efe8" },
    { token: "variable", foreground: "f4efe8" },
    { token: "operator", foreground: "958b7e" },
    { token: "delimiter", foreground: "958b7e" },
  ],
  colors: {
    "editor.background": "#1c1815",
    "editor.foreground": "#f4efe8",
    "editorGutter.background": "#1c1815",
    "editor.lineHighlightBackground": "#241f1b",
    "editor.lineHighlightBorder": "#00000000",
    "editorLineNumber.foreground": "#453d36",
    "editorLineNumber.activeForeground": "#958b7e",
    "editorIndentGuide.background1": "#302a25",
    "editorIndentGuide.activeBackground1": "#453d36",
    "editor.selectionBackground": "#8fa8e833",
    "editor.inactiveSelectionBackground": "#8fa8e820",
    "editor.selectionHighlightBackground": "#8fa8e820",
    "editor.wordHighlightBackground": "#2e2823",
    "editorCursor.foreground": "#ff8a66",
    "editorWhitespace.foreground": "#302a25",
    "editorWidget.background": "#241f1b",
    "editorWidget.border": "#453d36",
    "editorHoverWidget.background": "#241f1b",
    "editorHoverWidget.border": "#453d36",
    "editorSuggestWidget.background": "#241f1b",
    "editorSuggestWidget.border": "#453d36",
    "editorSuggestWidget.selectedBackground": "#2e2823",
    "editorSuggestWidget.highlightForeground": "#ff8a66",
    "editorInlayHint.background": "#00000000",
    "editorInlayHint.foreground": "#7a7167",
    "editorError.foreground": "#ff8080",
    "editorWarning.foreground": "#f0be52",
    "scrollbarSlider.background": "#453d3688",
    "scrollbarSlider.hoverBackground": "#453d36cc",
    "scrollbarSlider.activeBackground": "#7a7167cc",
    "editorBracketMatch.background": "#8fa8e826",
    "editorBracketMatch.border": "#8fa8e880",
    "editorBracketHighlight.foreground1": "#8fa8e8",
    "editorBracketHighlight.foreground2": "#f0be52",
    "editorBracketHighlight.foreground3": "#6fcb93",
    "editorBracketHighlight.foreground4": "#ff8a66",
    "editorBracketHighlight.foreground5": "#8fa8e8",
    "editorBracketHighlight.foreground6": "#f0be52",
    "editorBracketHighlight.unexpectedBracket.foreground": "#ff8080",
  },
};

export const kodkarLightTheme: editor.IStandaloneThemeData = {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "2f4478", fontStyle: "bold" }, // neel
    { token: "function", foreground: "b23f24" }, // sindoor
    { token: "string", foreground: "2e6b4a" }, // patina
    { token: "number", foreground: "8a5a06" }, // haldi
    { token: "comment", foreground: "7a7063", fontStyle: "italic" },
    { token: "identifier", foreground: "1e1915" },
    { token: "variable", foreground: "1e1915" },
    { token: "operator", foreground: "6f6558" },
    { token: "delimiter", foreground: "6f6558" },
  ],
  colors: {
    "editor.background": "#ffffff",
    "editor.foreground": "#1e1915",
    "editorGutter.background": "#ffffff",
    "editor.lineHighlightBackground": "#f4efe5",
    "editor.lineHighlightBorder": "#00000000",
    "editorLineNumber.foreground": "#cfc5b1",
    "editorLineNumber.activeForeground": "#6f6558",
    "editorIndentGuide.background1": "#ebe4d7",
    "editorIndentGuide.activeBackground1": "#cfc5b1",
    "editor.selectionBackground": "#2f447826",
    "editor.inactiveSelectionBackground": "#2f447814",
    "editor.selectionHighlightBackground": "#2f447814",
    "editor.wordHighlightBackground": "#f4efe5",
    "editorCursor.foreground": "#b23f24",
    "editorWhitespace.foreground": "#e3dbcc",
    "editorWidget.background": "#ffffff",
    "editorWidget.border": "#cfc5b1",
    "editorHoverWidget.background": "#ffffff",
    "editorHoverWidget.border": "#cfc5b1",
    "editorSuggestWidget.background": "#ffffff",
    "editorSuggestWidget.border": "#cfc5b1",
    "editorSuggestWidget.selectedBackground": "#f4efe5",
    "editorSuggestWidget.highlightForeground": "#b23f24",
    "editorInlayHint.background": "#00000000",
    "editorInlayHint.foreground": "#8a8073",
    "editorError.foreground": "#b02020",
    "editorWarning.foreground": "#8a5a06",
    "scrollbarSlider.background": "#cfc5b188",
    "scrollbarSlider.hoverBackground": "#cfc5b1cc",
    "scrollbarSlider.activeBackground": "#8a8073cc",
    "editorBracketMatch.background": "#2f447818",
    "editorBracketMatch.border": "#2f447860",
    "editorBracketHighlight.foreground1": "#2f4478",
    "editorBracketHighlight.foreground2": "#8a5a06",
    "editorBracketHighlight.foreground3": "#2e6b4a",
    "editorBracketHighlight.foreground4": "#b23f24",
    "editorBracketHighlight.foreground5": "#2f4478",
    "editorBracketHighlight.foreground6": "#8a5a06",
    "editorBracketHighlight.unexpectedBracket.foreground": "#b02020",
  },
};

export function registerKodkarLanguage(monaco: typeof import("monaco-editor")) {
  monaco.languages.register({ id: KODKAR_LANGUAGE_ID, extensions: [".kod"] });
  monaco.languages.setMonarchTokensProvider(KODKAR_LANGUAGE_ID, kodkarLanguageDef);

  monaco.languages.setLanguageConfiguration(KODKAR_LANGUAGE_ID, {
    comments: {
      lineComment: "//",
    },
    brackets: [
      ["{", "}"],
      ["(", ")"],
    ],
    autoClosingPairs: [
      { open: "{", close: "}", notIn: ["string", "comment"] },
      { open: "(", close: ")" },
      { open: '"', close: '"', notIn: ["string", "comment"] },
    ],
    surroundingPairs: [
      { open: "{", close: "}" },
      { open: "(", close: ")" },
      { open: '"', close: '"' },
    ],
    // Only indent on Enter after `{` — do NOT auto-insert closing `}`
    onEnterRules: [
      {
        beforeText: /^.*\{\s*$/,
        action: {
          indentAction: monaco.languages.IndentAction.Indent,
        },
      },
    ],
  });

  monaco.editor.defineTheme("kodkar-dark", kodkarTheme);
  monaco.editor.defineTheme("kodkar-light", kodkarLightTheme);
}
