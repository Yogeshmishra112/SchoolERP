import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Tables use the shared grid (components/ui/table, DataTable, DataGrid) so every screen looks the same.
  // A raw <table> is allowed only in the primitives and in A4 print layouts.
  {
    files: ["src/**/*.tsx"],
    ignores: [
      "src/components/ui/**",
      "src/components/certificates/certificate-view.tsx",
      "src/components/exams/admit-card-page.tsx",
      "src/components/exams/report-card-print.tsx",
      "src/components/fees/due-slip-page.tsx",
      "src/components/fees/receipt-view.tsx",
      "src/components/hr/payslip-view.tsx",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name='table']",
          message:
            "Use <Table> from @/components/ui/table (or DataTable / DataGrid) instead of a raw <table>. Raw tables are only for A4 print views, listed in eslint.config.mjs.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
