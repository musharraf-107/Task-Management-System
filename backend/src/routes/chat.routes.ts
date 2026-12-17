import { randomUUID } from 'node:crypto';
import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { RowDataPacket } from 'mysql2';
import pool from '../config/database.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { fileUrl } from './file.routes.js';
import { emitToDepartment } from './socket.js';

export type Role = 'director' | 'manager' | 'teamLeader' | 'executive';

const allDepartments = [
  'All',
  'Marketing',
  'Creative',
  'Warehouse',
  'Logistics',
  'Technical',
  'Support',
];

const MESSAGE_SELECT =
  'id, department, sender_id, text, at, converted, file_name, file_type, file_size';

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export async function findUser(id: unknown) {
  if (!id) return null;
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, role, departments FROM users WHERE id = ?',
    [String(id)],
  );
  const row = rows[0];
  if (!row) return null;

  let assigned: string[] = [];
  if (row.role === 'director') {
    assigned = allDepartments;
  } else if (typeof row.departments === 'string') {
    try {
      assigned = JSON.parse(row.departments);
    } catch {
      assigned = [];
    }
  } else if (Array.isArray(row.departments)) {
    assigned = row.departments;
  }

  // Sabhi users ko 'All' department ka access automatically milega
  const departments = Array.from(new Set(['All', ...assigned]));

  return { id: String(row.id), role: row.role as Role, departments };
}

function toMessage(m: RowDataPacket) {
  return {
    id: m.id,
    department: m.department,
    senderId: m.sender_id,
    text: m.text,
    at: m.at,
    convertedToTask: Boolean(m.converted),
    file: m.file_name
      ? {
          name: m.file_name,
          type: m.file_type,
          size: Number(m.file_size),
          url: fileUrl(m.id),
        }
      : undefined,
  };
}

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = await findUser(res.locals.userId);
    if (!user || user.departments.length === 0) {
      res.json({ messages: [] });
      return;
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 200);
    const placeholders = user.departments.map(() => '?').join(', ');

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT ${MESSAGE_SELECT}
       FROM messages
       WHERE department IN (${placeholders})
       ORDER BY at DESC
       LIMIT ?`,
      [...user.departments, limit],
    );

    res.json({ messages: rows.reverse().map(toMessage) });
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const user = await findUser(res.locals.userId);
    const { department, text } = req.body ?? {};

    if (!user || typeof department !== 'string' || !user.departments.includes(department)) {
      res.status(403).json({ message: 'You cannot post in this department' });
      return;
    }
    if (typeof text !== 'string' || !text.trim() || text.length > 1000) {
      res.status(400).json({ message: 'Message 1 se 1000 characters ka ho' });
      return;
    }

    const id = randomUUID();
    const trimmed = text.trim();
    const at = new Date().toISOString();

    await pool.query(
      'INSERT INTO messages (id, department, sender_id, text, at) VALUES (?, ?, ?, ?, ?)',
      [id, department, user.id, trimmed, at],
    );

    const message = {
      id,
      department,
      senderId: user.id,
      text: trimmed,
      at,
      convertedToTask: false,
    };

    emitToDepartment(department, 'newMessage', message);
    res.status(201).json({ ok: true, message });
  }),
);

router.patch(
  '/:id/convert',
  asyncHandler(async (req, res) => {
    const user = await findUser(res.locals.userId);
    if (!user || (user.role !== 'director' && user.role !== 'manager')) {
      res.status(403).json({ message: 'Only Director and Manager can do this' });
      return;
    }

    const messageId = String(req.params.id);
    const placeholders = user.departments.map(() => '?').join(', ');

    await pool.query(
      `UPDATE messages SET converted = TRUE WHERE id = ? AND department IN (${placeholders})`,
      [messageId, ...user.departments],
    );

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT ${MESSAGE_SELECT} FROM messages WHERE id = ? AND department IN (${placeholders})`,
      [messageId, ...user.departments],
    );

    if (!rows[0]) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    const updated = toMessage(rows[0]);
    emitToDepartment(rows[0].department, 'messageUpdated', updated);
    res.json({ ok: true, message: updated });
  }),
);

// Message delete (sender ya director)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const user = await findUser(res.locals.userId);
    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    const messageId = String(req.params.id);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, department, sender_id FROM messages WHERE id = ?',
      [messageId],
    );
    const msg = rows[0];
    if (!msg) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    const canDelete = msg.sender_id === user.id || user.role === 'director';
    if (!canDelete) {
      res.status(403).json({ message: 'Aap sirf apna message delete kar sakte hain' });
      return;
    }

    await pool.query('DELETE FROM messages WHERE id = ?', [messageId]);

    emitToDepartment(msg.department, 'messageDeleted', { id: messageId });
    res.json({ ok: true, id: messageId });
  }),
);

export default router;