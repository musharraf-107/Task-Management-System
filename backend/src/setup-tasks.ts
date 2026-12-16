import 'dotenv/config';
import pool from './config/database.js';

await pool.query(`
  CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(36) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    department VARCHAR(50) NOT NULL,
    status ENUM('new', 'assigned', 'inProgress', 'submitted', 'completed') NOT NULL,
    created_by VARCHAR(36) NOT NULL,
    assignee_id VARCHAR(36) NULL,
    due_date DATE NOT NULL,
    feedback VARCHAR(500) NULL
  )
`);

await pool.query(`
  CREATE TABLE IF NOT EXISTS task_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id VARCHAR(36) NOT NULL,
    from_id VARCHAR(36) NOT NULL,
    to_id VARCHAR(36) NOT NULL,
    at VARCHAR(30) NOT NULL
  )
`);

console.log('Task tables ready');
await pool.end();