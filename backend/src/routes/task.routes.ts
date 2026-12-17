import { randomUUID } from 'node:crypto';
import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import pool from '../config/database.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { fileUrl } from './file.routes.js';
import { emitTaskUpdate } from './socket.js';

type Role = 'director' | 'manager' | 'teamLeader' | 'executive';
type QueryExecutor = Pick<typeof pool, 'query'>;

interface User {
  id: string;
  role: Role;
  departments: string[];
}

interface HistoryEntry {
  fromId: string;
  toId: string;
  at: string;
}

interface TaskFile {
  id?: string;
  name: string;
  type: string;
  size: number;
  url?: string;
}

const allDepartments = ['Marketing', 'Creative', 'Warehouse', 'Logistics', 'Technical', 'Support'];
const below: Record<Role, Role[]> = {
  director: ['manager', 'teamLeader', 'executive'],
  manager: ['teamLeader', 'executive'],
  teamLeader: ['executive'],
  executive: [],
};

const TASK_SELECT = `
  id, title, department, status, created_by, assignee_id,
  DATE_FORMAT(due_date, '%Y-%m-%d') AS due,
  feedback, urgent, created_at, completed_at, submission_file
`;

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

function parseSubmissionFile(raw: unknown): TaskFile | null {
  if (!raw) return null;
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const f = obj as Record<string, unknown>;
  if (typeof f.name !== 'string' || !f.name.trim()) return null;

  const id = typeof f.id === 'string' ? f.id : undefined;

  return {
    id,
    name: f.name.trim().slice(0, 255),
    type: typeof f.type === 'string' ? f.type : '',
    size: typeof f.size === 'number' && Number.isFinite(f.size) ? f.size : 0,
    url: id ? fileUrl(id) : typeof f.url === 'string' ? f.url : undefined,
  };
}

function formatTask(t: RowDataPacket, history: HistoryEntry[]) {
  return {
    id: t.id,
    title: t.title,
    department: t.department,
    status: t.status,
    createdById: t.created_by,
    assigneeId: t.assignee_id,
    dueDate: t.due,
    feedback: t.feedback ?? undefined,
    urgent: Boolean(t.urgent),
    createdAt: t.created_at,
    completedAt: t.completed_at,
    submissionFile: parseSubmissionFile(t.submission_file),
    history,
  };
}

async function findUser(id: unknown): Promise<User | null> {
  if (!id) return null;
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT id, role, departments FROM users WHERE id = ?',
    [String(id)],
  );
  const row = rows[0];
  if (!row) return null;

  let departments: string[] = [];
  if (typeof row.departments === 'string') {
    try {
      departments = JSON.parse(row.departments);
    } catch {
      departments = [];
    }
  } else if (Array.isArray(row.departments)) {
    departments = row.departments;
  }

  return { id: row.id, role: row.role, departments };
}

async function findTask(id: unknown) {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${TASK_SELECT} FROM tasks WHERE id = ?`,
    [String(id)],
  );
  return rows[0];
}

async function getFormattedTask(taskId: string, db: QueryExecutor = pool) {
  const [[taskRows], [historyRows]] = await Promise.all([
    db.query<RowDataPacket[]>(`SELECT ${TASK_SELECT} FROM tasks WHERE id = ?`, [taskId]),
    db.query<RowDataPacket[]>(
      'SELECT from_id, to_id, at FROM task_history WHERE task_id = ? ORDER BY id',
      [taskId],
    ),
  ]);

  const task = taskRows[0];
  if (!task) return null;

  return formatTask(
    task,
    historyRows.map((h) => ({ fromId: h.from_id, toId: h.to_id, at: h.at })),
  );
}

function canReceive(from: User, to: User, department: string) {
  if (to.id === from.id || !below[from.role].includes(to.role)) return false;
  return from.role === 'director' || to.departments.includes(department);
}

async function addHistory(
  taskId: string,
  fromId: string,
  toId: string,
  db: QueryExecutor = pool,
) {
  await db.query('INSERT INTO task_history (task_id, from_id, to_id, at) VALUES (?, ?, ?, ?)', [
    taskId,
    fromId,
    toId,
    new Date().toISOString(),
  ]);
}

const fail = (res: Response, code: number, message: string) => {
  res.status(code).json({ message });
};

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = await findUser(res.locals.userId);
    if (!user) return fail(res, 401, 'User not found');

    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    let whereSql = '';
    const params: unknown[] = [];

    if (user.role !== 'director') {
      const conditions = [
        't.assignee_id = ?',
        't.created_by = ?',
        'EXISTS (SELECT 1 FROM task_history th WHERE th.task_id = t.id AND th.from_id = ?)',
      ];
      params.push(user.id, user.id, user.id);

      if (user.role !== 'executive' && user.departments.length > 0) {
        const placeholders = user.departments.map(() => '?').join(', ');
        conditions.push(`t.department IN (${placeholders})`);
        params.push(...user.departments);
      }
      whereSql = `WHERE ${conditions.join(' OR ')}`;
    }

    params.push(limit, offset);

    const [tasks] = await pool.query<RowDataPacket[]>(
      `SELECT ${TASK_SELECT}
       FROM tasks t
       ${whereSql}
       ORDER BY t.created_at DESC, t.id
       LIMIT ? OFFSET ?`,
      params,
    );

    if (tasks.length === 0) {
      return res.json({ tasks: [] });
    }

    const taskIds = tasks.map((t) => t.id);
    const idPlaceholders = taskIds.map(() => '?').join(', ');
    const [historyRows] = await pool.query<RowDataPacket[]>(
      `SELECT task_id, from_id, to_id, at
       FROM task_history
       WHERE task_id IN (${idPlaceholders})
       ORDER BY id`,
      taskIds,
    );

    const historyByTask = new Map<string, HistoryEntry[]>();
    for (const h of historyRows) {
      const list = historyByTask.get(h.task_id) ?? [];
      list.push({ fromId: h.from_id, toId: h.to_id, at: h.at });
      historyByTask.set(h.task_id, list);
    }

    const result = tasks.map((t) => formatTask(t, historyByTask.get(t.id) ?? []));
    res.json({ tasks: result });
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const user = await findUser(res.locals.userId);
    if (!user) return fail(res, 401, 'User not found');
    if (user.role !== 'director' && user.role !== 'manager') {
      return fail(res, 403, 'Only Director and Manager can create tasks');
    }

    const { title, department, dueDate, assigneeId, urgent } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || title.length > 255) {
      return fail(res, 400, 'Valid title is required');
    }
    if (!allDepartments.includes(department)) return fail(res, 400, 'Invalid department');
    if (user.role === 'manager' && !user.departments.includes(department)) {
      return fail(res, 403, 'This is not your department');
    }
    if (
      typeof dueDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ||
      Number.isNaN(Date.parse(dueDate))
    ) {
      return fail(res, 400, 'Valid due date is required');
    }
    if (assigneeId) {
      const assignee = await findUser(assigneeId);
      if (!assignee || !canReceive(user, assignee, department)) {
        return fail(res, 403, 'You cannot assign to this user');
      }
    }

    const id = randomUUID();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `INSERT INTO tasks (id, title, department, status, created_by, assignee_id, due_date, urgent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          title.trim(),
          department,
          assigneeId ? 'assigned' : 'new',
          user.id,
          assigneeId || null,
          dueDate,
          urgent === true,
        ],
      );
      if (assigneeId) await addHistory(id, user.id, assigneeId, conn);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const task = await getFormattedTask(id);
    if (task) emitTaskUpdate(task);
    res.status(201).json({ id, task });
  }),
);

