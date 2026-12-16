import 'dotenv/config';
import pool from './config/database.js';

await pool.query(`
  ALTER TABLE messages
    ADD COLUMN file_name VARCHAR(255) NULL,
    ADD COLUMN file_type VARCHAR(100) NULL,
    ADD COLUMN file_size BIGINT NULL
`);

await pool.query(`
  CREATE TABLE IF NOT EXISTS uploads (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    department VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL,
    size BIGINT NOT NULL
  ) CHARACTER SET utf8mb4
`);

console.log('File sharing ready');
await pool.end();