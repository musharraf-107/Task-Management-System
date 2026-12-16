import 'dotenv/config';
import type { RowDataPacket } from 'mysql2';
import pool from './config/database.js';

const [cols] = await pool.query<RowDataPacket[]>(
  `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks'`,
);
const has = (name: string) => cols.some((c) => c.name === name);

if (!has('created_at')) {
  await pool.query('ALTER TABLE tasks ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP');
}
if (!has('completed_at')) {
  await pool.query('ALTER TABLE tasks ADD COLUMN completed_at DATETIME NULL');
  // Purane completed tasks ki date ka andaza
  await pool.query("UPDATE tasks SET completed_at = created_at WHERE status = 'completed'");
}

console.log('Chart columns ready');
await pool.end();