import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import AnalyticsChart from '../components/owner/AnalyticsChart';
import WorkloadDonut from '../components/owner/WorkloadDonut';
// import StatusCharts from '../components/StatusCharts';
import { users } from '../data';
import { statuses } from '../tasks';
import { useTasks } from '../TaskContext';
import '../styles/owner-dashboard.css';

const dayKey = (d: Date) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
};

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

const nameOf = (id: string | null) => users.find((u) => u.id === id)?.name ?? 'Unassigned';

function ago(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface Activity {
  at: string;
  kind: 'created' | 'delegated' | 'completed';
  text: string;
  sub: string;
}

export default function OwnerDashboard() {
  const { user } = useAuth();
  const { tasks, updateStatus } = useTasks();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const notificationsRef = useRef<HTMLElement>(null);
  if (!user) return null;

  const todayKey = dayKey(new Date());

  // ---------- Numbers ----------
  const completed = tasks.filter((t) => t.status === 'completed');
  const inProgress = tasks.filter((t) => t.status === 'inProgress');
  const submitted = tasks.filter((t) => t.status === 'submitted');
  const overdue = tasks.filter((t) => t.status !== 'completed' && t.dueDate && t.dueDate.slice(0, 10) < todayKey);
  const urgentOpen = tasks.filter(
    (t) => t.urgent && (t.status === 'assigned' || t.status === 'inProgress'),
  );
  const createdToday = tasks.filter((t) => t.createdAt && dayKey(new Date(t.createdAt)) === todayKey).length;
  const percent = (n: number) => (tasks.length ? Math.round((n / tasks.length) * 100) : 0);

  const employees = users.filter((u) => u.role !== 'director');
  const departmentCount = new Set(employees.flatMap((u) => u.departments)).size;

  const stats = [
    { icon: '📋', value: tasks.length, label: 'Total Tasks', note: `+${createdToday} today` },
    { icon: '👥', value: employees.length, label: 'Total Employees', note: `${plural(departmentCount, 'department')}` },
    { icon: '⏱️', value: inProgress.length, label: 'In Progress', note: `${percent(inProgress.length)}% of all` },
    { icon: '✅', value: completed.length, label: 'Completed', note: `${percent(completed.length)}% of all` },
    { icon: '⚠️', value: overdue.length, label: 'Overdue', note: overdue.length ? 'Needs attention' : 'All on time' },
    { icon: '⭐', value: submitted.length, label: 'Pending Approval', note: 'Submitted tasks' },
  ];

  // ---------- Employee performance ----------
  const people = employees
    .map((u) => {
      const mine = tasks.filter((t) => t.assigneeId === u.id);
      const done = mine.filter((t) => t.status === 'completed').length;
      return { user: u, total: mine.length, done, percent: mine.length ? Math.round((done / mine.length) * 100) : 0 };
    })
    .sort((a, b) => b.total - a.total || b.percent - a.percent)
    .slice(0, 5);

  // ---------- Department workload ----------
  const perDepartment = new Map<string, number>();
  tasks.forEach((t) => perDepartment.set(t.department, (perDepartment.get(t.department) ?? 0) + 1));
  const workload = [...perDepartment].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

  // ---------- Recent activity (tasks ke data se) ----------
  const activity: Activity[] = tasks
    .flatMap((t) => {
      const list: Activity[] = [];
      if (t.createdAt) {
        list.push({ at: t.createdAt, kind: 'created', text: `${nameOf(t.createdById)} created a task`, sub: t.title });
      }
      t.history?.forEach((h) =>
        list.push({
          at: h.at,
          kind: 'delegated',
          text: `${nameOf(h.fromId)} assigned to ${nameOf(h.toId)}`,
          sub: t.title,
        }),
      );
      if (t.completedAt) list.push({ at: t.completedAt, kind: 'completed', text: 'Task approved', sub: t.title });
      return list;
    })
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 5);

  // ---------- Notifications ----------
  const notes: { tone: 'red' | 'gold' | 'blue'; title: string; sub: string }[] = [];
  if (overdue.length) {
    notes.push({
      tone: 'red',
      title: `${plural(overdue.length, 'task')} overdue`,
      sub: overdue.slice(0, 2).map((t) => t.title).join(', '),
    });
  }
  if (urgentOpen.length) {
    notes.push({
      tone: 'gold',
      title: `${plural(urgentOpen.length, 'urgent task')} open`,
      sub: urgentOpen.slice(0, 2).map((t) => t.title).join(', '),
    });
  }
  if (submitted.length) {
    notes.push({
      tone: 'blue',
      title: `${plural(submitted.length, 'task')} waiting for approval`,
      sub: submitted.slice(0, 2).map((t) => t.title).join(', '),
    });
  }
  const bell = overdue.length + urgentOpen.length + submitted.length;

  // ---------- Search ----------
  const q = query.trim().toLowerCase();
  const results = q
    ? tasks
        .filter((t) => `${t.title} ${t.department} ${nameOf(t.assigneeId)}`.toLowerCase().includes(q))
        .slice(0, 6)
    : [];

  const reject = (id: string) => {
    const reason = window.prompt('Reason for rejection')?.trim();
    if (reason) updateStatus(id, 'inProgress', reason);
  };

  return (
    <div className="od">
      {/* ---------- Top bar ---------- */}
      <header className="od-top">
        <div className="od-hello">
          <h1>
            {greeting()}, {user.name}! <span aria-hidden="true">👋</span>
          </h1>
          <p>Here&apos;s your organization overview for today.</p>
        </div>

        <div className="od-tools">
          <div className="od-date">
            <span aria-hidden="true">📅</span>{' '}
            {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
          </div>

          <div
            className="od-search"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setQuery('');
            }}
          >
            <input
              type="search"
              value={query}
              placeholder="Search tasks, people..."
              aria-label="Search tasks"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            />
            {q && (
              <ul className="od-results">
                {results.length === 0 && <li className="od-none">No task found</li>}
                {results.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="od-result" onClick={() => navigate('/tasks')}>
                      <strong>{t.title}</strong>
                      <small>
                        {t.department} · {nameOf(t.assigneeId)} · {statuses.find((s) => s.key === t.status)?.label}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            className="od-bell"
            aria-label={`Notifications (${bell})`}
            onClick={() => notificationsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          >
            🔔
            {bell > 0 && <span className="od-badge">{bell > 9 ? '9+' : bell}</span>}
          </button>

          <div className="od-avatar" title={user.name}>{initials(user.name)}</div>
        </div>
      </header>

      {/* ---------- 6 stat cards ---------- */}
      <div className="od-stats">
        {stats.map((s, i) => (
          <div key={s.label} className={i % 2 === 0 ? 'od-stat dark' : 'od-stat light'}>
            <span className="od-stat-icon" aria-hidden="true">{s.icon}</span>
            <div className="od-stat-body">
              <strong>{s.value}</strong>
              <span>{s.label}</span>
              <small>{s.note}</small>
            </div>
          </div>
        ))}
      </div>

      {/* ---------- Analytics + Employee performance ---------- */}
      <div className="od-row od-row-main">
        <AnalyticsChart tasks={tasks} />

        <section className="od-panel">
          <div className="od-panel-head">
            <h2 className="od-title"><span className="od-title-icon" aria-hidden="true">👥</span> Employee Performance</h2>
            <Link to="/organization" className="od-link">View All →</Link>
          </div>

          {people.length === 0 && <p className="od-empty">No employees yet</p>}
          <ul className="od-people">
            {people.map((p) => (
              <li key={p.user.id}>
                <span className="od-person-avatar">{initials(p.user.name)}</span>
                <div className="od-person">
                  <strong>{p.user.name}</strong>
                  <small>{p.user.departments.join(', ')}</small>
                </div>
                <div className="od-meter" aria-label={`${p.percent}% done`}>
                  <div style={{ width: `${p.percent}%` }} />
                </div>
                <b className="od-percent">{p.percent}%</b>
                <span className="od-count">
                  {p.total} Tasks
                  <small>{p.done} Done</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* ---------- Approval, Workload, Activity, Notifications ---------- */}
      <div className="od-row od-row-bottom">
        <section className="od-panel">
          <div className="od-panel-head">
            <h2 className="od-title">
              <span className="od-title-icon" aria-hidden="true">⚖️</span> Approval Center
              {submitted.length > 0 && <span className="od-count-badge">{submitted.length}</span>}
            </h2>
            <Link to="/tasks" className="od-link">View All →</Link>
          </div>

          {submitted.length === 0 && <p className="od-empty">Nothing waiting for approval</p>}
          <ul className="od-approvals">
            {submitted.slice(0, 4).map((t) => (
              <li key={t.id}>
                <div className="od-approval-info">
                  <strong>{t.title}</strong>
                  <small>
                    by {nameOf(t.assigneeId)} · {t.department}
                  </small>
                </div>
                {t.createdById === user.id ? (
                  <div className="od-approval-actions">
                    <button type="button" className="od-approve" onClick={() => updateStatus(t.id, 'completed')}>
                      Approve
                    </button>
                    <button type="button" className="od-reject" onClick={() => reject(t.id)}>
                      Reject
                    </button>
                  </div>
                ) : (
                  <small className="od-wait">Waiting for {nameOf(t.createdById)}</small>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="od-panel">
          <div className="od-panel-head">
            <h2 className="od-title"><span className="od-title-icon" aria-hidden="true">🧭</span> Team Workload</h2>
          </div>
          <WorkloadDonut items={workload} />
        </section>

        <section className="od-panel">
          <div className="od-panel-head">
            <h2 className="od-title"><span className="od-title-icon" aria-hidden="true">📈</span> Recent Activity</h2>
          </div>
          {activity.length === 0 && <p className="od-empty">No activity yet</p>}
          <ul className="od-activity">
            {activity.map((a, i) => (
              <li key={`${a.at}-${i}`}>
                <span className={`od-activity-dot ${a.kind}`} aria-hidden="true" />
                <div>
                  <strong>{a.text}</strong>
                  <small>{a.sub}</small>
                </div>
                <time>{ago(a.at)}</time>
              </li>
            ))}
          </ul>
        </section>

        <section className="od-panel od-notify" ref={notificationsRef}>
          <div className="od-panel-head">
            <h2 className="od-title"><span className="od-title-icon" aria-hidden="true">🔔</span> Notifications</h2>
            <Link to="/tasks" className="od-link">View All →</Link>
          </div>
          {notes.length === 0 && <p className="od-clear">All clear. Nothing needs your attention.</p>}
          <ul>
            {notes.map((n) => (
              <li key={n.title}>
                <span className={`od-note-dot ${n.tone}`} aria-hidden="true" />
                <div>
                  <strong>{n.title}</strong>
                  <small>{n.sub}</small>
                </div>
              </li>
            ))}
          </ul>
          <p className="od-trophy"><span aria-hidden="true">🏆</span> Keep up the great work!</p>
        </section>
      </div>

      {/* ---------- Date wise graph (Commented Out) ---------- */}
      {/*
      <section className="od-panel od-wide">
        <StatusCharts tasks={tasks} />
      </section>
      */}
    </div>
  );
}