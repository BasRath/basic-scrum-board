import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";
import { defineBddConfig } from "playwright-bdd";

const testDir = defineBddConfig({
  features: "tests/e2e/features/**/*.feature",
  steps: "tests/e2e/steps/**/*.ts",
});
const databaseUrl = `file:${resolve(process.cwd(), ".test-data/e2e.db")}`;
const baseURL = "http://localhost:3311";

export default defineConfig({
  testDir,
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3311",
    url: baseURL,
    env: {
      TURSO_DATABASE_URL: databaseUrl,
      TURSO_AUTH_TOKEN: "",
      NEXT_DIST_DIR: ".next-e2e",
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
