import { describe, expect, it } from "vitest";
import { assertIsolatedFromAppDatabase, getTestDatabaseUrl } from "../support/test-database";

const testUrl = process.env.TEST_DATABASE_URL!;

describe("test database guard", () => {
  it("refuses to run when both URLs are identical", () => {
    expect(() => getTestDatabaseUrl({ TEST_DATABASE_URL: testUrl, DATABASE_URL: testUrl })).toThrow(/same as DATABASE_URL/);
  });

  it("detects two different URLs that reach the same database", async () => {
    // Same server, different database name in the URL: some servers ignore the name.
    const alias = new URL(testUrl);
    alias.pathname = "/some_other_name";
    await expect(assertIsolatedFromAppDatabase(testUrl, alias.toString())).rejects.toThrow(/reach the same database/);
  });

  it("passes when the app database is unreachable", async () => {
    await expect(assertIsolatedFromAppDatabase(testUrl, "postgres://nobody:nothing@localhost:1/none")).resolves.toBeUndefined();
  });
});
