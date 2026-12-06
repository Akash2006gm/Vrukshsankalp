import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';

function HealthDonut({ healthy, needsCare, dead, total, survivalRate }) {
  const radius = 56;
  const stroke = 14;
  const circumference = 2 * Math.PI * radius;

  const hLen = total ? (healthy / total) * circumference : 0;
  const cLen = total ? (needsCare / total) * circumference : 0;
  const dLen = total ? (dead / total) * circumference : 0;

  return (
    <div style={{ position: 'relative', width: 152, height: 152, flexShrink: 0 }}>
      <svg width="152" height="152" viewBox="0 0 152 152" role="img" aria-label={`Survival rate ${survivalRate}%`}>
        <circle
          cx="76"
          cy="76"
          r={radius}
          fill="none"
          stroke="var(--bg-container)"
          strokeWidth={stroke}
        />
        {hLen > 0 && (
          <circle
            cx="76"
            cy="76"
            r={radius}
            fill="none"
            stroke="var(--status-healthy-dot)"
            strokeWidth={stroke}
            strokeDasharray={`${hLen} ${circumference}`}
            strokeDashoffset={0}
            transform="rotate(-90 76 76)"
          />
        )}
        {cLen > 0 && (
          <circle
            cx="76"
            cy="76"
            r={radius}
            fill="none"
            stroke="var(--status-care-dot)"
            strokeWidth={stroke}
            strokeDasharray={`${cLen} ${circumference}`}
            strokeDashoffset={-hLen}
            transform="rotate(-90 76 76)"
          />
        )}
        {dLen > 0 && (
          <circle
            cx="76"
            cy="76"
            r={radius}
            fill="none"
            stroke="var(--status-dead-dot)"
            strokeWidth={stroke}
            strokeDasharray={`${dLen} ${circumference}`}
            strokeDashoffset={-(hLen + cLen)}
            transform="rotate(-90 76 76)"
          />
        )}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <span style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
          {survivalRate}%
        </span>
        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Alive</span>
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const { org, isCoordinator } = useAuth();
  const [stats, setStats] = useState(null);
  const [caretakers, setCaretakers] = useState([]);
  const [reassignZoneId, setReassignZoneId] = useState(null);
  const [reassignMsg, setReassignMsg] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadOverview() {
    const res = await apiRequest('/stats/overview');
    setStats(res);
  }

  useEffect(() => {
    loadOverview().finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (org && isCoordinator) {
      apiRequest('/caretakers')
        .then((res) => setCaretakers(res.caretakers || []))
        .catch(() => {});
    }
  }, [org, isCoordinator]);

  async function handleReassignZone(zoneId, caretakerId) {
    if (!caretakerId) return;
    setReassignMsg('');
    await apiRequest(`/zones/${zoneId}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ caretaker_id: Number(caretakerId) }),
    });
    setReassignZoneId(null);
    setReassignMsg('Zone caretaker reassigned.');
    await loadOverview();
  }

  if (loading || !stats) {
    return <div style={{ color: 'var(--text-secondary)', padding: 12 }}>Loading portal overview...</div>;
  }

  const {
    summary,
    species_breakdown,
    recent_drives,
    overdue_trees = [],
    zones_green_cover = [],
    green_cover_trend = [],
    overdue_days = 30,
  } = stats;
  const orgOverdueTrees =
    org && isCoordinator ? overdue_trees.filter((t) => t.organization_id === org.id) : overdue_trees;
  const healthyPct = summary.total_trees ? (summary.healthy / summary.total_trees) * 100 : 0;
  const carePct = summary.total_trees ? (summary.needs_care / summary.total_trees) * 100 : 0;
  const deadPct = summary.total_trees ? (summary.dead / summary.total_trees) * 100 : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* KPI Strip */}
      <section className="kpi-grid" style={{ marginBottom: 0 }} aria-label="Key green cover metrics">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Total Trees Planted</span>
            <span className="kpi-icon green">
              <Icon name="park" size={18} />
            </span>
          </div>
          <div className="kpi-value">{summary.total_trees}</div>
          <div className="kpi-meta">Across {summary.total_drives} plantation drives</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Survival Rate</span>
            <span className="kpi-icon green">
              <Icon name="monitoring" size={18} />
            </span>
          </div>
          <div className="kpi-value">{summary.survival_rate}%</div>
          <div className="kpi-meta">
            {summary.alive} alive · {summary.dead} dead
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Registered Communities</span>
            <span className="kpi-icon">
              <Icon name="groups" size={18} />
            </span>
          </div>
          <div className="kpi-value">{summary.total_organizations}</div>
          <div className="kpi-meta">Colleges, NGOs &amp; civic groups</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Overdue ({overdue_days}+ days)</span>
            <span className="kpi-icon" style={{ background: '#eceef1', color: '#4b5563' }}>
              <Icon name="schedule" size={18} />
            </span>
          </div>
          <div className="kpi-value">{summary.overdue_count || 0}</div>
          <div className="kpi-meta">
            <Link to="/map" style={{ color: 'var(--accent)', fontWeight: 500 }}>
              View grey pins on map
            </Link>
          </div>
        </div>
      </section>

      {/* Analytics Row: Health Status Breakdown + Species & Varieties */}
      <div className="analytics-grid">
        {/* Card 1: Health Status Breakdown */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Health Status Breakdown</h2>
              <p className="card-subtitle">Live condition across all {summary.total_trees} registered trees</p>
            </div>
            <Link to="/trees" className="btn btn-ghost" style={{ height: 32, fontSize: 12.5 }}>
              <span>Inspect Trees</span>
              <Icon name="arrow_forward" size={16} />
            </Link>
          </div>

          <div
            className="card-body"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 28,
              flex: 1,
              flexWrap: 'wrap',
            }}
          >
            <HealthDonut
              healthy={summary.healthy}
              needsCare={summary.needs_care}
              dead={summary.dead}
              total={summary.total_trees}
              survivalRate={summary.survival_rate}
            />

            <div style={{ flex: 1, minWidth: 210, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="status-stat-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="status-dot" style={{ background: 'var(--status-healthy-dot)', width: 9, height: 9 }} />
                  <div>
                    <div style={{ fontWeight: 600 }}>Healthy</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Growing normally</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{summary.healthy}</div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {healthyPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="status-stat-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="status-dot" style={{ background: 'var(--status-care-dot)', width: 9, height: 9 }} />
                  <div>
                    <div style={{ fontWeight: 600 }}>Needs Care</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Watering or guard needed</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{summary.needs_care}</div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {carePct.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="status-stat-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="status-dot" style={{ background: 'var(--status-dead-dot)', width: 9, height: 9 }} />
                  <div>
                    <div style={{ fontWeight: 600 }}>Dead</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Did not survive</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{summary.dead}</div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {deadPct.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Species & Varieties */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Species &amp; Varieties</h2>
              <p className="card-subtitle">Planted count, health split, and survival rate by species</p>
            </div>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {species_breakdown.length} varieties
            </span>
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label="Species and varieties analytics">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Species</th>
                  <th>Planted</th>
                  <th>Health Split</th>
                  <th style={{ textAlign: 'right' }}>Survival</th>
                </tr>
              </thead>
              <tbody>
                {species_breakdown.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 28 }}>
                      No species recorded yet.
                    </td>
                  </tr>
                ) : (
                  species_breakdown.slice(0, 7).map((item) => {
                    const hW = item.total ? (item.healthy / item.total) * 100 : 0;
                    const cW = item.total ? (item.needs_care / item.total) * 100 : 0;
                    const dW = item.total ? (item.dead / item.total) * 100 : 0;
                    return (
                      <tr key={item.species}>
                        <td style={{ fontWeight: 500 }}>{item.species}</td>
                        <td>
                          <strong>{item.total}</strong>
                        </td>
                        <td style={{ minWidth: 160 }}>
                          <div className="progress-track" style={{ height: 7, marginBottom: 4 }}>
                            <div className="progress-seg-healthy" style={{ width: `${hW}%` }} />
                            <div className="progress-seg-care" style={{ width: `${cW}%` }} />
                            <div className="progress-seg-dead" style={{ width: `${dW}%` }} />
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {item.healthy} healthy · {item.needs_care} care · {item.dead} dead
                          </div>
                        </td>
                        <td className="mono" style={{ textAlign: 'right', fontWeight: 600, color: 'var(--accent)' }}>
                          {item.survival_rate}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Green Cover (Estimate) by Zone + 3-Month Trend */}
      <div className="analytics-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Green Cover by Zone (Estimate)</h2>
              <p className="card-subtitle">
                Estimated canopy area of alive trees ÷ zone area (capped at 100%)
              </p>
            </div>
            <span className="status-badge status-healthy">Estimate</span>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {zones_green_cover.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>No zones configured yet.</div>
            ) : (
              zones_green_cover.map((z) => (
                <div key={z.id} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ fontWeight: 600 }}>
                      {z.name}{' '}
                      <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>
                        ({z.alive_trees} alive · {z.estimated_canopy_sqm} / {z.area_sqm} m²)
                      </span>
                    </span>
                    <span className="mono" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      {z.green_cover_pct}%
                    </span>
                  </div>
                  <div className="progress-track" style={{ height: 10 }}>
                    <div
                      style={{
                        width: `${z.green_cover_pct}%`,
                        background: 'var(--accent)',
                        borderRadius: 'var(--radius-pill)',
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">3-Month Green Cover Trend (Estimate)</h2>
              <p className="card-subtitle">
                Estimated canopy % change across tracked zones over the last 3 months
              </p>
            </div>
            <span className="status-badge status-healthy">Estimate</span>
          </div>
          <div className="card-body">
            {green_cover_trend.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Not enough history yet.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, alignItems: 'end', height: 150, paddingTop: 12 }}>
                {green_cover_trend.map((pt) => {
                  const maxPct = Math.max(...green_cover_trend.map((x) => x.green_cover_pct), 1);
                  const barH = Math.max(10, Math.round((pt.green_cover_pct / maxPct) * 96));
                  return (
                    <div key={pt.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                      <span className="mono" style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                        {pt.green_cover_pct}%
                      </span>
                      <div
                        style={{
                          width: '100%',
                          maxWidth: 44,
                          height: barH,
                          background: 'var(--accent)',
                          borderRadius: '8px 8px 4px 4px',
                        }}
                        title={`${pt.alive_trees} alive trees (${pt.estimated_canopy_sqm} m²)`}
                      />
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', textAlign: 'center' }}>
                        {pt.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Overdue Alerts List */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Overdue Tree Alerts {org && isCoordinator ? `(${org.name})` : ''}
            </h2>
            <p className="card-subtitle">
              Trees with no status update for {overdue_days}+ days. Coordinators can reassign a zone to another caretaker.
            </p>
          </div>
          <span className="status-badge status-overdue">{orgOverdueTrees.length} overdue</span>
        </div>

        {reassignMsg && (
          <div className="alert alert-success" style={{ margin: '12px 20px 0' }}>
            <Icon name="check_circle" size={18} />
            <span>{reassignMsg}</span>
          </div>
        )}

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Tree ID</th>
                <th>Days Since Update</th>
                <th>Assigned Caretaker</th>
                {isCoordinator && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {orgOverdueTrees.length === 0 ? (
                <tr>
                  <td colSpan={isCoordinator ? 5 : 4} style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>
                    No overdue trees right now.
                  </td>
                </tr>
              ) : (
                orgOverdueTrees.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 500 }}>{t.zone_name || 'Default Zone'}</td>
                    <td className="mono" style={{ fontWeight: 600 }}>{t.tree_code}</td>
                    <td>
                      <span className="status-badge status-overdue">{t.days_since_update} days</span>
                    </td>
                    <td>{t.caretaker_name || 'Unassigned'}</td>
                    {isCoordinator && (
                      <td>
                        {reassignZoneId === t.zone_id ? (
                          <select
                            className="select"
                            style={{ height: 30, minWidth: 160 }}
                            defaultValue=""
                            onChange={(e) => handleReassignZone(t.zone_id, e.target.value)}
                          >
                            <option value="" disabled>Select caretaker...</option>
                            {caretakers.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-outlined"
                            style={{ height: 30, fontSize: 12 }}
                            onClick={() => setReassignZoneId(t.zone_id)}
                          >
                            <Icon name="swap_horiz" size={15} />
                            <span>Reassign Zone</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Card 3: Full-Width Recent Plantation Drives */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Plantation Drives</h2>
            <p className="card-subtitle">Latest GPS-tagged drives with health counts and survival percentages</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/map" className="btn btn-outlined" style={{ height: 32, fontSize: 12.5 }}>
              <Icon name="map" size={16} />
              <span>View on Map</span>
            </Link>
            <Link to="/trees" className="btn btn-tonal" style={{ height: 32, fontSize: 12.5 }}>
              <span>View All Trees</span>
              <Icon name="arrow_forward" size={16} />
            </Link>
          </div>
        </div>

        <div className="table-scroll" tabIndex={0} role="region" aria-label="Recent plantation drives">
          <table className="data-table">
            <thead>
              <tr>
                <th>Drive &amp; Site</th>
                <th>Organization</th>
                <th>GPS Location</th>
                <th>Planted Date</th>
                <th>Trees</th>
                <th>Status Breakdown</th>
                <th style={{ minWidth: 150 }}>Survival Rate</th>
              </tr>
            </thead>
            <tbody>
              {recent_drives.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 28 }}>
                    No plantation drives logged yet.
                  </td>
                </tr>
              ) : (
                recent_drives.map((drive) => {
                  const rate = drive.total_trees
                    ? Math.round((drive.alive_trees / drive.total_trees) * 100)
                    : 0;
                  return (
                    <tr key={drive.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{drive.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{drive.site_name}</div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{drive.organization_name}</td>
                      <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                        {Number(drive.latitude).toFixed(4)}, {Number(drive.longitude).toFixed(4)}
                      </td>
                      <td className="mono" style={{ color: 'var(--text-secondary)' }}>{drive.planted_date}</td>
                      <td style={{ fontWeight: 600 }}>{drive.total_trees}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                          <span style={{ color: 'var(--status-healthy-fg)', fontWeight: 500 }}>
                            {drive.healthy_count || 0} healthy
                          </span>
                          <span style={{ color: 'var(--status-care-fg)' }}>
                            {drive.needs_care_count || 0} care
                          </span>
                          <span style={{ color: 'var(--status-dead-fg)' }}>
                            {drive.dead_count || 0} dead
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div className="progress-track" style={{ flex: 1, height: 7 }}>
                            <div
                              style={{
                                width: `${rate}%`,
                                background: 'var(--accent)',
                                borderRadius: 'var(--radius-pill)',
                              }}
                            />
                          </div>
                          <span className="mono" style={{ fontWeight: 600, minWidth: 38, textAlign: 'right' }}>
                            {rate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
