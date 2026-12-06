import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import Icon from '../components/Icon';
import TreeMap from '../components/TreeMap';
import TreeDetailDrawer from '../components/TreeDetailDrawer';

export default function MapPage() {
  const [trees, setTrees] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTreeId, setSelectedTreeId] = useState(null);

  async function loadTrees() {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await apiRequest(`/trees${qs}`);
    setTrees(res.trees);
  }

  useEffect(() => {
    loadTrees();
  }, [statusFilter, search]);

  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="filter-bar">
        <div className="search-box">
          <Icon name="search" />
          <input
            type="search"
            className="input"
            placeholder="Search by Tree ID, species, site, or organization..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search trees on map"
          />
        </div>

        <div className="chip-group" role="group" aria-label="Filter by health status">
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

        <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginLeft: 'auto' }}>
          Showing <strong>{trees.length}</strong> GPS-tagged trees
        </span>
      </div>

      <TreeMap trees={trees} height="calc(100vh - 200px)" zoom={13} onSelectTree={setSelectedTreeId} />

      <TreeDetailDrawer
        treeId={selectedTreeId}
        onClose={() => setSelectedTreeId(null)}
        onUpdated={() => loadTrees()}
      />
    </div>
  );
}
