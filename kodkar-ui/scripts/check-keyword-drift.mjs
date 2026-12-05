// Asserts that the keyword set in kodkar-lang-config.json matches the keywords
// declared in the Xtext grammar, that every tutorialId resolves, and that the
// operator list the Monaco tokenizer highlights matches the operators the grammar
// actually parses.
// Exits non-zero on any mismatch (build-blocking). Warnings are non-fatal.
//
// Drift here means a contributor added a keyword in one place and forgot
// another — failing fast in CI is the whole point.

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const repoRoot = resolve(root, "..");

const configPath = resolve(repoRoot, "kodkar-dsl/src/main/resources/kodkar-lang-config.json");
// `src/com/kodkar/Kodkar.xtext` is the one and only grammar — Xtext generates
// src-gen/ from it, so anything that disagrees with it is by definition stale.
const xtextPrimaryPath = resolve(repoRoot, "kodkar-dsl/src/com/kodkar/Kodkar.xtext");
const tutorialsPath = resolve(root, "lib/tutorials.ts");
const langPath = resolve(root, "lib/kodkar-lang.ts");

// Frontend Docker builds don't include the backend sources in their context.
// Skip the cross-repo drift check there; it still runs in dev and in the
// non-Docker CI `kodkar-ui build` job, which has full repo access.
if (!existsSync(configPath) || !existsSync(xtextPrimaryPath)) {
  console.warn("[check-keyword-drift] backend sources unreachable — skipping drift check");
  process.exit(0);
}

const failures = [];
const fail = (msg) => failures.push(msg);

const config = JSON.parse(readFileSync(configPath, "utf8"));
const jsonKeywords = Object.keys(config.keywords).sort();
const jsonKeywordSet = new Set(jsonKeywords);

// 1. Every JSON entry has the required fields, unique contiguous orders.
const orders = [];
for (const [name, k] of Object.entries(config.keywords)) {
  if (typeof k.order !== "number") fail(`JSON "${name}" missing numeric \`order\``);
  if (typeof k.icon !== "string" || !k.icon) fail(`JSON "${name}" missing \`icon\``);
  if (typeof k.tutorialId !== "string" || !k.tutorialId) fail(`JSON "${name}" missing \`tutorialId\``);
  if (!k.hover || typeof k.hover.title !== "string" || typeof k.hover.description !== "string") {
    fail(`JSON "${name}" missing \`hover.title\` or \`hover.description\``);
  }
  if (!k.autocomplete || typeof k.autocomplete.insertText !== "string") {
    fail(`JSON "${name}" missing \`autocomplete.insertText\``);
  }
  if (typeof k.order === "number") orders.push(k.order);
}
const expectedOrders = Array.from({ length: jsonKeywords.length }, (_, i) => i + 1);
const sortedOrders = [...orders].sort((a, b) => a - b);
if (sortedOrders.join(",") !== expectedOrders.join(",")) {
  fail(`JSON \`order\` values must be unique and contiguous 1..${jsonKeywords.length}; got [${sortedOrders.join(", ")}]`);
}

// 2. Every Xtext keyword literal in the primary grammar appears in JSON.
//    (JSON may include keywords that aren't grammar-reserved words — allowed.)
const extractXtextKeywords = (path) => {
  const src = readFileSync(path, "utf8");
  const set = new Set();
  for (const m of src.matchAll(/'([a-z]+)'/g)) set.add(m[1]);
  return set;
};
const xtextPrimary = extractXtextKeywords(xtextPrimaryPath);
const missingFromJson = [...xtextPrimary].filter((k) => !jsonKeywordSet.has(k)).sort();
if (missingFromJson.length) {
  fail(`Primary Xtext keyword literals not in JSON: ${missingFromJson.join(", ")}`);
}

// 3. Every tutorialId in JSON resolves to an existing tutorial in tutorials.ts.
//    Anchor to the property line indent so we don't match `id:` inside string
//    literals or comments.
const tutorialsSrc = readFileSync(tutorialsPath, "utf8");
const tutorialIds = new Set();
for (const m of tutorialsSrc.matchAll(/^\s{4}id:\s*"(\w+)"/gm)) tutorialIds.add(m[1]);
const jsonTutorialIds = new Set(Object.values(config.keywords).map((k) => k.tutorialId));
const orphaned = [...jsonTutorialIds].filter((id) => !tutorialIds.has(id)).sort();
if (orphaned.length) {
  fail(`JSON tutorialId values not found in tutorials.ts: ${orphaned.join(", ")}`);
}

// 4. Every operator the grammar parses is highlighted by the Monaco tokenizer.
//    The grammar is the authority: an operator it accepts but the editor does not
//    know about renders uncoloured, which reads as "unsupported" to the user and is
//    a lie. The reverse -- an entry here the grammar rejects -- is the worse bug:
//    the editor would colour it like a real operator right up until the server
//    answers "Parse galat". Both directions fail the build.
//
//    `=` is deliberately allowed to be absent from the grammar's `op=` alternatives:
//    it is structural there (`manlo x = ...`, `chalao i = ...`), not a binary operator.
//    Two spellings appear in the grammar: `op='&&'` and `op=('+' | '-')`.
const xtextSrc = readFileSync(xtextPrimaryPath, "utf8");
const grammarOperators = new Set();
for (const m of xtextSrc.matchAll(/op=\(([^)]*)\)/g)) {
  for (const lit of m[1].matchAll(/'([^']+)'/g)) grammarOperators.add(lit[1]);
}
for (const m of xtextSrc.matchAll(/op='([^']+)'/g)) grammarOperators.add(m[1]);

const langSrc = readFileSync(langPath, "utf8");
const listMatch = langSrc.match(/kodkarOperators[^=]*=\s*Object\.freeze\(\[([\s\S]*?)\]\)/);
if (!listMatch) {
  fail("could not find `kodkarOperators` array in lib/kodkar-lang.ts");
} else {
  const uiOperators = new Set([...listMatch[1].matchAll(/"((?:[^"\\]|\\.)+)"/g)].map((m) => m[1]));

  const STRUCTURAL = new Set(["="]); // assignment / for-loop syntax, not an `op=` alternative
  const missingFromUi = [...grammarOperators].filter((o) => !uiOperators.has(o)).sort();
  if (missingFromUi.length) {
    fail(`Grammar operators not highlighted by the editor: ${missingFromUi.join(" ")}`);
  }
  const unknownToGrammar = [...uiOperators]
    .filter((o) => !grammarOperators.has(o) && !STRUCTURAL.has(o))
    .sort();
  if (unknownToGrammar.length) {
    fail(
      `Editor highlights operators the grammar does not parse: ${unknownToGrammar.join(" ")} ` +
        `(users would see them coloured, then get a parse error)`,
    );
  }
}

if (failures.length) {
  console.error("[check-keyword-drift] drift detected:");
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}

console.log(
  `[check-keyword-drift] OK — ${jsonKeywords.length} keywords consistent across JSON, ` +
  `Xtext grammar, and tutorials; ${grammarOperators.size} grammar operators all highlighted.`,
);
