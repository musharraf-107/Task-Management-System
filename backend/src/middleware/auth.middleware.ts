import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');

  try {
    const payload = jwt.verify(token ?? '', process.env.JWT_SECRET!) as { id: string };
    res.locals.userId = payload.id;
    next();
  } catch {
    res.status(401).json({ message: 'Please login again' });
  }
}