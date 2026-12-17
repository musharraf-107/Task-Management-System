import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './auth/AuthContext';
import { acquireSocket, releaseSocket } from './socket';
import type { Message } from './types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const API = `${BASE_URL}/api/chat`;

interface ChatValue {
  messages: Message[];
  sendMessage: (department: string, senderId: string, text: string) => void;
  markConverted: (messageId: string) => void;
  deleteMessage: (messageId: string) => Promise<void>;
}

const ChatContext = createContext<ChatValue | null>(null);

async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
) {
  const res = await fetch(`${API}${path}`, {
    method,
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.message ?? 'Request failed'), {
      status: res.status,
    });
  }
  return data;
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<{ userId?: string; messages: Message[] }>({
    messages: [],
  });

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();

    request('', 'GET', undefined, controller.signal)
      .then((res) => {
        setData({ userId, messages: res.messages });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if ((err as { status?: number })?.status === 401) logout();
      });

    const socket = acquireSocket(localStorage.getItem('token'));

    const onNewMessage = (msg: Message) => {
      setData((d) =>
        d.messages.some((m) => m.id === msg.id)
          ? d
          : { userId, messages: [...d.messages, msg] },
      );
    };

    const onMessageUpdated = (msg: Message) => {
      setData((d) => ({
        userId,
        messages: d.messages.map((m) => (m.id === msg.id ? msg : m)),
      }));
    };

    const onMessageDeleted = ({ id }: { id?: string }) => {
      if (!id) return;
      setData((d) => ({
        userId,
        messages: d.messages.filter((m) => m.id !== id),
      }));
    };

    socket?.on('newMessage', onNewMessage);
    socket?.on('messageUpdated', onMessageUpdated);
    socket?.on('messageDeleted', onMessageDeleted);

    return () => {
      controller.abort();
      if (socket) {
        socket.off('newMessage', onNewMessage);
        socket.off('messageUpdated', onMessageUpdated);
        socket.off('messageDeleted', onMessageDeleted);
        releaseSocket();
      }
    };
  }, [userId, logout]);

  const change = useCallback((path: string, method: string, body?: unknown) => {
    request(path, method, body).catch((err: Error) => window.alert(err.message));
  }, []);

  const sendMessage = useCallback<ChatValue['sendMessage']>(
    (department, _senderId, text) => change('', 'POST', { department, text }),
    [change],
  );

  const markConverted = useCallback<ChatValue['markConverted']>(
    (messageId) => change(`/${messageId}/convert`, 'PATCH'),
    [change],
  );

  const deleteMessage = useCallback<ChatValue['deleteMessage']>(
    async (messageId) => {
      try {
        await request(`/${messageId}`, 'DELETE');
        setData((d) => ({
          userId,
          messages: d.messages.filter((m) => m.id !== messageId),
        }));
      } catch (err) {
        window.alert(err instanceof Error ? err.message : 'Message delete failed');
      }
    },
    [userId],
  );

  const messages = data.userId === userId ? data.messages : [];

  const value = useMemo(
    () => ({ messages, sendMessage, markConverted, deleteMessage }),
    [messages, sendMessage, markConverted, deleteMessage],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChat() {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useChat must be used inside ChatProvider');
  return value;
}