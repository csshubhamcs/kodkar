import { keywordNames } from "@/lib/kodkar-keywords";

/**
 * One tokeniser for every non-Monaco code rendering (docs, home page, popups),
 * using the same keyword list and the same `--code-*` colours Monaco is themed
 * with. Static snippets and the live editor therefore never disagree.
 */

const BUILTINS = new Set(["boldo", "pucho", "num"]);
const KEYWORDS = new Set(keywordNames.filter((k) => !BUILTINS.has(k)));

const TOKEN = /(\/\/[^\n]*)|("(?:[^"\\]|\\.)*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)|(\s+)|([^\s\w])/g;

const CLASS = {
  comment: "text-code-comment italic",
  string: "text-code-string",
  number: "text-code-number",
  builtin: "text-code-builtin",
  keyword: "text-code-keyword font-medium",
  ident: "text-code-ident",
  punct: "text-code-punct",
} as const;

export type CodeToken = { text: string; className: string };

/** Split one line of Kodkar source into class-tagged tokens. */
export function tokenizeLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let match: RegExpExecArray | null;
  TOKEN.lastIndex = 0;

  while ((match = TOKEN.exec(line)) !== null) {
    const text = match[0];
    let className: string = CLASS.punct;

    if (match[1]) className = CLASS.comment;
    else if (match[2]) className = CLASS.string;
    else if (match[3]) className = CLASS.number;
    else if (match[4]) {
      if (BUILTINS.has(text)) className = CLASS.builtin;
      else if (KEYWORDS.has(text)) className = CLASS.keyword;
      else className = CLASS.ident;
    } else if (match[5]) className = "";

    tokens.push({ text, className });
  }

  return tokens;
}

/** Render one highlighted line. Empty lines keep their height via a nbsp. */
export function HighlightedLine({ line }: { line: string }) {
  if (line.length === 0) return <span>&nbsp;</span>;
  return (
    <>
      {tokenizeLine(line).map((token, i) => (
        <span key={i} className={token.className}>
          {token.text}
        </span>
      ))}
    </>
  );
}

/* ───────────────────────────────────────────────────────────────────────────
   Target languages.

   The generated Java and JavaScript are shown in a few places — the home
   page's "one program, two runtimes" panel and the playground's generated-code
   pane. They get the same pigments as Kodkar so the two halves of a before /
   after read as one picture rather than two unrelated code blocks.

   This is deliberately a shallow tokenizer. It colours enough to be legible at
   a glance and never pretends to parse; anything it cannot classify falls
   through to the identifier colour, which is always a safe answer.
   ─────────────────────────────────────────────────────────────────────────── */

const TARGET_KEYWORDS = new Set([
  // Java
  "public", "private", "protected", "class", "static", "void", "new", "final",
  "long", "double", "int", "boolean", "String", "Object", "var",
  // JavaScript
  "let", "const", "function", "typeof", "async", "await",
  // shared control flow
  "if", "else", "for", "while", "do", "return", "break", "continue",
  "true", "false", "null", "this",
]);

const TARGET_BUILTINS = new Set([
  "System", "out", "println", "print", "console", "log", "Number",
  "parseFloat", "parseInt", "String", "main", "args",
]);

/** Split one line of generated Java or JavaScript into class-tagged tokens. */
export function tokenizeTargetLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let match: RegExpExecArray | null;
  TOKEN.lastIndex = 0;

  while ((match = TOKEN.exec(line)) !== null) {
    const text = match[0];
    let className: string = CLASS.punct;

    if (match[1]) className = CLASS.comment;
    else if (match[2]) className = CLASS.string;
    else if (match[3]) className = CLASS.number;
    else if (match[4]) {
      if (TARGET_KEYWORDS.has(text)) className = CLASS.keyword;
      else if (TARGET_BUILTINS.has(text)) className = CLASS.builtin;
      else className = CLASS.ident;
    } else if (match[5]) className = "";

    tokens.push({ text, className });
  }

  return tokens;
}

/** Render one line of generated Java or JavaScript. */
export function HighlightedTargetLine({ line }: { line: string }) {
  if (line.length === 0) return <span>&nbsp;</span>;
  return (
    <>
      {tokenizeTargetLine(line).map((token, i) => (
        <span key={i} className={token.className}>
          {token.text}
        </span>
      ))}
    </>
  );
}
