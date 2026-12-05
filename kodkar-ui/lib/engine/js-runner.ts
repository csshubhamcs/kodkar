export interface RunResult {
  output: string[];
  error: string | null;
}

export interface RunHandle {
  result: Promise<RunResult>;
  respondToPrompt: (value: string) => void;
}

export function runJS(
  jsCode: string,
  onOutput: (line: string) => void,
  onPrompt: (message: string) => void,
): RunHandle {
  let respondToPrompt: (value: string) => void = () => {};

  const result = new Promise<RunResult>((resolve) => {
    const output: string[] = [];
    let error: string | null = null;

    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.display = "none";

    const html = `<!DOCTYPE html><html><body><script>
const console={log:(...a)=>{const l=a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' ');parent.postMessage({type:'console',line:l},'*')},error:(...a)=>{parent.postMessage({type:'error',line:a.map(String).join(' ')},'*')}};
const __pucho__=(m)=>new Promise(r=>{parent.postMessage({type:'prompt',message:String(m)},'*');window.addEventListener('message',function h(e){if(e.data&&e.data.type==='prompt-response'){window.removeEventListener('message',h);r(e.data.value)}})});
const __num__=(v)=>{if(typeof v==='number')return v;const n=Number(String(v).trim());return Number.isFinite(n)?n:0};
(async()=>{try{${jsCode};parent.postMessage({type:'done'},'*')}catch(e){parent.postMessage({type:'error',line:e.message},'*')}})();
<\/script></body></html>`;

    const timeout = setTimeout(() => { cleanup(); resolve({ output, error: "Execution timeout (30s)" }); }, 30000);

    function cleanup() { clearTimeout(timeout); window.removeEventListener("message", handler); iframe.remove(); }

    function handler(event: MessageEvent) {
      if (event.source !== iframe.contentWindow) return;
      switch (event.data.type) {
        case "console":
          output.push(event.data.line);
          onOutput(event.data.line);
          break;
        case "prompt":
          onPrompt(event.data.message);
          break;
        case "error":
          error = event.data.line;
          cleanup();
          resolve({ output, error });
          break;
        case "done":
          cleanup();
          resolve({ output, error: null });
          break;
      }
    }

    respondToPrompt = (value: string) => {
      iframe.contentWindow?.postMessage({ type: "prompt-response", value }, "*");
    };

    window.addEventListener("message", handler);
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });

  return { result, respondToPrompt };
}
