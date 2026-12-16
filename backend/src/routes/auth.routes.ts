import { Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2';
import pool from '../config/database.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();
const google = new OAuth2Client();

function toUser(row: RowDataPacket) {
  const departments =
    typeof row.departments === 'string' ? JSON.parse(row.departments) : row.departments;
  return { id: row.id, name: row.name, role: row.role, departments };
}

router.post('/google', async (req, res) => {
  const { credential } = req.body ?? {};
  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (typeof credential !== 'string' || !clientId) {
    res.status(400).json({ message: 'Google login is not configured' });
    return;
  }

  let email: string | undefined;
  try {
    const ticket = await google.verifyIdToken({ idToken: credential, audience: clientId });
    const payload = ticket.getPayload();
    if (payload?.email_verified) email = payload.email;
    } catch (error) {
      console.error('Google verify error:', error instanceof Error ? error.message.slice(0, 200) : error);
    }

  if (!email) {
    res.status(401).json({ message: 'Google login failed' });
    return;
  }

  const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM users WHERE email = ?', [email]);
  const row = rows[0];

  if (!row) {
    res.status(403).json({ message: 'This Gmail is not added. Contact your Director.' });
    return;
  }

  const token = jwt.sign({ id: row.id }, process.env.JWT_SECRET!, { expiresIn: '8h' });
  res.json({ token, user: toUser(row) });
});

router.get('/me', requireAuth, async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM users WHERE id = ?', [
    res.locals.userId,
  ]);
  if (!rows[0]) {
    res.status(401).json({ message: 'User not found' });
    return;
  }
  res.json({ user: toUser(rows[0]) });
});

export default router;