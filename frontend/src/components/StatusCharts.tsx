import { useState } from 'react';
import type { Task } from '../types';

const dayKey = (d: Date) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD

// Di hui date se n din pehle
function before(day: string, n: number) {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() - n);
  return dayKey(d);
}

const today = () => dayKey(new Date());

const names: Record<string, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  date: 'Selected date',
  '7': 'Last 7 days',
  '14': 'Last 14 days',
  '30': 'Last 30 days',
};

export default function StatusCharts({ tasks }: { tasks: Task[] }) {
  const [range, setRange] = useState('14');
  const [picked, setPicked] = useState(today());

  const singleDay =
    range === 'today' ? today() : range === 'yesterday' ? before(today(), 1) : range === 'date' ? picked : null;

  // Graph chuni hui date tak ke 7 din dikhata hai, ya chuni hui range
  const days = singleDay ? 7 : Number(range);
  const end = singleDay ?? today();
  const list = Array.from({ length: days }, (_, i) => before(end, days - 1 - i));
  const periodDays = singleDay ? [singleDay] : list;

  const on = (field: 'createdAt' | 'completedAt', day: string) =>
    tasks.filter((t) => t[field] && dayKey(new Date(t[field])) === day);

  const created = list.map((day) => on('createdAt', day).length);
  const completed = list.map((day) => on('completedAt', day).length);

  // 4 boxes: chuni hui date ya range mein bane tasks
  const group = tasks.filter((t) => t.createdAt && periodDays.includes(dayKey(new Date(t.createdAt))));
  const pending = group.filter((t) => ['new', 'assigned', 'inProgress'].includes(t.status)).length;
  const waiting = group.filter((t) => t.status === 'submitted').length;
  const done = group.filter((t) => t.status === 'completed').length;
  const percent = group.length ? Math.round((done / group.length) * 100) : 0;

  const W = 640;
  const H = 300;
  const left = 32;
  const bottom = 70;
  const top = 12;
  const max = Math.max(1, ...created, ...completed);
  const band = (W - left - 8) / days;
  const barW = Math.min(18, band * 0.38);
  const y = (n: number) => top + (H - top - bottom) * (1 - n / max);
  const ticks = [...new Set([0, Math.ceil(max / 2), max])];
  // const every = Math.ceil(days / 7);  I will delete after

  const dayCreated = singleDay ? on('createdAt', singleDay) : [];
  const dayDone = singleDay ? on('completedAt', singleDay) : [];

  return (
    <section className="charts">
      <div className="chart-head">
        <h3>Date wise tasks</h3>
        <div className="chart-filter">
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Range">
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="date">Pick a date</option>
            <option value="7">Last 7 days</option>
            <option value="14">Last 14 days</option>
            <option value="30">Last 30 days</option>
          </select>
          {range === 'date' && (
            <input
              type="date"
              value={picked}
              max={today()}
              onChange={(e) => e.target.value && setPicked(e.target.value)}
              aria-label="Date"
            />
          )}
        </div>
      </div>

      <p className="period">
        {names[range]}
        {singleDay ? ` (${singleDay})` : ''}: {group.length} tasks created
      </p>

      <div className="summary">
        <div><strong>{pending}</strong><span>Pending</span></div>
        <div><strong>{waiting}</strong><span>Waiting approval</span></div>
        <div><strong>{done}</strong><span>Approved / Completed</span></div>
        <div><strong>{percent}%</strong><span>Completion</span></div>
      </div>

      <div className="progress" aria-label={`${percent}% completed`}>
        <div style={{ width: `${percent}%` }} />
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Created and completed tasks per day">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W - 8} y1={y(t)} y2={y(t)} className="grid" />
            <text x={left - 6} y={y(t) + 4} textAnchor="end" className="axis">{t}</text>
          </g>
        ))}
        {list.map((day, i) => {
          const x = left + band * i + band / 2;
          const dim = singleDay !== null && day !== singleDay ? ' dim' : '';
          return (
            <g key={day}>
              <rect x={x - barW - 1} y={y(created[i])} width={barW} height={H - bottom - y(created[i])} className={`bar-created${dim}`}>
                <title>{day}: {created[i]} created</title>
              </rect>
              <rect x={x + 1} y={y(completed[i])} width={barW} height={H - bottom - y(completed[i])} className={`bar-done${dim}`}>
                <title>{day}: {completed[i]} completed</title>
              </rect>
                <text
                x={x}
                y={H - bottom + 14}
                textAnchor="end"
                transform={`rotate(-45 ${x} ${H - bottom + 14})`}
                className="axis-date"
              >
                {day.slice(8)}-{day.slice(5, 7)}-{day.slice(0, 4)}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="legend">
        <span><i className="dot created" /> Created</span>
        <span><i className="dot done" /> Completed (approved)</span>
      </div>

      {singleDay && (
        <div className="day-report">
          <h5>Created on {singleDay}</h5>
          {dayCreated.length === 0 ? <p className="empty">No tasks</p> : (
            <ul>{dayCreated.map((t) => <li key={t.id}>{t.title} <small>({t.department})</small></li>)}</ul>
          )}
          <h5>Completed on {singleDay}</h5>
          {dayDone.length === 0 ? <p className="empty">No tasks</p> : (
            <ul>{dayDone.map((t) => <li key={t.id}>{t.title} <small>({t.department})</small></li>)}</ul>
          )}
        </div>
      )}
    </section>
  );
}