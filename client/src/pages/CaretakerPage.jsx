import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import exifr from 'exifr';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';

// Mobile-friendly Caretaker field update screen:
// Shows assigned zones, "Due this week" checklist, and a 3-button + photo + submit form.
export default function CaretakerPage() {
  const { org, user, loading: authLoading } = useAuth();
  const fileInputRef = useRef(null);

  const [zones, setZones] = useState([]);
  const [dueTrees, setDueTrees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Selected tree for quick update
  const [selectedTree, setSelectedTree] = useState(null);
  const [status, setStatus] = useState('healthy');
  const [note, setNote] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [coords, setCoords] = useState({ lat: null, lng: null, source: '' });
  const [submitting, setSubmitting] = useState(false);

  async function loadChecklist() {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/zones/due-this-week');
      setZones(res.zones || []);
      setDueTrees(res.due_trees || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (org) {
      loadChecklist();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [org, authLoading]);

  function openTreeUpdate(tree) {
    setSelectedTree(tree);
    setStatus(tree.status === 'dead' ? 'needs_care' : tree.status);
    setNote('');
    setPhotoFile(null);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview('');
    setCoords({ lat: null, lng: null, source: '' });
    setError('');
    setSuccessMsg('');
  }

  async function handlePhotoPick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(URL.createObjectURL(file));
    setError('');

    // Try EXIF GPS from photo first, then fall back to browser geolocation
    try {
      const gps = await exifr.gps(file);
      if (gps && typeof gps.latitude === 'number' && typeof gps.longitude === 'number') {
        setCoords({
          lat: Number(gps.latitude.toFixed(6)),
          lng: Number(gps.longitude.toFixed(6)),
          source: 'Photo EXIF GPS',
        });
        return;
      }
    } catch {
      // Ignore EXIF read failures and try device GPS
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            source: 'Device GPS',
          });
        },
        () => {
          setCoords({ lat: null, lng: null, source: '' });
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedTree) return;
    if (!photoFile) {
      setError('Please take or upload a photo of the tree before submitting.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('status', status);
      formData.append('note', note);
      formData.append('photo', photoFile);
      if (coords.lat !== null && coords.lng !== null) {
        formData.append('latitude', String(coords.lat));
        formData.append('longitude', String(coords.lng));
      }

      await apiRequest(`/trees/${selectedTree.id}/status`, {
        method: 'PATCH',
        body: formData,
      });

      setSuccessMsg(`Update submitted for ${selectedTree.tree_code}. Coordinator can now verify it.`);
      setSelectedTree(null);
      setPhotoFile(null);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview('');
      await loadChecklist();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!authLoading && !org) {
    return (
      <div className="card" style={{ maxWidth: 520, margin: '24px auto' }}>
        <div className="card-body" style={{ textAlign: 'center', padding: 32 }}>
          <Icon name="engineering" size={36} />
          <h2 style={{ margin: '12px 0 6px', fontSize: 18 }}>Caretaker Sign In Required</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginBottom: 18 }}>
            Sign in with your caretaker account (e.g. <span className="mono">gardener@college.edu</span>) to view your
            assigned zones and submit photo-proof updates.
          </p>
          <Link to="/auth" className="btn btn-primary">
            <Icon name="login" size={18} />
            <span>Sign In</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 880, margin: '0 auto' }}>
      {error && (
        <div className="alert alert-error">
          <Icon name="error_outline" size={18} />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success">
          <Icon name="check_circle" size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Simple Mobile-Friendly Update Form when a tree is selected */}
      {selectedTree && (
        <div className="card" style={{ borderColor: 'var(--accent)' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Update {selectedTree.tree_code} · {selectedTree.species}
              </h2>
              <p className="card-subtitle">
                Zone: {selectedTree.zone_name} · Last updated {selectedTree.days_since_update} days ago
              </p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => setSelectedTree(null)}>
              <Icon name="close" size={18} />
              <span>Cancel</span>
            </button>
          </div>
          <div className="card-body">
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>1. Tap Current Tree Status</div>
                <div className="caretaker-status-grid">
                  <button
                    type="button"
                    className={`caretaker-status-btn${status === 'healthy' ? ' active-healthy' : ''}`}
                    onClick={() => setStatus('healthy')}
                  >
                    <Icon name="check_circle" size={26} />
                    <span>Healthy</span>
                  </button>
                  <button
                    type="button"
                    className={`caretaker-status-btn${status === 'needs_care' ? ' active-needs_care' : ''}`}
                    onClick={() => setStatus('needs_care')}
                  >
                    <Icon name="water_drop" size={26} />
                    <span>Needs Care</span>
                  </button>
                  <button
                    type="button"
                    className={`caretaker-status-btn${status === 'dead' ? ' active-dead' : ''}`}
                    onClick={() => setStatus('dead')}
                  >
                    <Icon name="dangerous" size={26} />
                    <span>Dead</span>
                  </button>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>2. Take or Attach Photo Proof *</div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={handlePhotoPick}
                />
                <button
                  type="button"
                  className="btn btn-outlined btn-lg"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Icon name="photo_camera" size={22} />
                  <span>{photoFile ? `Photo Selected: ${photoFile.name}` : 'Take / Choose Photo'}</span>
                </button>
                {photoPreview && (
                  <div style={{ marginTop: 10 }}>
                    <img
                      src={photoPreview}
                      alt="Preview"
                      style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 10 }}
                    />
                  </div>
                )}
                {coords.lat !== null && (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                    GPS captured ({coords.source}): <span className="mono">{coords.lat}, {coords.lng}</span>
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor="caretaker-note">3. Short Note (Optional)</label>
                <input
                  id="caretaker-note"
                  type="text"
                  className="input"
                  placeholder="e.g., Watered today, added tree guard"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting} style={{ justifyContent: 'center' }}>
                <Icon name="send" size={20} />
                <span>{submitting ? 'Submitting...' : 'Submit Photo Update'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Assigned Zones Strip */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">My Assigned Zones</h2>
            <p className="card-subtitle">
              Signed in as <strong>{user?.name || org?.name}</strong> ({user?.role || 'caretaker'})
            </p>
          </div>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong>{zones.length}</strong> zones
          </span>
        </div>
        <div className="card-body">
          {loading ? (
            <div style={{ color: 'var(--text-secondary)' }}>Loading assigned zones...</div>
          ) : zones.length === 0 ? (
            <div style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
              No zones are currently assigned to your account.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              {zones.map((z) => (
                <div
                  key={z.id}
                  style={{
                    padding: 14,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-default)',
                    background: 'var(--bg-subtle)',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 14.5 }}>{z.name}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {z.alive_trees} alive / {z.total_trees} total · Area {z.area_sqm} m²
                  </div>
                  <div style={{ fontSize: 12.5, marginTop: 6, color: z.overdue_trees > 0 ? '#b91c1c' : 'var(--accent)' }}>
                    {z.overdue_trees > 0 ? `${z.overdue_trees} overdue` : 'All up to date'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Due This Week Checklist */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Due This Week Checklist</h2>
            <p className="card-subtitle">
              Trees in your assigned zones with no update in 23+ days (30+ days = Overdue)
            </p>
          </div>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong>{dueTrees.length}</strong> due
          </span>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tree ID</th>
                <th>Species</th>
                <th>Zone</th>
                <th>Status</th>
                <th>Days Ago</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-secondary)' }}>
                    Loading checklist...
                  </td>
                </tr>
              ) : dueTrees.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-secondary)' }}>
                    Great job! No trees are due for an update this week.
                  </td>
                </tr>
              ) : (
                dueTrees.map((tree) => (
                  <tr key={tree.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {tree.tree_code}
                    </td>
                    <td>{tree.species}</td>
                    <td>{tree.zone_name}</td>
                    <td>
                      <StatusBadge status={tree.status} isOverdue={tree.is_overdue} />
                    </td>
                    <td className="mono">{tree.days_since_update}d</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ height: 32, fontSize: 12.5 }}
                        onClick={() => openTreeUpdate(tree)}
                      >
                        <Icon name="photo_camera" size={16} />
                        <span>Update</span>
                      </button>
                    </td>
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
