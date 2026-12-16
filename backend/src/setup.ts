import 'dotenv/config';
import pool from './config/database.js';

// npx tsx src/set-email.ts
// Add new mail id


const users = [
  ['u1', 'Farhad Hussain', 'musharraf@zarkan.co', 'director', ['All']],
  ['u2', 'Reyan', 'reyan@zarkan.co', 'manager', ['Marketing', 'Creative']],
  ['u3', 'Mohit', 'mohit@zarkan.co', 'executive', ['Marketing']],
  ['u4', 'Badal', 'badal@zarkan.co', 'executive', ['Creative']],
] as const;

// npx tsx src/set-email.ts  "Axis anyone first"

const password = process.env.SEED_PASSWORD;
if (!password) throw new Error('SEED_PASSWORD .env mein set karo');

await pool.query(`
  CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(191) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    role ENUM('director', 'manager', 'teamLeader', 'executive') NOT NULL,
    departments JSON NOT NULL
  )
`);

for (const [id, name, email, role, departments] of users) {
  await pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, departments)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), email = VALUES(email),
        role = VALUES(role), departments = VALUES(departments)`,
    [id, name, email, role, JSON.stringify(departments)],
  );
}

const [rows] = await pool.query('SELECT name, email, role FROM users ORDER BY id');
console.table(rows);
await pool.end();
