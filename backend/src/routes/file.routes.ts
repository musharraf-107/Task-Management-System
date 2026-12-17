import { randomUUID } from 'node:crypto';
import { mkdir, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import express, {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import jwt from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2';
import pool from '../config/database.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const UPLOAD_DIR = path.resolve('uploads');
const MAX_SIZE_MB = Math.max(Number(process.env.MAX_FILE_SIZE_MB) || 100, 1);
const MAX_SIZE = MAX_SIZE_MB * 1024 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PREVIEW = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

let uploadDirReady: Promise<string | undefined> | null = null;
function ensureUploadDir() {
  if (!uploadDirReady) {
    uploadDirReady = mkdir(UPLOAD_DIR, { recursive: true });
  }
  return uploadDirReady;
}

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

// Separate key, so a file link cannot be used as a login token
function fileKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required');
  return `${secret}:file`;
}

export function fileUrl(id: string) {
  // Expiry is rounded to a day, so the link stays stable for browser caching
  const day = 24 * 60 * 60;
  const exp = (Math.floor(Date.now() / 1000 / day) + 2) * day;
  const key = jwt.sign({ file: id, exp }, fileKey(), { noTimestamp: true });
  return `/api/files/${id}?key=${key}`;
}

function sanitizeFileName(raw: string) {
  const base = path.basename(raw).replace(/[\r\n\0]/g, '').trim();
  return (base || 'file').slice(-255);
}

// Verify actual file header bytes before allowing inline preview
function detectPreviewMime(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return 'image/gif';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return 'video/webm';
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 10).toString('ascii');
    return brand === 'qt' ? 'video/quicktime' : 'video/mp4';
  }
  return null;
}

async function canUse(userId: unknown, department: unknown) {
  if (!userId || typeof department !== 'string') return false;
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT role, departments FROM users WHERE id = ?',
    [String(userId)],
  );
  const row = rows[0];
  if (!row) return false;
  if (row.role === 'director') return true;

  let list: string[] = [];
  if (typeof row.departments === 'string') {
    try {
      list = JSON.parse(row.departments);
    } catch {
      list = [];
    }
  } else if (Array.isArray(row.departments)) {
    list = row.departments;
  }
  return list.includes(department);
}

const router = Router();

// View or download. Supports video seeking + private browser caching.
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!UUID_RE.test(id)) {
      res.status(400).json({ message: 'Invalid file id' });
      return;
    }

    try {
      const payload = jwt.verify(String(req.query.key ?? ''), fileKey()) as { file: string };
      if (payload.file !== id) throw new Error('wrong file');
    } catch {
      res.status(401).json({ message: 'Link expired' });
      return;
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT file_name, file_type FROM messages WHERE id = ? AND file_name IS NOT NULL',
      [id],
    );
    const file = rows[0];
    if (!file) {
      res.status(404).json({ message: 'File not found' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400, immutable');

    const location = path.join(UPLOAD_DIR, id);
    const onSendError = (err?: Error) => {
      if (err && !res.headersSent) {
        res.status(404).json({ message: 'File not found on disk' });
      }
    };

    if (PREVIEW.has(file.file_type) && !req.query.download) {
      res.type(file.file_type);
      res.sendFile(location, { cacheControl: false }, onSendError);
    } else {
      res.download(location, sanitizeFileName(String(file.file_name)), onSendError);
    }
  }),
);

// Step 1: start an upload
router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { department, name, type, size } = req.body ?? {};

    if (!(await canUse(res.locals.userId, department))) {
      res.status(403).json({ message: 'You cannot post in this department' });
      return;
    }
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !Number.isInteger(size) ||
      size <= 0 ||
      size > MAX_SIZE
    ) {
      res.status(400).json({ message: `File must be between 1 byte and ${MAX_SIZE_MB} MB` });
      return;
    }

    const id = randomUUID();
    const safeName = sanitizeFileName(name);
    const location = path.join(UPLOAD_DIR, id);

    await ensureUploadDir();
    const handle = await open(location, 'w');
    await handle.close();

    try {
      await pool.query(
        'INSERT INTO uploads (id, user_id, department, name, type, size) VALUES (?, ?, ?, ?, ?, ?)',
        [
          id,
          res.locals.userId,
          department,
          safeName,
          String(type || 'application/octet-stream').slice(0, 100),
          size,
        ],
      );
    } catch (err) {
      await unlink(location).catch(() => {});
      throw err;
    }

    res.status(201).json({ id });
  }),
);

// Step 2: receive the file piece by piece
router.put(
  '/:id',
  requireAuth,
  express.raw({ type: 'application/octet-stream', limit: '6mb' }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!UUID_RE.test(id)) {
      res.status(400).json({ message: 'Invalid upload id' });
      return;
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, user_id, department, name, type, size FROM uploads WHERE id = ? AND user_id = ?',
      [id, res.locals.userId],
    );
    const upload = rows[0];
    if (!upload) {
      res.status(404).json({ message: 'Upload not found' });
      return;
    }

    const location = path.join(UPLOAD_DIR, id);
    const offset = Number(req.query.offset);
    const chunk = req.body as Buffer;
    const size = Number(upload.size);

    let done = false;
    let verifiedType = 'application/octet-stream';

    const handle = await open(location, 'r+');
    try {
      const current = (await handle.stat()).size;
      if (
        !Buffer.isBuffer(chunk) ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset > current ||
        offset + chunk.length > size
      ) {
        res.status(400).json({ message: 'Invalid file piece' });
        return;
      }

      await handle.write(chunk, 0, chunk.length, offset);
      const updatedSize = (await handle.stat()).size;
      done = updatedSize === size;

      if (done) {
        const header = Buffer.alloc(16);
        const { bytesRead } = await handle.read(header, 0, 16, 0);
        const detected = detectPreviewMime(header.subarray(0, bytesRead));
        verifiedType = detected ?? 'application/octet-stream';
      }
    } finally {
      await handle.close();
    }

    if (done) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.query(
          `INSERT IGNORE INTO messages (id, department, sender_id, text, at, file_name, file_type, file_size)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            upload.department,
            upload.user_id,
            upload.name,
            new Date().toISOString(),
            upload.name,
            verifiedType,
            size,
          ],
        );
        await conn.query('DELETE FROM uploads WHERE id = ?', [id]);
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    res.json({ done, url: done ? fileUrl(id) : undefined });
  }),
);

export default router;