import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useChat } from '../ChatContext';
import { users } from '../data';
import { useTasks } from '../TaskContext';
import '../styles/CreateTask.css';

const allDepartments = ['Marketing', 'Creative', 'Warehouse', 'Logistics', 'Technical', 'Support'];

export default function CreateTask() {
  const { user } = useAuth();
  const { addTask } = useTasks();
  const { markConverted } = useChat();
  const navigate = useNavigate();
  const idea = useLocation().state as
    | { title: string; department: string; messageId: string }
    | null;

  const departments = user?.role === 'director' ? allDepartments : (user?.departments ?? []);

  const [title, setTitle] = useState(idea?.title ?? '');
  const [department, setDepartment] = useState(idea?.department ?? departments[0] ?? '');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [urgent, setUrgent] = useState(false);

  if (!user) return null;

  // Director: kisi ko bhi. Manager: us department ke Team Leader aur Executive ko.
  const assignees = users.filter((u) => {
    if (u.id === user.id) return false;
    if (user.role === 'director') return true;
    return (u.role === 'teamLeader' || u.role === 'executive') && u.departments.includes(department);
  });

  return (
    <>
      <h1>Create Task</h1>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          addTask({
            title: title.trim(),
            department,
            dueDate,
            createdById: user.id,
            assigneeId: assigneeId || null,
            status: assigneeId ? 'assigned' : 'new',
            urgent,
          });
          if (idea) markConverted(idea.messageId);
          navigate('/tasks');
        }}
      >
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>

        <label>
          Department
          <select
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              setAssigneeId('');
            }}
          >
            {departments.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>

        <label>
          Assign to
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Not assigned yet</option>
            {assignees.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role})
              </option>
            ))}
          </select>
        </label>

        <label>
          Due date
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
        </label>

        <label className="check">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
          Urgent task
        </label>
        <button type="submit">Create Task</button>
      </form>
    </>
  );
}