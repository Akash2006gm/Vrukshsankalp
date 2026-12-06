const LABELS = {
  healthy: 'Healthy',
  needs_care: 'Needs Care',
  dead: 'Dead',
  overdue: 'Overdue',
};

export default function StatusBadge({ status, isOverdue = false }) {
  const label = LABELS[status] || status;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <span className={`status-badge status-${status}`}>
        <span className="status-dot" />
        {label}
      </span>
      {isOverdue && (
        <span className="status-badge status-overdue">
          <span className="status-dot" />
          Overdue
        </span>
      )}
    </span>
  );
}
