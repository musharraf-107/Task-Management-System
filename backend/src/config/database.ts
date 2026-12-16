import "dotenv/config";
import mysql from "mysql2/promise";

const REQUIRED_DB_ENV = ["DB_HOST", "DB_USER", "DB_NAME"] as const;
for (const key of REQUIRED_DB_ENV) {
  if (!process.env[key]) {
    console.error(`Missing required database environment variable: ${key}`);
    process.exit(1);
  }
}

const connectionLimit = Math.max(Number(process.env.DB_POOL_LIMIT) || 10, 1);

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit,
  maxIdle: Math.min(5, connectionLimit),
  idleTimeout: 60_000,
  queueLimit: Math.max(Number(process.env.DB_QUEUE_LIMIT) || 50, 0),
  connectTimeout: 10_000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
});

export default pool;