router.patch(
  '/:id/delegate',
  asyncHandler(async (req, res) => {
    const [user, task, target] = await Promise.all([
      findUser(res.locals.userId),
      findTask(req.params.id),
      findUser(req.body?.toId),
    ]);

    if (!user) return fail(res, 401, 'User not found');
    if (!task || !target) return fail(res, 404, 'Task or user not found');

    const isMine =
      task.assignee_id === user.id || (task.assignee_id === null && task.created_by === user.id);
    const isOpen = task.status !== 'submitted' && task.status !== 'completed';
    if (!isMine || !isOpen || !canReceive(user, target, task.department)) {
      return fail(res, 403, 'You cannot delegate this task');
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [result] = await conn.query<ResultSetHeader>(
        `UPDATE tasks SET assignee_id = ?, status = 'assigned'
         WHERE id = ? AND status = ? AND assignee_id <=> ?`,
        [target.id, task.id, task.status, task.assignee_id],
      );
      if (!result.affectedRows) {
        await conn.rollback();
        return fail(res, 409, 'Task changed, please try again');
      }
      await addHistory(task.id, user.id, target.id, conn);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const updated = await getFormattedTask(task.id);
    if (updated) emitTaskUpdate(updated);
    res.json({ ok: true, task: updated });
  }),
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const task = await findTask(req.params.id);
    if (!task) return fail(res, 404, 'Task not found');

    const userId = res.locals.userId;
    const isAssignee = task.assignee_id === userId;
    const isCreator = task.created_by === userId;
    const { status } = req.body ?? {};
    const feedback =
      typeof req.body?.feedback === 'string' ? req.body.feedback.trim().slice(0, 500) : '';
    const move = `${task.status}>${status}`;

    const allowed =
      (isAssignee && (move === 'assigned>inProgress' || move === 'inProgress>submitted')) ||
      (isCreator && move === 'submitted>completed') ||
      (isCreator && move === 'submitted>inProgress' && feedback !== '');
    if (!allowed) return fail(res, 403, 'This action is not allowed');

    let submissionFile: TaskFile | null = null;
    if (move === 'inProgress>submitted') {
      submissionFile = parseSubmissionFile(req.body?.submissionFile);
      if (!submissionFile) {
        return fail(res, 400, 'Please upload your work file before submitting');
      }
    }

    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE tasks
       SET status = ?,
           feedback = ?,
           submission_file = CASE
             WHEN ? = 'inProgress>submitted' THEN ?
             WHEN ? = 'submitted>inProgress' THEN NULL
             ELSE submission_file
           END,
           completed_at = IF(? = 'completed', NOW(), NULL)
       WHERE id = ? AND status = ?`,
      [
        status,
        move === 'submitted>inProgress' ? feedback : null,
        move,
        submissionFile ? JSON.stringify(submissionFile) : null,
        move,
        status,
        task.id,
        task.status,
      ],
    );
    if (!result.affectedRows) return fail(res, 409, 'Task changed, please try again');

    const updated = await getFormattedTask(task.id);
    if (updated) emitTaskUpdate(updated);
    res.json({ ok: true, task: updated });
  }),
);

export default router;