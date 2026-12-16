import { useAuth } from '../auth/AuthContext';
import { users } from '../data';
import { useTasks } from '../TaskContext';
import type { Role, Task } from '../types';
import TaskActions from './TaskActions';

// Kaun kisko delegate kar sakta hai
const below: Record<Role, Role[]> = {
  director: ['manager', 'teamLeader', 'executive'],
  manager: ['teamLeader', 'executive'],
  teamLeader: ['executive'],
  executive: [],
};

const nameOf = (id: string | null) => users.find((u) => u.id === id)?.name ?? 'Unassigned';

export default function TaskCard({ task }: { task: Task }) {
  const { user } = useAuth();
  const { delegateTask } = useTasks();
  if (!user) return null;

  const isOpen = task.status !== 'submitted' && task.status !== 'completed';
  const isMine =
    task.assigneeId === user.id || (task.assigneeId === null && task.createdById === user.id);

  const options = users.filter(
    (u) =>
      u.id !== user.id &&
      below[user.role].includes(u.role) &&
      (u.role === 'manager' || user.role === 'director' || u.departments.includes(task.department)),
  );

  return (
    <article className="card">
      <h3>{task.title}</h3>
      <p>{task.department}</p>
      <p>{nameOf(task.assigneeId)}</p>
      <p>Due: {task.dueDate}</p>
      <TaskActions task={task} />

      {isOpen && isMine && options.length > 0 && (
        <select
          className="delegate"
          aria-label={`Delegate ${task.title}`}
          value=""
          onChange={(e) => delegateTask(task.id, user.id, e.target.value)}
        >
          <option value="" disabled>
            Delegate to...
          </option>
          {options.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.role})
            </option>
          ))}
        </select>
      )}

      {task.history && task.history.length > 0 && (
        <details>
          <summary>History ({task.history.length})</summary>
          {task.history.map((h) => (
            <p key={h.at}>
              {nameOf(h.fromId)} → {nameOf(h.toId)}, {new Date(h.at).toLocaleString()}
            </p>
          ))}
        </details>
      )}
    </article>
  );
}