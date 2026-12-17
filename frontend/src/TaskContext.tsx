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
import type { Task, TaskFile, TaskStatus } from './types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const API = `${BASE_URL}/api/tasks`;

interface TaskValue {
  tasks: Task[];
  refreshTasks: () => Promise<void>;
  addTask: (task: Omit<Task, 'id' | 'history'>) => void;
  delegateTask: (taskId: string, fromId: string, toId: string) => void;
  updateStatus: (
    taskId: string,
    status: TaskStatus,
    feedback?: string,
    submissionFile?: TaskFile
  ) => void;
}

const TaskContext = createContext<TaskValue | null>(null);

async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal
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

function upsertTask(
  prev: { userId?: string; tasks: Task[] },
  userId: string,
  incoming: Task
) {
  const baseTasks = prev.userId === userId ? prev.tasks : [];
  const exists = baseTasks.some((t) => t.id === incoming.id);
  const nextTasks = exists
    ? baseTasks.map((t) => (t.id === incoming.id ? incoming : t))
    : [incoming, ...baseTasks];
  return { userId, tasks: nextTasks };
}

export function TaskProvider({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<{ userId?: string; tasks: Task[] }>({
    tasks: [],
  });

  const loadTasks = useCallback(
    async (signal?: AbortSignal) => {
      if (!userId) return;
      try {
        const res = await request('', 'GET', undefined, signal);
        setData({ userId, tasks: res.tasks });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if ((err as { status?: number })?.status === 401) logout();
      }
    },
    [userId, logout]
  );

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    loadTasks(controller.signal);

    const socket = acquireSocket(localStorage.getItem('token'));

    const onTaskUpdated = ({ task }: { task?: Task }) => {
      if (!task) return;
      setData((prev) => upsertTask(prev, userId, task));
    };

    socket?.on('task:updated', onTaskUpdated);

    return () => {
      controller.abort();
      if (socket) {
        socket.off('task:updated', onTaskUpdated);
        releaseSocket();
      }
    };
  }, [userId, loadTasks]);

  const change = useCallback(
    async (path: string, method: string, body: unknown) => {
      if (!userId) return;
      try {
        const res = await request(path, method, body);

        if (res.task) {
          setData((prev) => upsertTask(prev, userId, res.task));
        } else {
          await loadTasks();
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Request failed';
        window.alert(message);
      }
    },
    [userId, loadTasks]
  );

  const addTask = useCallback<TaskValue['addTask']>(
    (task) => {
      void change('', 'POST', task);
    },
    [change]
  );

  const delegateTask = useCallback<TaskValue['delegateTask']>(
    (taskId, _fromId, toId) => {
      void change(`/${taskId}/delegate`, 'PATCH', { toId });
    },
    [change]
  );

  const updateStatus = useCallback<TaskValue['updateStatus']>(
    (taskId, status, feedback, submissionFile) => {
      void change(`/${taskId}/status`, 'PATCH', {
        status,
        feedback,
        submissionFile,
      });
    },
    [change]
  );

  const tasks = data.userId === userId ? data.tasks : [];

  const value = useMemo(
    () => ({
      tasks,
      refreshTasks: () => loadTasks(),
      addTask,
      delegateTask,
      updateStatus,
    }),
    [tasks, loadTasks, addTask, delegateTask, updateStatus]
  );

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTasks() {
  const value = useContext(TaskContext);
  if (!value) throw new Error('useTasks must be used inside TaskProvider');
  return value;
}