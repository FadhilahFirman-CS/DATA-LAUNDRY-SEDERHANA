const mysql = require("mysql2/promise");
const { Pool } = require("pg");

const POSTGRES_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
const USE_POSTGRES = Boolean(POSTGRES_URL);

const DB_CONFIG = {
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "laundryku"
};

let mysqlPool = null;
let pgPool = null;
let initPromise = null;

function toPgSql(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function ensureInitialized() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (USE_POSTGRES) {
      pgPool = new Pool({
        connectionString: POSTGRES_URL,
        ssl: { rejectUnauthorized: false }
      });

      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(36) PRIMARY KEY,
          laundry_name VARCHAR(150) NOT NULL,
          email VARCHAR(190) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS orders (
          id VARCHAR(36) PRIMARY KEY,
          user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          customer_name VARCHAR(150) NOT NULL,
          phone VARCHAR(30) NOT NULL,
          received_date VARCHAR(20) NOT NULL,
          laundry_type VARCHAR(60) NOT NULL,
          weight DOUBLE PRECISION NOT NULL,
          price DOUBLE PRECISION NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          picked_up INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await pgPool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS price_per_kg DOUBLE PRECISION NOT NULL DEFAULT 0`);
      await pgPool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS archived INTEGER NOT NULL DEFAULT 0`);
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS service_prices (
          user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          laundry_type VARCHAR(60) NOT NULL,
          price_per_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
          PRIMARY KEY (user_id, laundry_type)
        )
      `);
      await pgPool.query(`CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id)`);
      await pgPool.query(`CREATE INDEX IF NOT EXISTS idx_orders_picked_up ON orders(picked_up)`);
      return pgPool;
    }

    // Local XAMPP MySQL
    const bootstrapConn = await mysql.createConnection({
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password
    });

    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_CONFIG.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await bootstrapConn.end();

    mysqlPool = mysql.createPool({
      ...DB_CONFIG,
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true
    });

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY,
        laundry_name VARCHAR(150) NOT NULL,
        email VARCHAR(190) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        customer_name VARCHAR(150) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        received_date DATE NOT NULL,
        laundry_type VARCHAR(60) NOT NULL,
        weight DECIMAL(6, 2) NOT NULL,
        price DECIMAL(12, 2) NOT NULL DEFAULT 0,
        notes TEXT NOT NULL,
        picked_up TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_orders_user_id (user_id),
        INDEX idx_orders_picked_up (picked_up),
        INDEX idx_orders_created_at (created_at),
        CONSTRAINT fk_orders_user
          FOREIGN KEY (user_id) REFERENCES users(id)
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    for (const ddl of [
      "ALTER TABLE orders ADD COLUMN price_per_kg DECIMAL(12, 2) NOT NULL DEFAULT 0",
      "ALTER TABLE orders ADD COLUMN archived TINYINT(1) NOT NULL DEFAULT 0"
    ]) {
      try {
        await mysqlPool.query(ddl);
      } catch (e) {
        if (e.code !== "ER_DUP_FIELDNAME") throw e;
      }
    }

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS service_prices (
        user_id VARCHAR(36) NOT NULL,
        laundry_type VARCHAR(60) NOT NULL,
        price_per_kg DECIMAL(12, 2) NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, laundry_type),
        CONSTRAINT fk_prices_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    return mysqlPool;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

async function query(sql, params = []) {
  await ensureInitialized();
  if (USE_POSTGRES) {
    const result = await pgPool.query(toPgSql(sql), params);
    const rows = result.rows || [];
    rows.affectedRows = result.rowCount || 0;
    return rows;
  }
  const [rows] = await mysqlPool.execute(sql, params);
  return rows;
}

module.exports = {
  ensureInitialized,
  query,
  DB_CONFIG,
  USE_POSTGRES
};
