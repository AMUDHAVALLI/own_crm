import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { join, resolve } from "node:path";

/**
 * Daily PostgreSQL backup.
 *
 * Usage: npm run backup
 * Requires pg_dump on PATH (ships with PostgreSQL).
 *
 * Environment:
 *   DATABASE_URL   connection string (already in .env)
 *   BACKUP_DIR     destination directory (default: ./backups)
 *   BACKUP_KEEP    number of daily files to retain (default: 14)
 *
 * Restore:
 *   pg_restore --clean --no-owner --dbname "$DATABASE_URL" backups/crm-<stamp>.dump
 */

// Node does not load .env automatically, so parse it when DATABASE_URL is missing.
function loadDotEnv() {
  if (process.env.DATABASE_URL) return;
  const envPath = resolve(".env");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadDotEnv();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set. Add it to .env or the environment.");
  process.exit(1);
}

const backupDir = resolve(process.env.BACKUP_DIR || "backups");
if (!existsSync(backupDir)) mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const file = join(backupDir, `crm-${stamp}.dump`);

console.log(`Backing up to ${file}`);

const child = spawn(
  process.platform === "win32" ? "pg_dump.exe" : "pg_dump",
  ["--format=custom", "--no-owner", "--no-privileges", "--file", file, databaseUrl],
  { stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" }
);

child.on("error", (error) => {
  console.error("Could not start pg_dump. Is PostgreSQL on PATH?", error.message);
  process.exit(1);
});

child.on("exit", (code) => {
  if (code !== 0) {
    console.error(`pg_dump exited with code ${code}`);
    process.exit(code ?? 1);
  }

  const keep = Number(process.env.BACKUP_KEEP || 14);
  const files = readdirSync(backupDir)
    .filter((name) => name.startsWith("crm-") && name.endsWith(".dump"))
    .map((name) => ({ name, time: statSync(join(backupDir, name)).mtimeMs }))
    .sort((a, b) => b.time - a.time);

  for (const stale of files.slice(keep)) {
    unlinkSync(join(backupDir, stale.name));
    console.log(`Removed old backup ${stale.name}`);
  }

  console.log(`Backup complete. Keeping the last ${keep} files.`);
});
