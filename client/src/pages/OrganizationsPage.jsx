import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import Icon from '../components/Icon';

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/organizations')
      .then((res) => setOrgs(res.organizations))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="card-header">
        <div>
          <h2 className="card-title">Registered Communities &amp; Organizations</h2>
          <p className="card-subtitle">
            Colleges, NGOs, and civic groups actively planting and monitoring green cover
          </p>
        </div>
        <Link to="/auth" className="btn btn-tonal" style={{ height: 34, fontSize: 13 }}>
          <Icon name="person_add" size={17} />
          <span>Register Organization</span>
        </Link>
      </div>

      <div className="table-scroll" tabIndex={0} role="region" aria-label="Registered organizations table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Organization</th>
              <th>Type</th>
              <th>Coordinator</th>
              <th>Drives</th>
              <th>Trees Planted</th>
              <th>Alive / Dead</th>
              <th style={{ minWidth: 160 }}>Survival Rate</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 32 }}>
                  Loading organizations...
                </td>
              </tr>
            ) : orgs.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 32 }}>
                  No organizations registered yet.
                </td>
              </tr>
            ) : (
              orgs.map((o) => (
                <tr key={o.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{o.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{o.city}</div>
                  </td>
                  <td>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 10px',
                        borderRadius: 'var(--radius-pill)',
                        background: 'var(--bg-container)',
                        color: 'var(--text-secondary)',
                        fontSize: 12,
                        fontWeight: 500,
                      }}
                    >
                      {o.type}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{o.coordinator_name}</td>
                  <td style={{ fontWeight: 500 }}>{o.total_drives}</td>
                  <td style={{ fontWeight: 600 }}>{o.total_trees}</td>
                  <td>
                    <span style={{ color: 'var(--status-healthy-fg)', fontWeight: 500 }}>{o.alive_count} alive</span>
                    <span style={{ color: 'var(--text-muted)' }}> · </span>
                    <span style={{ color: 'var(--status-dead-fg)' }}>{o.dead_count} dead</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div className="progress-track" style={{ flex: 1, height: 7 }}>
                        <div
                          style={{
                            width: `${o.survival_rate}%`,
                            background: 'var(--accent)',
                            borderRadius: 'var(--radius-pill)',
                          }}
                        />
                      </div>
                      <span className="mono" style={{ fontWeight: 600, minWidth: 44, textAlign: 'right' }}>
                        {o.survival_rate}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
