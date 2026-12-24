import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { databaseUrl } from "./config.js";
import { createPool, withTransaction, type Db } from "./db.js";

const migrationsDir = new URL("../migrations/", import.meta.url);

/** Applies every .sql file that has not run yet, in file name order. */
export async function migrate(db: Db): Promise<string[]> {
  await db.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const { rows } = await db.query<{ name: string }>("SELECT name FROM schema_migrations");
  const done = new Set(rows.map((row) => row.name));
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();
  const pending = files.filter((file) => !done.has(file));

  for (const file of pending) {
    const sql = await readFile(new URL(file, migrationsDir), "utf8");
    await withTransaction(db, async (tx) => {
      await tx.query(sql);
      await tx.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
    });
  }
  return pending;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = createPool(databaseUrl());
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date.");
  } finally {
    await db.end();
  }
}
