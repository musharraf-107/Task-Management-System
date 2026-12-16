import 'dotenv/config';
import pool from './config/database.js';

await pool.query('ALTER TABLE tasks ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP');
console.log('created_at column add ho gaya');
await pool.end();