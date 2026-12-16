import type { Server as HttpServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';

let io: Server | null = null;

type Role = 'director' | 'manager' | 'teamLeader' | 'executive';
type FindUser = (
  id: unknown,
) => Promise<{ id: string; role: Role; departments: string[] } | null>;

interface TaskSocketPayload {
  id: string;
  department: string;
  createdById: string;
  assigneeId: string | null;
  history?: Array<{ fromId: string; toId: string }>;
  [key: string]: unknown;
}

export function initSocket(httpServer: HttpServer, findUser: FindUser) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error('JWT_SECRET is required for Socket.io');

  const allowedOrigins = (process.env.CLIENT_URL ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());

  io = new Server(httpServer, {
    cors: { origin: allowedOrigins },
    transports: ['websocket', 'polling'],
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      return next(new Error('Unauthorized'));
    }
    try {
      const payload = jwt.verify(token, jwtSecret) as { id?: string; userId?: string };
      const userId = payload.id ?? payload.userId;
      if (!userId) return next(new Error('Unauthorized'));
      socket.data.userId = userId;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    try {
      const user = await findUser(socket.data.userId);
      if (!user) {
        socket.disconnect(true);
        return;
      }

      socket.join(`user:${user.id}`);

      if (user.role === 'director') {
        socket.join('role:director');
      }

      for (const d of user.departments) {
        socket.join(`dept:${d}`); // Existing chat room
        if (user.role !== 'executive') {
          socket.join(`dept-mgmt:${d}`); // Department task updates (Manager/TL)
        }
      }
    } catch {
      socket.disconnect(true);
    }
  });
}

export function emitToDepartment(department: string, event: string, payload: unknown) {
  io?.to(`dept:${department}`).emit(event, payload);
}

export function emitTaskUpdate(task: TaskSocketPayload) {
  if (!io) return;

  const rooms = new Set<string>([
    'role:director',
    `dept-mgmt:${task.department}`,
    `user:${task.createdById}`,
  ]);

  if (task.assigneeId) rooms.add(`user:${task.assigneeId}`);
  task.history?.forEach((h) => {
    rooms.add(`user:${h.fromId}`);
    rooms.add(`user:${h.toId}`);
  });

  io.to([...rooms]).emit('task:updated', { task });
}