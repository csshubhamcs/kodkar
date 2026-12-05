import type { languages } from "monaco-editor";
import { KODKAR_LANGUAGE_ID } from "@/lib/kodkar-lang";
import {
  getKeyword,
  orderedKeywords,
  stripTitlePrefix,
  type KeywordConfig,
} from "@/lib/kodkar-keywords";
import { sendRequest, isLspConnected, getCurrentUri, addDisposable } from "./lsp-connection";

/** Must match the server's KodkarSemanticTokens.TOKEN_TYPES order exactly. */
const SEMANTIC_LEGEND = {
  tokenTypes: ["keyword", "variable", "function", "string", "number", "comment", "operator"],
  tokenModifiers: [] as string[],
};

/** Monaco requires an explicit change-event signal to re-request inlay hints or semantic tokens. */
let inlayHintsEmitter: import("monaco-editor").Emitter<void> | null = null;
let semanticTokensEmitter: import("monaco-editor").Emitter<void> | null = null;

/** Call after every document mutation so Monaco re-requests hints and tokens. */
export function refreshLspProviders(): void {
  inlayHintsEmitter?.fire();
  semanticTokensEmitter?.fire();
}

export function registerProviders(monaco: typeof import("monaco-editor")): void {
  inlayHintsEmitter = new monaco.Emitter<void>();
  semanticTokensEmitter = new monaco.Emitter<void>();

  addDisposable(
    monaco.languages.registerHoverProvider(KODKAR_LANGUAGE_ID, {
      provideHover: async (model, position) => {
        const word = model.getWordAtPosition(position)?.word ?? null;
        const knownKeyword = word && getKeyword(word) ? word : null;

        if (!isLspConnected()) return staticKeywordHover(model, position);

        const result = await sendRequest("textDocument/hover", {
          textDocument: { uri: getCurrentUri() },
          position: { line: position.lineNumber - 1, character: position.column - 1 },
        });
        if (!result) return staticKeywordHover(model, position);

        const rawContents = Array.isArray(result.contents) ? result.contents : [result.contents];
        const contents = rawContents.map((c: any) => {
          let value = typeof c === "string" ? c : c.value;
          if (knownKeyword) {
            const arg = encodeURIComponent(JSON.stringify(knownKeyword));
            value = `${value}\n\n[More info](command:kodkar.showDocs?${arg})`;
          }
          return { value, isTrusted: true, supportHtml: false };
        });
        return { contents };
      },
    })
  );

  addDisposable(
    monaco.languages.registerCompletionItemProvider(KODKAR_LANGUAGE_ID, {
      provideCompletionItems: async (model, position) => {
        if (!isLspConnected()) return { suggestions: staticCompletions(monaco, model, position) };
        const result = await sendRequest("textDocument/completion", {
          textDocument: { uri: getCurrentUri() },
          position: { line: position.lineNumber - 1, character: position.column - 1 },
        });
        const items = result ? (Array.isArray(result) ? result : result.items ?? []) : [];
        if (items.length === 0) {
          return { suggestions: staticCompletions(monaco, model, position) };
        }
        return {
          suggestions: items.map((item: any) => ({
            label: item.label,
            kind: mapCompletionKind(item.kind, monaco),
            insertText: item.insertText ?? item.label,
            insertTextRules: item.insertTextFormat === 2
              ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
              : undefined,
            detail: item.detail,
            documentation: item.documentation,
            range: undefined,
          })),
        };
      },
    })
  );

  addDisposable(
    monaco.languages.registerDefinitionProvider(KODKAR_LANGUAGE_ID, {
      provideDefinition: async (_model, position) => {
        if (!isLspConnected()) return null;
        const result = await sendRequest("textDocument/definition", {
          textDocument: { uri: getCurrentUri() },
          position: { line: position.lineNumber - 1, character: position.column - 1 },
        });
        if (!result) return null;
        const locs = Array.isArray(result) ? result : [result];
        return locs.map((loc: any) => ({
          uri: monaco.Uri.parse(loc.uri ?? getCurrentUri()),
          range: lspRangeToMonaco(loc.range, monaco),
        }));
      },
    })
  );

  addDisposable(
    monaco.languages.registerReferenceProvider(KODKAR_LANGUAGE_ID, {
      provideReferences: async (_model, position, context) => {
        if (!isLspConnected()) return null;
        const result = await sendRequest("textDocument/references", {
          textDocument: { uri: getCurrentUri() },
          position: { line: position.lineNumber - 1, character: position.column - 1 },
          context: { includeDeclaration: context.includeDeclaration },
        });
        if (!result) return null;
        return result.map((loc: any) => ({
          uri: monaco.Uri.parse(loc.uri ?? getCurrentUri()),
          range: lspRangeToMonaco(loc.range, monaco),
        }));
      },
    })
  );

  addDisposable(
    monaco.languages.registerDocumentSemanticTokensProvider(KODKAR_LANGUAGE_ID, {
      onDidChange: semanticTokensEmitter.event,
      getLegend: () => SEMANTIC_LEGEND,
      provideDocumentSemanticTokens: async () => {
        if (!isLspConnected()) return null;
        const result = await sendRequest("textDocument/semanticTokens/full", {
          textDocument: { uri: getCurrentUri() },
        });
        if (!result || !Array.isArray(result.data)) return null;
        return { data: new Uint32Array(result.data) };
      },
      releaseDocumentSemanticTokens: () => {},
    })
  );

  addDisposable(
    monaco.languages.registerInlayHintsProvider(KODKAR_LANGUAGE_ID, {
      onDidChangeInlayHints: inlayHintsEmitter.event,
      provideInlayHints: async (_model, range) => {
        if (!isLspConnected()) return { hints: [], dispose: () => {} };
        const hints = await sendRequest("textDocument/inlayHint", {
          textDocument: { uri: getCurrentUri() },
          range: {
            start: { line: range.startLineNumber - 1, character: range.startColumn - 1 },
            end: { line: range.endLineNumber - 1, character: range.endColumn - 1 },
          },
        });
        if (!Array.isArray(hints)) return { hints: [], dispose: () => {} };
        return {
          hints: hints.map((h: any) => ({
            position: {
              lineNumber: h.position.line + 1,
              column: h.position.character + 1,
            },
            label: h.label,
            kind: monaco.languages.InlayHintKind.Type,
            paddingLeft: !!h.paddingLeft,
            paddingRight: !!h.paddingRight,
          })),
          dispose: () => {},
        };
      },
    })
  );

  addDisposable(
    monaco.languages.registerSignatureHelpProvider(KODKAR_LANGUAGE_ID, {
      signatureHelpTriggerCharacters: ["(", ","],
      signatureHelpRetriggerCharacters: [","],
      provideSignatureHelp: async (_model, position) => {
        if (!isLspConnected()) return null;
        const result = await sendRequest("textDocument/signatureHelp", {
          textDocument: { uri: getCurrentUri() },
          position: { line: position.lineNumber - 1, character: position.column - 1 },
        });
        if (!result || !Array.isArray(result.signatures) || result.signatures.length === 0) {
          return null;
        }
        return {
          value: {
            signatures: result.signatures.map((s: any) => ({
              label: s.label,
              parameters: (s.parameters ?? []).map((p: any) => ({ label: p.label })),
            })),
            activeSignature: result.activeSignature ?? 0,
            activeParameter: result.activeParameter ?? 0,
          },
          dispose: () => {},
        };
      },
    })
  );
}

