import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // a CSP não permite "data:" em fontes, então nada é embutido
  build: { assetsInlineLimit: 0 },
  server: { proxy: { "/api": "http://localhost:8000" } },
  test: { exclude: ["e2e/**", "node_modules/**"] },
});
