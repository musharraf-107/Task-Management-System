export interface WorkloadItem {
  label: string;
  value: number;
}

// Department ke rang. Yahan badal sakte ho.
const COLORS = ['#0f3d2e', '#d9a441', '#2e9d5c', '#9bd5b0', '#8a6a35', '#4f8f8b'];

const R = 70;
const C = 2 * Math.PI * R;

export default function WorkloadDonut({ items }: { items: WorkloadItem[] }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);

  if (total === 0) return <p className="od-empty">No tasks yet</p>;

  let offset = 0;

  return (
    <div className="od-donut">
      <svg viewBox="0 0 180 180" className="od-donut-svg" role="img" aria-label="Tasks by department">
        <circle cx="90" cy="90" r={R} className="od-donut-track" />
        {items.map((item, i) => {
          const length = (item.value / total) * C;
          const circle = (
            <circle
              key={item.label}
              cx="90"
              cy="90"
              r={R}
              fill="none"
              strokeWidth="22"
              stroke={COLORS[i % COLORS.length]}
              strokeDasharray={`${length} ${C - length}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 90 90)"
            >
              <title>{item.label}: {item.value}</title>
            </circle>
          );
          offset += length;
          return circle;
        })}
        <text x="90" y="92" textAnchor="middle" className="od-donut-total">{total}</text>
        <text x="90" y="112" textAnchor="middle" className="od-donut-sub">Tasks</text>
      </svg>

      <ul className="od-donut-legend">
        {items.map((item, i) => (
          <li key={item.label}>
            <i style={{ background: COLORS[i % COLORS.length] }} />
            <span>{item.label}</span>
            <b>{Math.round((item.value / total) * 100)}%</b>
          </li>
        ))}
      </ul>

      <p className="od-insight">💡 {items[0].label} has the highest workload.</p>
    </div>
  );
}