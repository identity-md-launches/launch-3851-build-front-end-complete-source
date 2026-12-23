import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** Only this site's own scripts run. Reads go to the PDS, the account directory and public Ethereum nodes, all over https. */
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'",
  "connect-src 'self' https: wss: http://127.0.0.1:*", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join("; ");

export default defineConfig({
  base: "./", // works at a gateway subpath, an ENS name or a domain root
  plugins: [
    react(),
    // Build only: the dev server needs inline scripts.
    { name: "csp", apply: "build", transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" as const }] },
  ],
  build: { target: "es2023", assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  test: { include: ["test/unit/**/*.test.{ts,tsx}"], restoreMocks: true, testTimeout: 20_000 },
});
