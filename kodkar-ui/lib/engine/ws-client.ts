import { wsUrl } from "./ws-url";

type MessageHandler = (message: any) => void;

/**
 * WebSocket client for the Kodkar compile/LSP backend.
 * Connection retries with exponential backoff (up to 5 attempts).
 */
export class KodkarWSClient {
  private ws: WebSocket | null = null;
  private handlers: Map<string, MessageHandler[]> = new Map();
  private pendingRequests: Map<string, (result: any) => void> = new Map();
  private requestId = 0;
  private reconnectAttempts = 0;
  private connecting: Promise<void> | null = null;

  connect(): Promise<void> {
    if (this.connecting) return this.connecting;
    if (this.isConnected) return Promise.resolve();

    this.connecting = new Promise((resolve, reject) => {
      this.ws = new WebSocket(wsUrl("/ws"));
      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.connecting = null;
        resolve();
      };
      this.ws.onmessage = (event) => {
        this.handleMessage(JSON.parse(event.data));
      };
      this.ws.onerror = () => {
        this.connecting = null;
        reject(new Error("WebSocket connection failed"));
      };
      this.ws.onclose = () => {
        this.connecting = null;
        this.attemptReconnect();
      };
    });
    return this.connecting;
  }

  /** Wait until the socket is open, retrying connect once if currently closed. Throws on timeout. */
  whenConnected(timeoutMs = 3000): Promise<void> {
    if (this.isConnected) return Promise.resolve();
    const connectPromise = this.connecting ?? this.connect();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Backend WebSocket not reachable after ${timeoutMs}ms`)),
        timeoutMs,
      );
      connectPromise
        .then(() => {
          clearTimeout(timer);
          resolve();
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  private handleMessage(msg: any) {
    if (msg.id && this.pendingRequests.has(msg.id)) {
      this.pendingRequests.get(msg.id)!(msg.result ?? msg);
      this.pendingRequests.delete(msg.id);
    }
    const handlers = this.handlers.get(msg.type);
    if (handlers) handlers.forEach((h) => h(msg));
  }

  on(type: string, handler: MessageHandler) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type)!.push(handler);
  }

  private off(type: string, handler: MessageHandler) {
    const arr = this.handlers.get(type);
    if (!arr) return;
    const i = arr.indexOf(handler);
    if (i >= 0) arr.splice(i, 1);
  }

  private send(message: any): string {
    const id = String(++this.requestId);
    message.id = id;
    this.ws?.send(JSON.stringify(message));
    return id;
  }

  hover(word: string): Promise<any> {
    return new Promise((resolve) => {
      const id = this.send({ type: "lsp", method: "textDocument/hover", word });
      this.pendingRequests.set(id, resolve);
    });
  }

  complete(prefix: string): Promise<any> {
    return new Promise((resolve) => {
      const id = this.send({ type: "lsp", method: "textDocument/completion", prefix });
      this.pendingRequests.set(id, resolve);
    });
  }

  didChange(text: string): void {
    this.send({ type: "lsp", method: "textDocument/didChange", text });
  }

  /**
   * Streaming compile+run with interactive input.
   * Output arrives in chunks via {@link onOutput}. When the Java program blocks on
   * {@code pucho(...)}, {@link onPrompt} fires — caller must eventually invoke the returned
   * {@code sendInput} to unblock the process.
   */
  compileJava(
    source: string,
    onOutput: (chunk: string) => void,
    onPrompt: () => void,
  ): {
    result: Promise<{ java_source: string; output: string; success: boolean; error?: string }>;
    sendInput: (value: string) => void;
  } {
    const id = String(++this.requestId);
    const result = new Promise<{
      java_source: string;
      output: string;
      success: boolean;
      error?: string;
    }>((resolve, reject) => {
      const outputHandler = (msg: any) => {
        if (msg.id === id) onOutput(msg.chunk ?? "");
      };
      const promptHandler = (msg: any) => {
        if (msg.id === id) onPrompt();
      };
      const compiledHandler = (msg: any) => {
        if (msg.id !== id) return;
        this.off("output", outputHandler);
        this.off("prompt", promptHandler);
        this.off("compiled", compiledHandler);
        if (msg.success === false) reject(new Error(msg.error));
        else resolve(msg);
      };
      this.on("output", outputHandler);
      this.on("prompt", promptHandler);
      this.on("compiled", compiledHandler);
      this.ws?.send(JSON.stringify({ type: "compile", target: "java", source, id }));
    });

    const sendInput = (value: string) => {
      this.ws?.send(JSON.stringify({ type: "input", id, value }));
    };

    return { result, sendInput };
  }

  /**
   * Generates JavaScript source for the given Kodkar program on the server and returns it.
   * No execution happens server-side — the caller is expected to run the returned source in a
   * sandboxed iframe ({@link runJS}).
   */
  generateJs(source: string): Promise<{ js_source: string; success: boolean; error?: string }> {
    const id = String(++this.requestId);
    return new Promise((resolve, reject) => {
      const compiledHandler = (msg: any) => {
        if (msg.id !== id) return;
        this.off("compiled", compiledHandler);
        if (msg.success === false) reject(new Error(msg.error));
        else resolve(msg);
      };
      this.on("compiled", compiledHandler);
      this.ws?.send(JSON.stringify({ type: "compile", target: "js", source, id }));
    });
  }

  private attemptReconnect() {
    if (this.reconnectAttempts >= 5) return;
    this.reconnectAttempts++;
    setTimeout(
      () => this.connect().catch(() => {}),
      Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000),
    );
  }

  disconnect() {
    this.ws?.close();
    this.ws = null;
  }

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
