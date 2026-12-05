import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    // `lib/engine` is the compiler transport: JSON-RPC envelopes from the Xtext
    // language server and frames from the run WebSocket. Those payloads are
    // untyped on the wire, and the module deliberately keeps `any` at the
    // boundary rather than inventing types the server does not guarantee.
    // Scoped to this one rule in this one directory so the rest of the codebase
    // still has to answer for its types.
    files: ["lib/engine/**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
]);

export default eslintConfig;
