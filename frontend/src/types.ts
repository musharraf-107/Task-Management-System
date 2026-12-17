export type Role = 'director' | 'manager' | 'teamLeader' | 'executive';

export interface User {
  id: string;
  name: string;
  role: Role;
  departments: string[];
  avatar?: string | null;
}

export type TaskStatus = 'new' | 'assigned' | 'inProgress' | 'submitted' | 'completed';

export interface Delegation {
  fromId: string;
  toId: string;
  at: string;
}

export interface TaskFile {
  id?: string;
  name: string;
  type: string;
  size: number;
  url?: string;
}

export interface Task {
  id: string;
  title: string;
  department: string;
  status: TaskStatus;
  createdById: string;
  assigneeId: string | null;
  dueDate: string;
  history?: Delegation[];
  feedback?: string;
  urgent?: boolean;
  createdAt?: string;
  completedAt?: string | null;
  submissionFile?: TaskFile | null;
}

export interface Message {
  id: string;
  department: string;
  senderId: string;
  text: string;
  at: string;
  convertedToTask?: boolean;
  file?: { name: string; type: string; size: number; url: string };
}