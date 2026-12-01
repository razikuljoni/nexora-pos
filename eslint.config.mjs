import { defineConfig } from "eslint/config";
import next from "eslint-config-next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig([{
    // Build output and deploy artifacts are not source — never lint them
    ignores: [
        ".next/**",
        "out/**",
        "dist/**",
        ".vercel/**",
        ".wrangler/**",
        "node_modules/**",
        "public/sw.js",
    ],
    extends: [...next],
}]);
