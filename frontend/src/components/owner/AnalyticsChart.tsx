import { useState } from 'react';
import type { Task } from '../../types';

type Range = 'week' | 'month' | 'quarter' | 'year';

// Har button kitne din / hafte / mahine dikhata hai
const ranges: { key: Range; label: string }[] = [
  { key: 'week', label: '7 Days' },
  { key: 'month', label: '30 Days' },
  { key: 'quarter', label: '13 Weeks' },
  { key: 'year', label: '12 Months' },
];

interface Bucket {
  label: string; // x-axis par chhota naam
  full: string; // tooltip mein poori date
  start: number; // bucket shuru (ms)
  end: number; // bucket khatam (ms, isse pehle tak)
}

const DAY = 24 * 60 * 60 * 1000;
const short = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function makeBuckets(range: Range): Bucket[] {
  const now = new Date();

  if (range === 'year') {
    return Array.from({ length: 12 }, (_, i) => {
      const start = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      return {
        label: start.toLocaleDateString('en-US', { month: 'short' }),
        full: start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        start: start.getTime(),
        end: end.getTime(),
      };
    });
  }

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const size = range === 'quarter' ? 7 : 1; // din
  const count = range === 'week' ? 7 : range === 'month' ? 30 : 13;

  return Array.from({ length: count }, (_, i) => {
    const end = tomorrow - (count - 1 - i) * size * DAY;
    const start = end - size * DAY;
    const first = new Date(start);
    const last = new Date(end - DAY);
    return {
      label: range === 'week' ? first.toLocaleDateString('en-US', { weekday: 'short' }) : short(first),
      full:
        size === 1
          ? first.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
          : `${short(first)} - ${short(last)}`,
      start,
      end,
    };
  });
}

const time = (value?: string | null) => (value ? new Date(value).getTime() : NaN);

// Points ko smooth curve banata hai
function smooth(points: { x: number; y: number }[], floor: number, ceil: number) {
  const clamp = (v: number) => Math.min(floor, Math.max(ceil, v));
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1y = clamp(p1.y + (p2.y - p0.y) / 6);
    const c2y = clamp(p2.y - (p3.y - p1.y) / 6);
    d += ` C${p1.x + (p2.x - p0.x) / 6},${c1y} ${p2.x - (p3.x - p1.x) / 6},${c2y} ${p2.x},${p2.y}`;
  }
  return d;
}

const W = 640;
const H = 270;
const LEFT = 34;
const RIGHT = 16;
const TOP = 14;
const BOTTOM = 38;

export default function AnalyticsChart({ tasks }: { tasks: Task[] }) {
  const [range, setRange] = useState<Range>('week');
  const [hover, setHover] = useState<number | null>(null);

  const buckets = makeBuckets(range);
  const n = buckets.length;

  const created = buckets.map(
    (b) => tasks.filter((t) => time(t.createdAt) >= b.start && time(t.createdAt) < b.end).length,
  );
  const completed = buckets.map(
    (b) => tasks.filter((t) => time(t.completedAt) >= b.start && time(t.completedAt) < b.end).length,
  );
  // Us bucket ke end tak kitne tasks khule the
  const open = buckets.map(
    (b) => tasks.filter((t) => time(t.createdAt) < b.end && !(time(t.completedAt) < b.end)).length,
  );

  // Graph mein sirf 2 line: Created aur Completed.
  // "Open" bada total hota hai, line mein dalne se baaki lines chapat ho jaati hain, isliye wo sirf number mein dikhta hai.
  const series = [
    { key: 'completed', name: 'Completed', cls: 'completed', values: completed },
    { key: 'created', name: 'Created', cls: 'created', values: created },
  ];

  const biggest = Math.max(4, ...created, ...completed);
  const step = Math.ceil(biggest / 4);
  const niceMax = step * 4;
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);

  const baseY = H - BOTTOM;
  const x = (i: number) => LEFT + (i * (W - LEFT - RIGHT)) / (n - 1);
  const y = (v: number) => TOP + (baseY - TOP) * (1 - v / niceMax);
  const band = (W - LEFT - RIGHT) / (n - 1);

  const pointsOf = (values: number[]) => values.map((v, i) => ({ x: x(i), y: y(v) }));
  const completedPath = smooth(pointsOf(completed), baseY, TOP);
  const area = `${completedPath} L${x(n - 1)},${baseY} L${x(0)},${baseY} Z`;

  // x-axis par sirf kuch labels, taaki bheed na ho
  const every = Math.ceil(n / 7);

  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  let tipX = 0;
  let tipY = 0;
  if (hover !== null) {
    tipX = x(hover);
    tipY = y(Math.max(completed[hover], created[hover]));
  }

  return (
    <section className="od-panel od-analytics">
      <div className="od-panel-head">
        <h2 className="od-title">
          <span className="od-title-icon" aria-hidden="true">📊</span> Task Analytics
        </h2>
        <div className="od-tabs" role="tablist" aria-label="Chart range">
          {ranges.map((r) => (
            <button
              key={r.key}
              type="button"
              role="tab"
              aria-selected={range === r.key}
              className={range === r.key ? 'od-tab active' : 'od-tab'}
              onClick={() => {
                setRange(r.key);
                setHover(null);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="od-legend">
        {series.map((s) => (
          <span key={s.key}>
            <i className={`od-swatch ${s.cls}`} /> {s.name}{' '}
            <b>{sum(s.values)}</b>
          </span>
        ))}
        <span>
          <i className="od-swatch open" /> Open now <b>{open[n - 1]}</b>
        </span>
      </div>

      <div className="od-chart-scroll">
        <div className="od-chart" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Created and completed tasks">
            <defs>
              <linearGradient id="od-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1a6b4d" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#1a6b4d" stopOpacity="0" />
              </linearGradient>
            </defs>

            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={W - RIGHT} y1={y(t)} y2={y(t)} className="od-grid" />
                <text x={LEFT - 8} y={y(t) + 4} textAnchor="end" className="od-axis">{t}</text>
              </g>
            ))}

            <path d={area} fill="url(#od-fill)" />
            {series
              .slice()
              .reverse()
              .map((s) => (
                <path key={s.key} d={smooth(pointsOf(s.values), baseY, TOP)} className={`od-line ${s.cls}`} />
              ))}

            {hover !== null && <line x1={tipX} x2={tipX} y1={TOP} y2={baseY} className="od-guide" />}
            {hover !== null &&
              series.map((s) => (
                <circle key={s.key} cx={tipX} cy={y(s.values[hover])} r="5" className={`od-dot ${s.cls}`} />
              ))}

            {buckets.map((b, i) =>
              (n - 1 - i) % every === 0 ? (
                <text key={b.start} x={x(i)} y={H - 14} textAnchor="middle" className="od-axis">
                  {b.label}
                </text>
              ) : null,
            )}

            {buckets.map((b, i) => (
              <rect
                key={b.start}
                x={x(i) - band / 2}
                y={TOP}
                width={band}
                height={baseY - TOP}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
              />
            ))}
          </svg>

          {hover !== null && (
            <div
              className={`od-tip${tipX / W < 0.18 ? ' left' : tipX / W > 0.82 ? ' right' : ''}`}
              style={{ left: `${(tipX / W) * 100}%`, top: `${(tipY / H) * 100}%` }}
            >
              <strong>{buckets[hover].full}</strong>
              {series.map((s) => (
                <span key={s.key}>
                  <i className={`od-swatch ${s.cls}`} /> {s.name}: {s.values[hover]}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}