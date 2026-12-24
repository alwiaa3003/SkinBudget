import "dotenv/config";
import { prepareTestDatabase } from "../support/prepare-test-database";
import { getTestDatabaseUrl } from "../support/test-database";

export default async function setup() {
  await prepareTestDatabase(getTestDatabaseUrl());
}
