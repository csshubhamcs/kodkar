/**
 * Copy and code samples for the landing page.
 *
 * Everything here is hand-formatted to match the server's KodkarFormatter
 * output, and the Java/JavaScript panels are what the compiler actually emits
 * — `long` for whole numbers, native operators, no runtime shim. If the
 * backend's codegen changes, these change with it; a landing page that shows
 * output the compiler does not produce is worse than showing none.
 */

/** Hero snippet. Short enough to read in one glance, real enough to run. */
export const HERO_SOURCE = `kaam namaste(naam) {
  yadi (naam == "Duniya") {
    boldo("Namaste Duniya!")
  } anyatha {
    boldo("Hello " + naam)
  }
}

namaste("Duniya")`;

export const HERO_OUTPUT = ["Namaste Duniya!"];

/** "One program, two runtimes" — the same source, and what it becomes. */
export const TRANSPILE_SOURCE = `manlo marks = 85

yadi (marks > 90) {
  boldo("Shandar!")
} anyatha {
  boldo("Accha hai!")
}`;

export const TRANSPILE_TARGETS = [
  {
    id: "java" as const,
    label: "Java",
    filename: "Main.java",
    note: "Types inferred, native primitives — the code a person would have written.",
    code: `public class Main {
  public static void main(String[] args) {
    long marks = 85;

    if (marks > 90) {
      System.out.println("Shandar!");
    } else {
      System.out.println("Accha hai!");
    }
  }
}`,
  },
  {
    id: "javascript" as const,
    label: "JavaScript",
    filename: "main.js",
    note: "Runs in a sandboxed frame in your browser. No server round-trip.",
    code: `let marks = 85;

if (marks > 90) {
  console.log("Shandar!");
} else {
  console.log("Accha hai!");
}`,
  },
];

export type TranspileTargetId = (typeof TRANSPILE_TARGETS)[number]["id"];

/**
 * What Kodkar actually gives you.
 *
 * Four claims, each one checkable by clicking through to the playground, and
 * each one about *your* side of the screen. What Kodkar compiles down to is a
 * detail of the toolchain, not a feature of the language, so it is not named
 * here — it lives in the "under the hood" section further down the page for the
 * reader who goes looking for it.
 */
export const CAPABILITIES = [
  {
    title: "Keywords aap pehle se jaante ho",
    body: "boldo, manlo, yadi, jabtak — har ek aam Hindi kriya, apne Devanagari spelling aur seedhe matlab ke saath. Naya vocabulary yaad karne ko kuch nahi hai.",
  },
  {
    title: "Editor jo aapko samajhta hai",
    body: "Completions, hover docs aur live errors ek asli language server se aate hain — regex se guess karne wala autocomplete nahi.",
  },
  {
    title: "Kuch install nahi karna",
    body: "No JDK, no node_modules, no PATH. Ek browser tab hi poora toolchain hai — jo shared lab computer par matter karta hai.",
  },
  {
    title: "Input, properly",
    body: "pucho() sach mein rukta hai aur console mein aapke jawab ka intezaar karta hai, jaise ek terminal karta hai. Jo cheezein input leti hain, wahi zinda lagti hain.",
  },
];
