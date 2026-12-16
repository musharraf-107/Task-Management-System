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

const allDepartments = ['Marketing', 'Creative', 'Warehouse', 'Logistics', 'Technical', 'Support'];

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

function parseDepartments(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function isDirector(id: unknown) {
  if (!id) return false;
  const [rows] = await pool.query<RowDataPacket[]>('SELECT role FROM users WHERE id = ?', [
    String(id),
  ]);
  return rows[0]?.role === 'director';
}

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const director = await isDirector(res.locals.userId);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, name, role, departments, email FROM users ORDER BY name',
    );

    res.json({
      users: rows.map((u) => ({
        id: String(u.id),
        name: u.name,
        role: u.role,
        departments: parseDepartments(u.departments),
        email: director ? u.email : undefined,
      })),
    });
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    if (!(await isDirector(res.locals.userId))) {
      res.status(403).json({ message: 'Only Director can add users' });
      return;
    }

    const { id, name, email, role, departments } = req.body ?? {};
    const valid =
      typeof id === 'string' &&
      id.trim() !== '' &&
      id.trim().length <= 36 &&
      typeof name === 'string' &&
      name.trim() !== '' &&
      name.length <= 100 &&
      typeof email === 'string' &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
      ['manager', 'teamLeader', 'executive'].includes(role) &&
      Array.isArray(departments) &&
      departments.length > 0 &&
      departments.every((d) => allDepartments.includes(d)) &&
      (role === 'manager' || departments.length === 1);

    if (!valid) {
      res.status(400).json({ message: 'Employee ID, name, email, role and department check karo' });
      return;
    }

    try {
      await pool.query(
        `INSERT INTO users (id, name, email, password_hash, role, departments)
         VALUES (?, ?, ?, '', ?, ?)`,
        [id.trim(), name.trim(), email.trim().toLowerCase(), role, JSON.stringify(departments)],
      );
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        res.status(409).json({ message: 'Ye Employee ID ya Email pehle se add hai' });
        return;
      }
      throw error;
    }

    res.status(201).json({ ok: true });
  }),
);

export default router;