function mapCompletionKind(kind: number | undefined, monaco: typeof import("monaco-editor")): languages.CompletionItemKind {
  const m = monaco.languages.CompletionItemKind;
  const map: Record<number, languages.CompletionItemKind> = {
    1: m.Text, 2: m.Method, 3: m.Function, 4: m.Constructor, 5: m.Field,
    6: m.Variable, 7: m.Class, 8: m.Interface, 9: m.Module, 10: m.Property,
    11: m.Value, 12: m.Value, 13: m.Enum, 14: m.Keyword, 15: m.Snippet,
    16: m.Color, 17: m.File, 18: m.Reference,
  };
  return map[kind ?? 1] ?? m.Text;
}

function lspRangeToMonaco(range: any, monaco: typeof import("monaco-editor")) {
  return new monaco.Range(
    range.start.line + 1, range.start.character + 1,
    range.end.line + 1, range.end.character + 1
  );
}

// Mirrors KodkarHoverService.formatHoverMarkdown — keep in sync.
function formatHover(kw: KeywordConfig, keyword: string | null): string {
  const parts: string[] = [];
  if (kw.hover.syntax) parts.push(`**Syntax:** \`${kw.hover.syntax}\``);
  if (kw.hover.title) parts.push(`**${stripTitlePrefix(kw.hover.title)}**`);
  if (kw.hover.description) parts.push(kw.hover.description);
  if (keyword) {
    const arg = encodeURIComponent(JSON.stringify(keyword));
    parts.push(`[More info](command:kodkar.showDocs?${arg})`);
  }
  return parts.length > 0 ? parts.join("\n\n") : "";
}

function staticKeywordHover(
  model: import("monaco-editor").editor.ITextModel,
  position: import("monaco-editor").Position,
): import("monaco-editor").languages.Hover | null {
  const word = model.getWordAtPosition(position)?.word;
  if (!word) return null;
  const kw = getKeyword(word);
  if (!kw) return null;
  return {
    contents: [{ value: formatHover(kw, word), isTrusted: true, supportHtml: false }],
  };
}

function staticCompletions(
  monaco: typeof import("monaco-editor"),
  model: import("monaco-editor").editor.ITextModel,
  position: import("monaco-editor").Position,
): languages.CompletionItem[] {
  const word = model.getWordUntilPosition(position);
  const range = new monaco.Range(
    position.lineNumber,
    word.startColumn,
    position.lineNumber,
    word.endColumn,
  );
  return orderedKeywords.map((kw) => {
    const insertText = kw.autocomplete.insertText;
    const detail = kw.autocomplete.detail;
    return {
      label: kw.keyword,
      kind: monaco.languages.CompletionItemKind.Keyword,
      insertText,
      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
      detail,
      documentation: { value: formatHover(kw, kw.keyword), isTrusted: true },
      range,
    };
  });
}
