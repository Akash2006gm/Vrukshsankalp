import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';

// Coordinator/Admin management page:
// 1. Create zones & reassign caretakers
// 2. Create caretaker accounts
// 3. Review & verify submitted photo-proof updates
export default function ZonesPage() {
  const { org, isCoordinator, loading: authLoading } = useAuth();

  const [zones, setZones] = useState([]);
  const [caretakers, setCaretakers] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Create Zone form state
  const [zoneName, setZoneName] = useState('');
  const [areaSqm, setAreaSqm] = useState('1000');
  const [zoneCaretakerId, setZoneCaretakerId] = useState('');
  const [zoneSaving, setZoneSaving] = useState(false);
  const [zoneFeedback, setZoneFeedback] = useState({ type: '', text: '' });

  // Create Caretaker form state
  const [ctName, setCtName] = useState('');
  const [ctEmail, setCtEmail] = useState('');
  const [ctPassword, setCtPassword] = useState('');
  const [ctSaving, setCtSaving] = useState(false);
  const [ctFeedback, setCtFeedback] = useState({ type: '', text: '' });

  async function loadAll() {
    if (!org || !isCoordinator) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [zRes, cRes, uRes] = await Promise.all([
        apiRequest(`/zones?org_id=${org.id}`),
        apiRequest('/caretakers'),
        apiRequest('/updates?status=submitted'),
      ]);
      setZones(zRes.zones || []);
      setCaretakers(cRes.caretakers || []);
      setUpdates(uRes.updates || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!authLoading) loadAll();
  }, [org, isCoordinator, authLoading]);

  async function handleCreateZone(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setZoneFeedback({ type: '', text: '' });
    setZoneSaving(true);
    try {
      await apiRequest('/zones', {
        method: 'POST',
        body: JSON.stringify({
          name: zoneName,
          area_sqm: Number(areaSqm),
          caretaker_id: zoneCaretakerId ? Number(zoneCaretakerId) : null,
        }),
      });
      setZoneName('');
      setAreaSqm('1000');
      setZoneCaretakerId('');
      setZoneFeedback({ type: 'success', text: 'Zone created successfully.' });
      await loadAll();
    } catch (err) {
      setZoneFeedback({ type: 'error', text: err.message });
    } finally {
      setZoneSaving(false);
    }
  }

  async function handleReassign(zoneId, newCaretakerId) {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/zones/${zoneId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ caretaker_id: newCaretakerId ? Number(newCaretakerId) : null }),
      });
      setMessage('Zone caretaker reassigned.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateCaretaker(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setCtFeedback({ type: '', text: '' });
    setCtSaving(true);
    try {
      const res = await apiRequest('/caretakers', {
        method: 'POST',
        body: JSON.stringify({ name: ctName, email: ctEmail, password: ctPassword }),
      });
      setCtName('');
      setCtEmail('');
      setCtPassword('');
      setCtFeedback({
        type: 'success',
        text: `Caretaker "${res.caretaker.name}" (${res.caretaker.email}) created.`,
      });
      await loadAll();
    } catch (err) {
      setCtFeedback({ type: 'error', text: err.message });
    } finally {
      setCtSaving(false);
    }
  }

  async function handleVerifyUpdate(logId) {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/updates/${logId}/verify`, { method: 'PATCH' });
      setMessage('Status update verified.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!authLoading && (!org || !isCoordinator)) {
    return (
      <div className="card" style={{ maxWidth: 520, margin: '24px auto' }}>
        <div className="card-body" style={{ textAlign: 'center', padding: 32 }}>
          <Icon name="admin_panel_settings" size={36} />
          <h2 style={{ margin: '12px 0 6px', fontSize: 18 }}>Coordinator Access Required</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginBottom: 18 }}>
            Sign in with an organization coordinator account (e.g. <span className="mono">campus@college.edu</span>) to
            manage zones, assign caretakers, and verify photo updates.
          </p>
          <Link to="/auth" className="btn btn-primary">
            <Icon name="login" size={18} />
            <span>Organization Sign In</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {error && (
        <div className="alert alert-error">
          <Icon name="error_outline" size={18} />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="alert alert-success">
          <Icon name="check_circle" size={18} />
          <span>{message}</span>
        </div>
      )}

      {/* Unverified Photo-Proof Updates Queue */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Unverified Photo-Proof Updates</h2>
            <p className="card-subtitle">
              Caretaker submissions waiting for coordinator spot-check verification
            </p>
          </div>
          <span className="status-badge status-submitted">{updates.length} pending</span>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Photo</th>
                <th>Tree &amp; Zone</th>
                <th>Status</th>
                <th>Note &amp; GPS</th>
                <th>Submitted By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>
                    Loading updates...
                  </td>
                </tr>
              ) : updates.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>
                    All submitted updates have been verified.
                  </td>
                </tr>
              ) : (
                updates.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.photo_url ? (
                        <img
                          src={u.photo_url}
                          alt={u.tree_code}
                          style={{ width: 52, height: 40, objectFit: 'cover', borderRadius: 6 }}
                        />
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>No photo</span>
                      )}
                    </td>
                    <td>
                      <div className="mono" style={{ fontWeight: 600 }}>{u.tree_code}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {u.species} · {u.zone_name || u.site_name}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={u.new_status} />
                    </td>
                    <td>
                      <div style={{ fontSize: 13 }}>{u.note || '—'}</div>
                      {u.latitude != null && u.longitude != null && (
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {u.latitude}, {u.longitude}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{u.updated_by_name || 'Caretaker'}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{u.created_at}</div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ height: 32, fontSize: 12.5 }}
                        onClick={() => handleVerifyUpdate(u.id)}
                      >
                        <Icon name="verified" size={16} />
                        <span>Verify</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Zones Table with Reassign Caretaker */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Zones &amp; Assigned Caretakers</h2>
            <p className="card-subtitle">Reassign a zone to another caretaker anytime if updates are overdue</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Area (m²)</th>
                <th>Alive / Total</th>
                <th>Est. Green Cover</th>
                <th>Overdue</th>
                <th>Assigned Caretaker</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.id}>
                  <td style={{ fontWeight: 600 }}>{z.name}</td>
                  <td className="mono">{z.area_sqm} m²</td>
                  <td>
                    {z.alive_trees} / {z.total_trees}
                  </td>
                  <td>
                    <strong>{z.green_cover_pct}%</strong>{' '}
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>({z.estimated_canopy_sqm} m²)</span>
                  </td>
                  <td>
                    {z.overdue_trees > 0 ? (
                      <span className="status-badge status-overdue">{z.overdue_trees} overdue</span>
                    ) : (
                      <span style={{ fontSize: 12.5, color: 'var(--accent)' }}>On track</span>
                    )}
                  </td>
                  <td>
                    <select
                      className="select"
                      style={{ minWidth: 180, height: 34 }}
                      value={z.caretaker_id || ''}
                      onChange={(e) => handleReassign(z.id, e.target.value)}
                      aria-label={`Assign caretaker for ${z.name}`}
                    >
                      <option value="">Unassigned</option>
                      {caretakers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Zone + Create Caretaker Forms */}
      <div className="analytics-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Create New Zone</h2>
          </div>
          <div className="card-body">
            <form onSubmit={handleCreateZone} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {zoneFeedback.text && (
                <div className={`alert ${zoneFeedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
                  <Icon name={zoneFeedback.type === 'error' ? 'error_outline' : 'check_circle'} size={18} />
                  <span>{zoneFeedback.text}</span>
                </div>
              )}
              <div className="field">
                <label htmlFor="zone-name">Zone Name</label>
                <input
                  id="zone-name"
                  type="text"
                  className="input"
                  placeholder="e.g. Library Lawn"
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="zone-area">Approximate Area (sq m)</label>
                <input
                  id="zone-area"
                  type="number"
                  min="1"
                  className="input"
                  value={areaSqm}
                  onChange={(e) => setAreaSqm(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="zone-ct">Assign Caretaker</label>
                <select
                  id="zone-ct"
                  className="select"
                  value={zoneCaretakerId}
                  onChange={(e) => setZoneCaretakerId(e.target.value)}
                >
                  <option value="">Select caretaker (optional)</option>
                  {caretakers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" disabled={zoneSaving}>
                <Icon name="add_location" size={18} />
                <span>{zoneSaving ? 'Creating...' : 'Create Zone'}</span>
              </button>
            </form>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Create Caretaker Account</h2>
          </div>
          <div className="card-body">
            <form onSubmit={handleCreateCaretaker} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {ctFeedback.text && (
                <div className={`alert ${ctFeedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
                  <Icon name={ctFeedback.type === 'error' ? 'error_outline' : 'check_circle'} size={18} />
                  <span>{ctFeedback.text}</span>
                </div>
              )}
              <div className="field">
                <label htmlFor="ct-name">Full Name</label>
                <input
                  id="ct-name"
                  type="text"
                  className="input"
                  placeholder="e.g. Suresh Mali"
                  value={ctName}
                  onChange={(e) => setCtName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="ct-email">Email</label>
                <input
                  id="ct-email"
                  type="email"
                  className="input"
                  placeholder="suresh@college.edu"
                  value={ctEmail}
                  onChange={(e) => setCtEmail(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="ct-pass">Temporary Password</label>
                <input
                  id="ct-pass"
                  type="password"
                  minLength={6}
                  className="input"
                  placeholder="At least 6 characters"
                  value={ctPassword}
                  onChange={(e) => setCtPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={ctSaving}>
                <Icon name="person_add" size={18} />
                <span>{ctSaving ? 'Creating...' : 'Create Caretaker'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Caretakers List */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Registered Caretakers</h2>
            <p className="card-subtitle">Caretaker accounts in {org?.name}</p>
          </div>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong>{caretakers.length}</strong> caretakers
          </span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Assigned Zones</th>
              </tr>
            </thead>
            <tbody>
              {caretakers.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)' }}>
                    No caretakers created yet.
                  </td>
                </tr>
              ) : (
                caretakers.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td className="mono">{c.email}</td>
                    <td style={{ textTransform: 'capitalize' }}>{c.role}</td>
                    <td>{c.assigned_zones}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
