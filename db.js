const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const defaultDbPath = process.env.VERCEL
  ? path.join("/tmp", "laundryku.db")
  : path.join(__dirname, "laundryku.db");
const dbPath = process.env.DB_PATH || defaultDbPath;
const schemaPath = path.join(__dirname, "schema.sql");

const db = new DatabaseSync(dbPath);

// Enable foreign keys and WAL mode for better concurrency and integrity
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");

// Initialize tables from schema.sql
const schemaSql = fs.readFileSync(schemaPath, "utf8");
db.exec(schemaSql);

// Auto-migrate existing databases: add `notes` column if missing
const orderCols = db.prepare("PRAGMA table_info(orders)").all();
if (!orderCols.some((col) => col.name === "notes")) {
  db.exec("ALTER TABLE orders ADD COLUMN notes TEXT NOT NULL DEFAULT '';");
}

module.exports = db;
