import { runJS, type RunResult } from "./js-runner";

export type Language = "javascript" | "java";

export interface ExecutionResult extends RunResult {
  generatedCode: string;
}

export interface ExecutionHandle {
  result: Promise<ExecutionResult>;
  respondToPrompt: (value: string) => void;
}

interface WSBridge {
  compileJava: (
    source: string,
    onOutput: (chunk: string) => void,
    onPrompt: () => void,
  ) => {
    result: Promise<{ java_source: string; output: string; success: boolean; error?: string }>;
    sendInput: (value: string) => void;
  };
  generateJs: (
    source: string,
  ) => Promise<{ js_source: string; success: boolean; error?: string }>;
}

export function execute(
  source: string,
  language: Language,
  onOutput: (line: string) => void,
  onPrompt: (message: string) => void,
  wsClient?: WSBridge,
): ExecutionHandle {
  if (!wsClient) throw new Error("Backend se connect nahi ho paya — page reload karein");

  if (language === "javascript") {
    let respondToPrompt: (value: string) => void = () => {};
    const result = (async (): Promise<ExecutionResult> => {
      const { js_source } = await wsClient.generateJs(source);
      const handle = runJS(js_source, onOutput, onPrompt);
      respondToPrompt = handle.respondToPrompt;
      const r = await handle.result;
      return { ...r, generatedCode: js_source };
    })();
    return { result, respondToPrompt: (v) => respondToPrompt(v) };
  }

  if (language === "java") {
    const output: string[] = [];
    let buffer = "";

    // Split streamed chunks into lines so the UI's OutputPanel sees line-by-line updates.
    const pushChunk = (chunk: string) => {
      buffer += chunk;
      let idx;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        output.push(line);
        onOutput(line);
      }
    };
    const flushTail = () => {
      if (buffer.length > 0) {
        output.push(buffer);
        onOutput(buffer);
        buffer = "";
      }
    };

    const handle = wsClient.compileJava(
      source,
      pushChunk,
      () => {
        // Prompts (`pucho(...)`) print without a trailing newline, so the buffer still
        // holds the prompt text when the server asks for input. Flush it now so the user
        // sees the question in the output panel before the input field appears.
        flushTail();
        onPrompt("");
      },
    );

    return {
      result: handle.result.then((response) => {
        flushTail();
        return {
          output,
          error: response.error ?? null,
          generatedCode: response.java_source,
        };
      }),
      respondToPrompt: handle.sendInput,
    };
  }

  const _exhaustive: never = language;
  throw new Error(`Unknown language: ${_exhaustive}`);
}
