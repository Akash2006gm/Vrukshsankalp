const LABELS = {
  healthy: 'Healthy',
  needs_care: 'Needs Care',
  dead: 'Dead',
};

export default function StatusBadge({ status }) {
  const label = LABELS[status] || status;
  return (
    <span className={`status-badge status-${status}`}>
      <span className="status-dot" />
      {label}
    </span>
  );
}
