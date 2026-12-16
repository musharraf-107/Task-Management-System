import { io, type Socket } from 'socket.io-client';

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ?? import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

let socket: Socket | null = null;
let currentToken: string | null = null;
let refCount = 0;

export function acquireSocket(token: string | null): Socket | null {
  if (!token) return null;

  if (socket && currentToken !== token) {
    socket.disconnect();
    socket = null;
    refCount = 0;
  }

  if (!socket) {
    currentToken = token;
    socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
  }

  refCount += 1;
  return socket;
}

export function releaseSocket() {
  if (refCount > 0) refCount -= 1;
  if (refCount === 0 && socket) {
    socket.disconnect();
    socket = null;
    currentToken = null;
  }
}