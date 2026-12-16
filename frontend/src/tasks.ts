import type { TaskStatus } from './types';

export const statuses: { key: TaskStatus; label: string }[] = [
  { key: 'new', label: 'New' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'inProgress', label: 'In Progress' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'completed', label: 'Completed' },
];