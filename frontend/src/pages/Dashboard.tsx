import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import StatusCharts from '../components/StatusCharts';
import { canSee } from '../permissions';
import { useTasks } from '../TaskContext';
import { statuses } from '../tasks';
import OwnerDashboard from './OwnerDashboard';
import '../styles/Dashboard.css';

export default function Dashboard() {
  const { user } = useAuth();
  const { tasks } = useTasks();
  const [open, setOpen] = useState(false);
  if (!user) return null;

  // Director (Owner) ko naya dashboard dikhao
  if (user.role === 'director') return <OwnerDashboard />;

  const visible = tasks.filter((t) => canSee(user, t));
  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
  const overdue = visible.filter((t) => t.status !== 'completed' && t.dueDate < today);
  const toApprove = visible.filter((t) => t.status === 'submitted' && t.createdById === user.id);
  const mine = visible.filter((t) => t.assigneeId === user.id && !t.urgent);
  const urgent = visible.filter(
    (t) =>
      t.assigneeId === user.id &&
      t.urgent &&
      (t.status === 'assigned' || t.status === 'inProgress'),
  );

  const cards = [
    { label: 'Total Tasks', value: visible.length },
    { label: 'My Tasks', value: mine.length },
    { label: 'Approval Pending', value: toApprove.length },
    { label: 'Overdue', value: overdue.length },
  ];

  return (
    <>
      <h1>Welcome, {user.name}</h1>

      <div className="stats">
        {cards.map((c) => (
          <div
            key={c.label}
            className={c.label === 'My Tasks' && urgent.length > 0 ? 'stat has-urgent' : 'stat'}
          >
            {c.label === 'My Tasks' && urgent.length > 0 && (
              <div className="urgent-title">🚨 URGENT</div>
            )}
            <div className="stat-top">
              <strong>{c.value}</strong>
              {c.label === 'My Tasks' && urgent.length > 0 && (
                <button
                  className="urgent-plus"
                  aria-expanded={open}
                  aria-label={`Urgent tasks (${urgent.length})`}
                  onClick={() => setOpen(!open)}
                >
                  {open ? '−' : '+'} <small>{urgent.length}</small>
                </button>
              )}
            </div>
            <span>{c.label}</span>

            {c.label === 'My Tasks' && open && (
              <ul className="urgent-list">
                {urgent.map((t) => (
                  <li key={t.id}>
                    🚨 {t.title} <small>(due {t.dueDate})</small>
                  </li>
                ))}
                <li>
                  <Link to="/tasks">Open Tasks</Link>
                </li>
              </ul>
            )}
          </div>
        ))}
      </div>

      <h2>Status</h2>
      <div className="status-layout">
        <ul className="list">
          {statuses.map((s) => (
            <li key={s.key}>
              <span>{s.label}</span>
              <strong>{visible.filter((t) => t.status === s.key).length}</strong>
            </li>
          ))}
        </ul>

        <StatusCharts tasks={visible} />
      </div>
    </>
  );
}