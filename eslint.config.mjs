import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  { ignores: ["**/.next/**", "**/dist/**", "**/next-env.d.ts", "**/node_modules/**"] },
  ...nextVitals,
  ...nextTs,
  {
    settings: { next: { rootDir: "apps/web" } },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@next/next/no-html-link-for-pages": "off",
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    // The web app is screens only: no database code.
    files: ["apps/web/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@prisma/*", ".prisma/*", "@nirman/api", "@nirman/api/*", "**/apps/api/**"] },
      ],
    },
  },
];

export default eslintConfig;
