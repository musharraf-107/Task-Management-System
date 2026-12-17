import type { Role, Task, User } from './types';

export const canCreateTask = (role: Role) => role === 'director' || role === 'manager' || role === 'teamLeader';

export function canSee(user: User, task: Task) {
  if (user.role === 'director') return true;
  if (task.assigneeId === user.id || task.createdById === user.id) return true;
  if (task.history?.some((h) => h.fromId === user.id)) return true;
  if (user.role === 'executive') return false;
  return user.departments.includes(task.department);
}

export const menu: { path: string; label: string; roles?: Role[] }[] = [
  { path: '/', label: 'Dashboard' },
  { path: '/tasks', label: 'Tasks' },
  { path: '/create', label: 'Create Task', roles: ['director', 'manager', 'teamLeader'] },
  { path: '/chat', label: 'Chat' },
  { path: '/organization', label: 'Organization', roles: ['director'] },
];