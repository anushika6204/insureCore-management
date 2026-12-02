import pg from "pg";
import fs from "node:fs";
import path from "node:path";
import pino from "pino";

const logger = pino();
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://insurecore:insurecore@localhost:5432/insurecore",
});

export async function initializeDatabase() {
  const migrationPath = path.join(process.cwd(), "apps", "api", "migrations", "001_init.sql");
  const sql = fs.readFileSync(migrationPath, "utf8");
  await pool.query(sql);
  logger.info("database migration complete");
}

export { pool };
