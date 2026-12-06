import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import TreeDetailDrawer from '../components/TreeDetailDrawer';

export default function TreesPage() {
  const [trees, setTrees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedTreeId, setSelectedTreeId] = useState(null);

  async function loadTrees() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest(`/trees${qs}`);
      setTrees(res.trees);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(loadTrees, 150);
    return () => clearTimeout(timer);
  }, [search, statusFilter]);

  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="card-header">
        <div>
          <h2 className="card-title">Unique Tree Registry</h2>
          <p className="card-subtitle">
            Every planted sapling receives a permanent Unique Tree ID. Click any row to inspect GPS history or update status.
          </p>
        </div>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          <strong>{trees.length}</strong> records
        </span>
      </div>

      <div className="filter-bar">
        <div className="search-box">
          <Icon name="search" />
          <input
            type="search"
            className="input"
            placeholder="Search by Tree ID (e.g. VS-2026-0004), species, site, or organization..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search tree registry"
          />
        </div>

        <div className="chip-group" role="group" aria-label="Filter trees by status">
          {[
            { value: 'all', label: 'All' },
            { value: 'healthy', label: 'Healthy', dot: 'var(--status-healthy-dot)' },
            { value: 'needs_care', label: 'Needs Care', dot: 'var(--status-care-dot)' },
            { value: 'dead', label: 'Dead', dot: 'var(--status-dead-dot)' },
            { value: 'overdue', label: 'Overdue', dot: '#6b7280' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`chip${statusFilter === opt.value ? ' active' : ''}`}
              onClick={() => setStatusFilter(opt.value)}
            >
              {opt.dot && <span className="status-dot" style={{ background: opt.dot }} />}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="table-scroll" tabIndex={0} role="region" aria-label="Unique tree registry table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Photo</th>
              <th>Unique Tree ID</th>
              <th>Species</th>
              <th>Site &amp; Drive</th>
              <th>GPS Location</th>
              <th>Organization</th>
              <th>Status</th>
              <th>Planted</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 32 }}>
                  Loading tree records...
                </td>
              </tr>
            ) : trees.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 32 }}>
                  No trees match your current search or filter.
                </td>
              </tr>
            ) : (
              trees.map((tree) => (
                <tr
                  key={tree.id}
                  className="clickable"
                  onClick={() => setSelectedTreeId(tree.id)}
                >
                  <td>
                    {tree.photo_url ? (
                      <img
                        src={tree.photo_url}
                        alt={tree.tree_code}
                        style={{
                          width: 40,
                          height: 40,
                          objectFit: 'cover',
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 8,
                          background: 'var(--bg-container)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <Icon name="park" size={18} />
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="mono" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      {tree.tree_code}
                    </span>
                  </td>
                  <td style={{ fontWeight: 500 }}>{tree.species}</td>
                  <td>
                    <div>{tree.zone_name ? `${tree.zone_name} · ${tree.site_name}` : tree.site_name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tree.drive_title}</div>
                  </td>
                  <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                    {tree.latitude}, {tree.longitude}
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{tree.organization_name}</td>
                  <td>
                    <StatusBadge status={tree.status} isOverdue={tree.is_overdue} />
                  </td>
                  <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                    {tree.planted_date}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <TreeDetailDrawer
        treeId={selectedTreeId}
        onClose={() => setSelectedTreeId(null)}
        onUpdated={() => loadTrees()}
      />
    </div>
  );
}
