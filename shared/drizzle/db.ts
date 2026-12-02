import { drizzle } from 'drizzle-orm/bun-sqlite';
import { Database } from 'bun:sqlite';

function createDb() {
  const sqlite = new Database(process.env.DB_FILE_NAME! || './agent-job.db');

  return drizzle({ client: sqlite });
}

let db: ReturnType<typeof createDb> | undefined;
export const useDb = () => (db ??= createDb());
