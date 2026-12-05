import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';
import StatusBadge from './StatusBadge';

export default function TreeDetailDrawer({ treeId, onClose, onUpdated }) {
  const { org } = useAuth();
  const dialogRef = useRef(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [newStatus, setNewStatus] = useState('healthy');
  const [note, setNote] = useState('');
  const [updatePhoto, setUpdatePhoto] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (treeId) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setLoading(true);
      setError('');
      setSaveMessage('');
      apiRequest(`/trees/${treeId}`)
        .then((res) => {
          setData(res);
          setNewStatus(res.tree.status);
          setNote('');
          setUpdatePhoto(null);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    } else if (dialog.open) {
      dialog.close();
    }
  }, [treeId]);

  // Light-dismiss fallback for browsers without native dialog closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  async function handleStatusSubmit(e) {
    e.preventDefault();
    if (!data?.tree) return;
    setSaving(true);
    setError('');
    setSaveMessage('');
    try {
      const formData = new FormData();
      formData.append('status', newStatus);
      formData.append('note', note);
      if (updatePhoto) {
        formData.append('photo', updatePhoto);
      }

      const res = await apiRequest(`/trees/${data.tree.id}/status`, {
        method: 'PATCH',
        body: formData,
      });
      setData(res);
      setNote('');
      setUpdatePhoto(null);
      setSaveMessage('Status updated and recorded in timeline.');
      if (onUpdated) onUpdated(res.tree);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const tree = data?.tree;
  const history = data?.history || [];
  const canEdit = Boolean(org && tree && org.id === tree.organization_id);

  return (
    <dialog
      ref={dialogRef}
      className="tree-drawer"
      aria-labelledby="drawer-tree-title"
      closedby="any"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      <div className="drawer-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 id="drawer-tree-title" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>
              {tree ? tree.tree_code : 'Tree Record'}
            </h1>
            {tree && <StatusBadge status={tree.status} />}
          </div>
          {tree && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
              {tree.species} · {tree.site_name}
            </div>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close tree details"
        >
          <Icon name="close" />
        </button>
      </div>

      <div className="drawer-body">
        {loading && <div style={{ color: 'var(--text-secondary)' }}>Loading tree record...</div>}

        {error && (
          <div className="alert alert-error">
            <Icon name="error_outline" size={18} />
            <span>{error}</span>
          </div>
        )}

        {tree && !loading && (
          <>
            {tree.photo_url && (
              <div
                style={{
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid var(--border-default)',
                }}
              >
                <img
                  src={tree.photo_url}
                  alt={`${tree.species} (${tree.tree_code})`}
                  style={{ width: '100%', maxHeight: 220, objectFit: 'cover', display: 'block' }}
                />
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
                padding: 14,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Unique Tree ID</div>
                <div className="mono" style={{ fontWeight: 600, marginTop: 2 }}>{tree.tree_code}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Species / Variety</div>
                <div style={{ fontWeight: 500, marginTop: 2 }}>{tree.species}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>GPS Coordinates</div>
                <div className="mono" style={{ marginTop: 2 }}>
                  {tree.latitude}, {tree.longitude}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Planted Date</div>
                <div style={{ marginTop: 2 }}>{tree.planted_date}</div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Planted By</div>
                <div style={{ fontWeight: 500, marginTop: 2 }}>
                  {tree.organization_name}{' '}
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>({tree.organization_type})</span>
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Plantation Drive</div>
                <div style={{ marginTop: 2 }}>
                  {tree.drive_title} — {tree.site_name}
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Update Tree Health Status</h2>
              </div>
              <div className="card-body">
                {canEdit ? (
                  <form onSubmit={handleStatusSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {saveMessage && (
                      <div className="alert alert-success">
                        <Icon name="check_circle" size={18} />
                        <span>{saveMessage}</span>
                      </div>
                    )}
                    <div className="field">
                      <label htmlFor="tree-status-select">Current Status</label>
                      <select
                        id="tree-status-select"
                        className="select"
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value)}
                      >
                        <option value="healthy">Healthy — Growing normally</option>
                        <option value="needs_care">Needs Care — Requires watering / guard / attention</option>
                        <option value="dead">Dead — Did not survive</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="tree-status-note">Inspection Note</label>
                      <textarea
                        id="tree-status-note"
                        className="textarea"
                        placeholder="e.g., Watered and added mulch, or damaged due to heat"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="tree-update-photo">Updated Photo (Optional)</label>
                      <input
                        id="tree-update-photo"
                        type="file"
                        accept="image/*"
                        className="input"
                        style={{ paddingTop: 6 }}
                        onChange={(e) => setUpdatePhoto(e.target.files?.[0] || null)}
                      />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                      <Icon name="save" size={18} />
                      <span>{saving ? 'Saving...' : 'Save Status Update'}</span>
                    </button>
                  </form>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {org ? (
                      <>
                        This tree was planted by <strong>{tree.organization_name}</strong>. Only the owning organization
                        can update its status.
                      </>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <span>Sign in as <strong>{tree.organization_name}</strong> to update this tree&apos;s status.</span>
                        <Link to="/auth" className="btn btn-outlined" style={{ alignSelf: 'flex-start' }}>
                          <Icon name="login" size={18} />
                          <span>Organization Sign In</span>
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div>
              <h2 className="card-title" style={{ marginBottom: 12 }}>Status History</h2>
              <div className="timeline">
                {history.map((item) => (
                  <div key={item.id} className="timeline-item">
                    <div
                      className="timeline-dot"
                      style={{
                        background:
                          item.new_status === 'healthy'
                            ? 'var(--status-healthy-dot)'
                            : item.new_status === 'needs_care'
                            ? 'var(--status-care-dot)'
                            : 'var(--status-dead-dot)',
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <StatusBadge status={item.new_status} />
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {item.created_at}
                        </span>
                      </div>
                      {item.note && (
                        <div style={{ fontSize: 13, color: 'var(--text-primary)', marginTop: 4 }}>
                          {item.note}
                        </div>
                      )}
                      {item.photo_url && (
                        <img
                          src={item.photo_url}
                          alt="Inspection snapshot"
                          style={{
                            width: 120,
                            height: 84,
                            objectFit: 'cover',
                            borderRadius: 8,
                            border: '1px solid var(--border-subtle)',
                            marginTop: 6,
                            display: 'block',
                          }}
                        />
                      )}
                      {item.updated_by_org_name && (
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                          Logged by {item.updated_by_org_name}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
