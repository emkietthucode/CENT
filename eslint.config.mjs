import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // NguonC posters come from arbitrary provider hosts that next/image cannot allow-list.
    files: ["app/watch/**"],
    rules: { "@next/next/no-img-element": "off" },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "UI_sample/**",
    "scratch/**",
    ".agents/**",
    ".claude/**",
  ]),
]);
