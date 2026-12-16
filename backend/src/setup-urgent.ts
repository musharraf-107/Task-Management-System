import 'dotenv/config';
import pool from './config/database.js';

await pool.query('ALTER TABLE tasks ADD COLUMN urgent BOOLEAN NOT NULL DEFAULT FALSE');
console.log('urgent column add ho gaya');
await pool.end();