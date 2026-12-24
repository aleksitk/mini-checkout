import pg from "pg";

export type Db = pg.Pool;
export type Tx = pg.PoolClient;

export const createPool = (connectionString: string): Db =>
  new pg.Pool({ connectionString });

/** Runs `work` in one transaction: commits if it resolves, rolls back if it throws. */
export async function withTransaction<T>(db: Db, work: (tx: Tx) => Promise<T>): Promise<T> {
  const tx = await db.connect();
  try {
    await tx.query("BEGIN");
    const result = await work(tx);
    await tx.query("COMMIT");
    return result;
  } catch (error) {
    await tx.query("ROLLBACK");
    throw error;
  } finally {
    tx.release();
  }
}
