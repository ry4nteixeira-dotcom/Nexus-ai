import { defineConfig } from "@playwright/test";

// Sobe a API (provedores de teste) e o Worker com o build real, incluindo os cabeçalhos.
const origin = "http://127.0.0.1:8787";
const api = "http://127.0.0.1:8001";
const secret = "segredo-somente-para-o-teste-e2e-000000";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: origin,
    trace: "off",
    launchOptions: { executablePath: process.env.PW_EXECUTABLE || undefined },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "celular", use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
  ],
  webServer: [
    {
      command:
        "uv run alembic upgrade head && uv run uvicorn --factory app.main:create_app --port 8001",
      cwd: "../backend",
      url: `${api}/api/v1/health`,
      env: {
        ENV: "development",
        APP_ORIGIN: origin,
        PROXY_SECRET: secret,
        DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
        // no CI as migrações usam o dono, e o site, o papel restrito (RLS)
        DATABASE_URL_DIRECT:
          process.env.E2E_DATABASE_URL_DIRECT ?? process.env.E2E_DATABASE_URL ?? "",
        LOCAL_STORAGE_DIR: "../frontend/test-results/storage",
      },
    },
    {
      command: `npm run build && npx wrangler dev --port 8787 --var BACKEND_URL:${api} --var PROXY_SECRET:${secret}`,
      url: origin,
      timeout: 90_000,
    },
  ],
});
