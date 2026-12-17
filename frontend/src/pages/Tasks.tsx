import { useAuth } from '../auth/AuthContext';
import TaskCard from '../components/TaskCard';
import { canSee } from '../permissions';
import { useTasks } from '../TaskContext';
import { statuses } from '../tasks';
import '../styles/Task.css';

export default function Tasks() {
  const { user } = useAuth();
  const { tasks } = useTasks();
  if (!user) return null;

  const visible = tasks.filter((task) => canSee(user, task));
  const boardStatuses = statuses.filter((s) => s.key !== 'new');

  return (
    <>
      <h1>Tasks</h1>
      <div className="board">
        {boardStatuses.map((status) => {
          const items = visible.filter((t) => t.status === status.key);
          return (
            <section key={status.key} className="column">
              <h2>
                {status.label} ({items.length})
              </h2>
              {items.length === 0 && <p className="empty">No tasks</p>}
              {items.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}