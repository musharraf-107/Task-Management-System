import { useAuth } from '../auth/AuthContext';
import { useTasks } from '../TaskContext';
import type { Task } from '../types';

export default function TaskActions({ task }: { task: Task }) {
  const { user } = useAuth();
  const { updateStatus } = useTasks();
  if (!user) return null;

  const isAssignee = task.assigneeId === user.id;
  const isApprover = task.createdById === user.id;

  const reject = () => {
    const reason = window.prompt('Reason for rejection')?.trim();
    if (reason) updateStatus(task.id, 'inProgress', reason);
  };

  return (
    <div className="actions">
      {task.feedback && <p className="feedback">Rejected: {task.feedback}</p>}

      {isAssignee && task.status === 'assigned' && (
        <button onClick={() => updateStatus(task.id, 'inProgress')}>Start</button>
      )}
      {isAssignee && task.status === 'inProgress' && (
        <button onClick={() => updateStatus(task.id, 'submitted')}>Submit</button>
      )}
      {isApprover && task.status === 'submitted' && (
        <>
          <button onClick={() => updateStatus(task.id, 'completed')}>Approve</button>
          <button className="danger" onClick={reject}>Reject</button>
        </>
      )}
    </div>
  );
}