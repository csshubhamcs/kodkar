import type { IDisposable } from "monaco-editor";
import { wsUrl } from "./ws-url";

let ws: WebSocket | null = null;
let requestId = 0;
let initialized = false;
let initialText = "";
const pendingRequests: Map<number, (result: any) => void> = new Map();
const disposables: IDisposable[] = [];
let monacoInstance: typeof import("monaco-editor") | null = null;
const currentUri = "inmemory://model/1.kod";
let currentVersion = 0;

/** Connection lifecycle as the UI cares about it. */
export type LspStatus = "ready" | "connecting" | "offline";

let lspStatus: LspStatus = "offline";
const statusListeners = new Set<(status: LspStatus) => void>();

function setLspStatus(next: LspStatus): void {
  if (lspStatus === next) return;
  lspStatus = next;
  statusListeners.forEach((fn) => fn(next));
}

/**
 * Observe the language-server connection. Fires immediately with the current
 * status, then on every change. Returns an unsubscribe function.
 */
export function subscribeLspStatus(fn: (status: LspStatus) => void): () => void {
  statusListeners.add(fn);
  fn(lspStatus);
  return () => statusListeners.delete(fn);
}

export function getLspStatus(): LspStatus {
  return lspStatus;
}

export function sendRequest(method: string, params: any): Promise<any> {
  return new Promise((resolve) => {
    const id = ++requestId;
    pendingRequests.set(id, resolve);
    ws?.send(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
  });
}

export function sendNotification(method: string, params: any): void {
  ws?.send(JSON.stringify({ jsonrpc: "2.0", method, params }));
}

function handleMessage(data: string): void {
  const msg = JSON.parse(data);

  if (msg.id && pendingRequests.has(msg.id)) {
    pendingRequests.get(msg.id)!(msg.result);
    pendingRequests.delete(msg.id);
    return;
  }

  if (msg.method === "textDocument/publishDiagnostics") {
    handleDiagnostics(msg.params);
  }
}

async function initializeLsp(): Promise<void> {
  await sendRequest("initialize", {
    processId: null,
    rootUri: "file:///tmp/kodkar-workspace",
    capabilities: {
      textDocument: {
        hover: { contentFormat: ["markdown", "plaintext"] },
        completion: {
          completionItem: { snippetSupport: true, documentationFormat: ["markdown", "plaintext"] },
        },
        synchronization: { didSave: true, dynamicRegistration: false },
        publishDiagnostics: { relatedInformation: true },
      },
    },
  });

  sendNotification("initialized", {});
  initialized = true;
  setLspStatus("ready");

  sendNotification("textDocument/didOpen", {
    textDocument: {
      uri: currentUri,
      languageId: "kodkar",
      version: currentVersion,
      text: initialText,
    },
  });
}

export function notifyDocumentChange(text: string): void {
  if (!initialized) return;
  currentVersion++;
  sendNotification("textDocument/didChange", {
    textDocument: { uri: currentUri, version: currentVersion },
    contentChanges: [{ text }],
  });
}

function handleDiagnostics(params: any): void {
  if (!monacoInstance) return;
  const model = monacoInstance.editor.getModels()[0];
  if (!model) return;

  const markers = (params.diagnostics ?? []).map((d: any) => ({
    severity: mapDiagnosticSeverity(d.severity),
    startLineNumber: d.range.start.line + 1,
    startColumn: d.range.start.character + 1,
    endLineNumber: d.range.end.line + 1,
    endColumn: d.range.end.character + 1,
    message: d.message,
    source: "kodkar",
  }));

  monacoInstance.editor.setModelMarkers(model, "kodkar-lsp", markers);
}

function mapDiagnosticSeverity(severity: number | undefined) {
  if (!monacoInstance) return 8;
  switch (severity) {
    case 1: return monacoInstance.MarkerSeverity.Error;
    case 2: return monacoInstance.MarkerSeverity.Warning;
    case 3: return monacoInstance.MarkerSeverity.Info;
    case 4: return monacoInstance.MarkerSeverity.Hint;
    default: return monacoInstance.MarkerSeverity.Error;
  }
}

export function addDisposable(d: IDisposable): void {
  disposables.push(d);
}

export function isLspConnected(): boolean {
  return initialized;
}

export function getCurrentUri(): string {
  return currentUri;
}

export function connectLsp(monaco: typeof import("monaco-editor"), editorText?: string): void {
  if (ws) return;
  monacoInstance = monaco;
  initialText = editorText ?? "";

  ws = new WebSocket(wsUrl("/ws/lsp"));
  setLspStatus("connecting");

  ws.onopen = () => {
    initializeLsp();
  };

  ws.onmessage = (event) => handleMessage(event.data);

  ws.onerror = () => {
    setLspStatus("offline");
    console.warn("LSP WebSocket connection failed — editor works without LSP");
  };

  ws.onclose = () => {
    initialized = false;
    ws = null;
    setLspStatus("offline");
  };
}

export function disconnectLsp(): void {
  disposables.forEach((d) => d.dispose());
  disposables.length = 0;
  if (ws) { ws.close(); ws = null; }
  initialized = false;
  monacoInstance = null;
  setLspStatus("offline");
}
