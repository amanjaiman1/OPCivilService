import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

/*
 * ESLint's flat config, run by `npm run lint` (eslint src) and by `next build`.
 * The same rules as before: Next's Core Web Vitals and TypeScript presets.
 * Next 15's presets are still in the older format, so FlatCompat reads them;
 * from Next 16 they can be imported directly.
 */
const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts", "promo-film/**", "public/**"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default config;
