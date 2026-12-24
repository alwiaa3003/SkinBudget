/**
 * Starts the app for end-to-end tests: prepares the test database, makes a production
 * build against it and serves it. Playwright runs this as its webServer command.
 *
 * Environment overrides happen here (not in a shell one-liner) so it works the same on
 * Windows, macOS, Linux and CI.
 */
import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import { prepareTestDatabase } from "../support/prepare-test-database";
import { getTestDatabaseUrl } from "../support/test-database";

const port = process.env.E2E_PORT ?? "3100";
const baseUrl = `http://localhost:${port}`;
const testDatabaseUrl = getTestDatabaseUrl();

await prepareTestDatabase(testDatabaseUrl);
console.log("[e2e] Test database ready");

const env = {
  ...process.env,
  DATABASE_URL: testDatabaseUrl,
  BETTER_AUTH_URL: baseUrl,
  NEXT_PUBLIC_APP_URL: baseUrl,
  NEXT_TELEMETRY_DISABLED: "1",
  // A test-only value so e2e can check the clean-up route answers per request.
  CRON_SECRET: "e2e-only-cron-secret",
};

if (process.env.E2E_SKIP_BUILD !== "1") {
  const build = spawnSync("npx", ["next", "build"], { stdio: "inherit", env, shell: true });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

const server = spawn("npx", ["next", "start", "--port", port], { stdio: "inherit", env, shell: true });
const stop = () => server.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("exit", (code) => process.exit(code ?? 0));
