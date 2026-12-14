import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {files: ["tests/**/*.cjs"], rules: {"@typescript-eslint/no-require-imports": "off"}},
  globalIgnores([
    ".next/**",
    "out/**",
    "next-env.d.ts",
    "dist/**",
    ".sites-runtime/**",
    ".vinext/**",
    ".wrangler/**",
    // The personal insights runner emits a temporary ESM mirror alongside node_modules.
    ".personal-insights-tests-*/",
    "coverage/**",
    "handoff/library-browser/browser-build/**",
    // Next ignores build/ by default. This project keeps its Vite and Worker sources here.
    "!build/",
    "build/*",
    "!build/*.mjs",
    "!build/*.ts",
  ]),
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      // These files are vendored verbatim from shadcn@4.17.0. Keep the
      // registry source intact while applying the stricter rules to Site code.
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);

export default eslintConfig;
