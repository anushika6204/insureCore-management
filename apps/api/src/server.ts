import bcrypt from "bcryptjs";
import pino from "pino";
import { createApp } from "./app";
import { initializeDatabase, pool } from "./db";

const logger = pino();
const port = Number(process.env.PORT || 4000);

async function seed() {
  const users = [
    ["policyholder@insurecore.test", "POLICYHOLDER"],
    ["agent@insurecore.test", "AGENT"],
    ["underwriter@insurecore.test", "UNDERWRITER"],
    ["claims@insurecore.test", "CLAIMS_OFFICER"],
    ["finance@insurecore.test", "FINANCE_OFFICER"],
    ["admin@insurecore.test", "ADMINISTRATOR"],
  ] as const;
  const hash = await bcrypt.hash("Insure123!", 12);
  for (const [email, role] of users) {
    await pool.query("INSERT INTO users(email,password_hash,role) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING", [email, hash, role]);
  }
  await pool.query(`INSERT INTO products(code,name,base_premium,deductible,coverage_limit,rules_version)
    VALUES
      ('AUTO-PLUS','Auto Plus',120.00,500.00,50000.00,'premium-v1'),
      ('HOME-SAFE','Home Safe',95.00,750.00,250000.00,'premium-v1'),
      ('TRAVEL-COVER','Travel Cover',45.00,100.00,10000.00,'premium-v1')
    ON CONFLICT(code) DO NOTHING`);
}

async function start() {
  await initializeDatabase();
  await seed();
  const server = createApp().listen(port, "0.0.0.0", () => logger.info({ port }, "InsureCore API listening"));
  const shutdown = () => server.close(async () => { await pool.end(); process.exit(0); });
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((error) => { logger.error(error); process.exit(1); });
