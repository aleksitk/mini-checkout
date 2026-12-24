import pg from "pg";
import { databaseUrl, testDatabaseUrl } from "../src/config.js";
import { createPool } from "../src/db.js";
import { migrate } from "../src/migrate.js";

/** Creates a fresh test database. The development database is never touched. */
export default async function setup() {
  const name = new URL(testDatabaseUrl()).pathname.slice(1);
  if (!name.endsWith("_test")) {
    throw new Error("TEST_DATABASE_URL must name a database ending in _test, because it is dropped and recreated.");
  }

  const admin = new pg.Client({ connectionString: databaseUrl() });
  await admin.connect();
  const quoted = pg.escapeIdentifier(name);
  await admin.query(`DROP DATABASE IF EXISTS ${quoted} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${quoted}`);
  await admin.end();

  const db = createPool(testDatabaseUrl());
  await migrate(db);
  await db.end();
}
