// Parity harness — the test that stops the two code generators drifting apart.
//
// For every program in kodkar-dsl/corpus/ it:
//   1. asks the server for the JavaScript  (Xtext -> JsEmitter)   and runs it on node
//   2. asks the server for the Java        (Xtext -> JavaEmitter) which it compiles
//      with javac and runs in a forked JVM
//   3. diffs the two stdouts
//
// Any divergence fails the run. This is the only check that actually proves the
// two targets mean the same thing; the JUnit CorpusTest verifies that each
// target *compiles*, not that they *agree*.
//
// Zero dependencies: Node 22+ ships a global WebSocket, so there is nothing to
// install and nothing to bundle.
//
//   node tests/parity.mjs              # all programs
//   node tests/parity.mjs 07 26        # only programs whose name contains these

import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.join(HERE, "..", "kodkar-dsl", "corpus");
const WS_URL = process.env.KODKAR_WS_URL ?? "ws://localhost:7070/ws";

// Programs that call pucho() need canned answers, in the order they are asked.
const INPUTS = {
  "46-input-greet.kod": ["Dost"],
  "47-input-echo.kod": ["hello"],
  "48-input-two.kod": ["roti", "sabzi"],
  "49-input-check.kod": ["secret"],
  "50-input-concat.kod": ["Aman", "Verma"],
  "110-input-greet-formal.kod": ["Dost", "27"],
  "111-input-choice.kod": ["haan"],
  "112-input-three.kod": ["red", "green", "blue"],
  "113-input-loop-prompt.kod": ["one", "two", "three"],
  "118-input-add.kod": ["5", "3"],
  "119-input-calculator.kod": ["7", "4"],
  "121-input-number-compare.kod": ["27"],
  "122-num-celsius-to-fahrenheit.kod": ["100"],
  "123-num-bill-total.kod": ["120", "3"],
  "124-num-average.kod": ["70", "80", "90"],
  "125-num-age-category.kod": ["15"],
};

/** Run server-emitted JavaScript on node, mimicking the browser's iframe shims. */
function runJs(jsCode, inputs) {
  const wrapper = `
    const __inputs__ = ${JSON.stringify(inputs)};
    const __pucho__ = (m) => { process.stdout.write(String(m)); return __inputs__.shift() ?? ""; };
    const __num__ = (v) => { if (typeof v === 'number') return v; const n = Number(String(v).trim()); return Number.isFinite(n) ? n : 0; };
    const console = { log: (...a) => process.stdout.write(a.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ') + '\\n') };
    (async () => { try { ${jsCode} } catch (e) { process.stderr.write('ERR:' + e.message); process.exit(1); } })();
  `;
  const r = spawnSync(process.execPath, ["-e", wrapper], { encoding: "utf8", timeout: 20000 });
  if (r.status !== 0) return { output: r.stdout || "", error: (r.stderr || "timeout").trim() };
  return { output: r.stdout, error: null };
}

/** One compile request over the WebSocket. */
function wsCompile(target, source, stdin) {
  return new Promise((resolve) => {
    const ws = new WebSocket(WS_URL);
    const id = String(Math.floor(Math.random() * 1e9));
    const done = (v) => { clearTimeout(t); try { ws.close(); } catch {} resolve(v); };
    const t = setTimeout(() => done({ js: "", output: "", error: "WS timeout" }), 30000);

    ws.onopen = () => {
      const msg = { type: "compile", target, source, id };
      if (target === "java") msg.stdin = stdin;
      ws.send(JSON.stringify(msg));
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === "compiled" && m.id === id) {
        done({
          js: m.js_source || "",
          output: m.output || "",
          error: m.success ? null : m.error || "unknown",
        });
      }
    };
    ws.onerror = () => done({ js: "", output: "", error: "WS connection failed" });
  });
}

const normalize = (s) => s.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();

const main = async () => {
  const filter = process.argv.slice(2);
  let files = fs.readdirSync(CORPUS).filter((f) => f.endsWith(".kod")).sort();
  if (filter.length) files = files.filter((f) => filter.some((s) => f.includes(s)));
  if (!files.length) { console.error(`No .kod files matched in ${CORPUS}`); process.exit(1); }

  const failures = [];
  let passed = 0;

  for (const file of files) {
    const source = fs.readFileSync(path.join(CORPUS, file), "utf8");
    const inputs = INPUTS[file] ?? [];
    const stdin = inputs.length ? inputs.join("\n") + "\n" : "";

    const jsc = await wsCompile("js", source, "");
    let jsOut = "", jsErr = jsc.error;
    if (!jsErr && jsc.js) ({ output: jsOut, error: jsErr } = runJs(jsc.js, inputs.slice()));

    const java = await wsCompile("java", source, stdin);

    const a = normalize(jsOut);
    const b = normalize(java.output);
    const ok = !jsErr && !java.error && a === b;

    if (ok) { passed++; process.stdout.write("\x1b[32m.\x1b[0m"); }
    else {
      process.stdout.write("\x1b[31mF\x1b[0m");
      failures.push({ file, source, jsOut: a, javaOut: b, jsErr, javaErr: java.error });
    }
  }

  console.log(`\n`);
  for (const f of failures) {
    console.log(`\x1b[1;31m✗ ${f.file}\x1b[0m`);
    console.log("--- source ---\n" + f.source.trim());
    if (f.jsErr) console.log("--- JS error ---\n" + f.jsErr);
    if (f.javaErr) console.log("--- Java error ---\n" + f.javaErr);
    if (!f.jsErr && !f.javaErr) {
      console.log("--- JS output ---\n" + f.jsOut);
      console.log("--- Java output ---\n" + f.javaOut);
    }
    console.log("");
  }

  const total = files.length;
  if (failures.length) {
    console.log(`\x1b[1;31m✗ ${failures.length}/${total} diverged\x1b[0m`);
    process.exit(1);
  }
  console.log(`\x1b[1;32m✓ ${passed}/${total} — both targets agree\x1b[0m`);
};

main().catch((e) => { console.error(e); process.exit(1); });
