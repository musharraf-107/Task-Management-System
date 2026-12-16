import { useMemo, useState } from 'react';
import { loadUsers, users } from '../data';
import { useTasks } from '../TaskContext';
import type { Role } from '../types';
import '../styles/Organization.css';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const API = `${BASE_URL}/api/users`;

const allDepartments = [
  'Marketing',
  'Creative',
  'Warehouse',
  'Logistics',
  'Technical',
  'Support',
];

const roleNames: Record<Role, string> = {
  director: 'Director',
  manager: 'Manager',
  teamLeader: 'Team Leader',
  executive: 'Executive',
};

const departmentIcons: Record<string, string> = {
  Marketing: '📢',
  Creative: '🎨',
  Warehouse: '🏢',
  Logistics: '🚚',
  Technical: '⚙️',
  Support: '🎧',
};

export default function Organization() {
  const { tasks } = useTasks();

  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('executive');
  const [selected, setSelected] = useState<string[]>(['Marketing']);

  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');
  const [expandedDepartment, setExpandedDepartment] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const taskCounts = useMemo(() => {
    const counts: Record<string, { open: number; completed: number }> = {};
    for (const dept of allDepartments) {
      counts[dept] = { open: 0, completed: 0 };
    }
    for (const t of tasks) {
      const bucket = counts[t.department];
      if (!bucket) continue;
      if (t.status === 'completed') bucket.completed += 1;
      else bucket.open += 1;
    }
    return counts;
  }, [tasks]);

  const addUser = async () => {
    setSubmitting(true);

    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          id: employeeId.trim(),
          name: name.trim(),
          email: email.trim(),
          role,
          departments: selected,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message ?? 'User could not be added');
      }

      await loadUsers();

      setEmployeeId('');
      setName('');
      setEmail('');
      setRole('executive');
      setSelected(['Marketing']);

      setMessage('User added successfully!');
      setMessageType('success');
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : 'Something went wrong',
      );
      setMessageType('error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="organization-page">

      {/* LEFT SIDE - ORGANIZATION FORM */}

      <section className="org-left">

        <div className="org-section-banner">
          <div className="org-banner-icon">♟</div>

          <div>
            <h1>Organization</h1>
            <p>Manage your team and departments</p>
          </div>
        </div>

        <form
          className="org-form"
          onSubmit={(e) => {
            e.preventDefault();
            setMessage('');
            addUser();
          }}
        >

          <div className="org-form-heading">
            <span className="org-heading-line" />

            <div>
              <h2>Add User</h2>
              <p>Add a new member to your organization</p>
            </div>
          </div>

          <label>
            Employee ID

            <div className="org-input-wrap">
              <span>♟</span>
              <input
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="Enter Employee ID"
                required
              />
            </div>
          </label>

          <label>
            Name

            <div className="org-input-wrap">
              <span>♟</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter Full Name"
                required
              />
            </div>
          </label>

          <label>
            Gmail

            <div className="org-input-wrap">
              <span>✉</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter Gmail Address"
                required
              />
            </div>
          </label>

          <label>
            Role

            <div className="org-input-wrap">
              <span>◇</span>

              <select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value as Role);
                  setSelected((old) => old.slice(0, 1));
                }}
              >
                <option value="manager">Manager</option>
                <option value="teamLeader">Team Leader</option>
                <option value="executive">Executive</option>
              </select>
            </div>
          </label>

          <label>
            Department

            {role === 'manager' && (
              <small className="org-field-hint">
                Hold Ctrl to select multiple departments.
              </small>
            )}

            <div className="org-input-wrap">
              <span>▦</span>

              <select
                multiple={role === 'manager'}
                value={
                  role === 'manager'
                    ? selected
                    : selected[0] ?? ''
                }
                onChange={(e) => {
                  setSelected(
                    Array.from(
                      e.target.selectedOptions,
                      (option) => option.value,
                    ),
                  );
                }}
                required
              >
                {allDepartments.map((department) => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <button type="submit" disabled={submitting}>
            <span>{submitting ? 'Adding...' : '♟  Add User'}</span>
          </button>

          {message && (
            <p
              className={`org-message ${messageType}`}
              role="status"
            >
              {message}
            </p>
          )}

        </form>
      </section>


      {/* RIGHT SIDE - DEPARTMENTS */}

      <section className="org-right">

        <div className="org-department-banner">

          <div className="org-banner-icon">▤</div>

          <div>
            <h2>Departments</h2>
            <p>Organizational structure and team members</p>
          </div>

          <div className="org-department-count">
            ▦ {allDepartments.length} Departments
          </div>

        </div>


        {/* DEPARTMENT CARDS */}

        <div className="departments">

          {allDepartments.map((department) => {
            const members = users.filter((u) =>
              u.departments.includes(department),
            );
            const counts = taskCounts[department] ?? { open: 0, completed: 0 };
            const isExpanded = expandedDepartment === department;

            return (
              <article
                key={department}
                className={`department ${isExpanded ? 'department-expanded' : ''}`}
              >

                <div className="department-icon">
                  {departmentIcons[department]}
                </div>

                <h3>{department}</h3>

                <p className="department-task-count">
                  Open tasks: <strong>{counts.open}</strong>
                </p>


                {/* MEMBERS */}

                {members.length > 0 ? (

                  <ul className="department-members">

                    {members.map((user) => (

                      <li key={user.id}>

                        <span className="member-status" />

                        <div className="member-info">

                          <strong>
                            {user.id} – {user.name}
                          </strong>

                          <small>
                            {roleNames[user.role]}
                          </small>

                          <small>
                            {user.email}
                          </small>

                        </div>

                      </li>

                    ))}

                  </ul>

                ) : (

                  <div className="empty">
                    <span>♧</span>
                    <p>No members yet</p>
                  </div>

                )}


                {/* EXPANDED DETAILS */}

                {isExpanded && (
                  <div className="department-extra">
                    <strong>Department Overview</strong>
                    <p>Total members: {members.length}</p>
                    <p>Pending / active tasks: {counts.open}</p>
                    <p>Completed tasks: {counts.completed}</p>
                  </div>
                )}


                {/* DETAILS BUTTON */}

                <button
                  type="button"
                  className="department-details-btn"
                  onClick={() =>
                    setExpandedDepartment(
                      isExpanded ? null : department,
                    )
                  }
                  aria-expanded={isExpanded}
                >
                  {isExpanded ? 'Close Details ↑' : 'View Details →'}
                </button>

              </article>
            );
          })}


          {/* STRONGER TOGETHER */}

          <div className="org-team-decoration">

            <div className="org-team-people">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>

            <div className="org-team-caption">
              Stronger Together
            </div>

            <div className="org-team-underline" />

          </div>

        </div>

      </section>

    </div>
  );
}