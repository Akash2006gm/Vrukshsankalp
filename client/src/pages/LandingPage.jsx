import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import Icon from '../components/Icon';

export default function LandingPage() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    apiRequest('/stats/overview')
      .then((res) => setSummary(res.summary))
      .catch(() => {});
  }, []);

  return (
    <div className="landing-container">
      {/* Hero Section */}
      <section className="hero-section">
        <div className="hero-badge">
          <Icon name="eco" size={16} />
          <span>Community Tree Plantation &amp; Green Cover Monitor</span>
        </div>

        <h1 className="hero-title">
          Track every planted tree from GPS pin to survival.
        </h1>

        <p className="hero-subtitle">
          A clean portal for communities and organizations to record plantation drives, assign a Unique Tree ID to
          every sapling, and monitor live survival rates across locations.
        </p>

        <div className="hero-actions">
          <Link to="/dashboard" className="btn btn-primary btn-lg">
            <Icon name="dashboard" size={19} />
            <span>Enter Dashboard</span>
          </Link>
          <Link to="/log" className="btn btn-outlined btn-lg">
            <Icon name="add_location_alt" size={19} />
            <span>Log Plantation Drive</span>
          </Link>
        </div>

        {/* Live Snapshot Strip */}
        <div className="landing-stats-row">
          <div className="landing-stat-card">
            <span className="landing-stat-value">{summary ? summary.total_trees : '—'}</span>
            <span className="landing-stat-label">Trees Tracked</span>
          </div>
          <div className="landing-stat-card">
            <span className="landing-stat-value">{summary ? `${summary.survival_rate}%` : '—'}</span>
            <span className="landing-stat-label">Overall Survival Rate</span>
          </div>
          <div className="landing-stat-card">
            <span className="landing-stat-value">{summary ? summary.total_organizations : '—'}</span>
            <span className="landing-stat-label">Active Organizations</span>
          </div>
          <div className="landing-stat-card">
            <span className="landing-stat-value">{summary ? summary.unique_species : '—'}</span>
            <span className="landing-stat-label">Species Varieties</span>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="landing-section">
        <div className="section-head">
          <h2>How VrukshSankalp works</h2>
          <p>Simple, verifiable monitoring in three clear steps</p>
        </div>

        <div className="steps-grid">
          <div className="feature-card">
            <div className="feature-icon">
              <Icon name="pin_drop" size={22} />
            </div>
            <h3>1. Pin GPS &amp; Log Drive</h3>
            <p>
              Organizations pick the exact plantation location on the map, add tree varieties and counts, and submit the drive.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">
              <Icon name="qr_code_2" size={22} />
            </div>
            <h3>2. Auto Unique Tree IDs</h3>
            <p>
              Every single sapling is issued a permanent Unique Tree ID (e.g. <span className="mono">VS-2026-0001</span>)
              linked to its species and coordinates.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">
              <Icon name="monitoring" size={22} />
            </div>
            <h3>3. Update &amp; Monitor Status</h3>
            <p>
              Mark any tree as Healthy, Needs Care, or Dead with inspection notes—live survival percentages update
              immediately across the dashboard.
            </p>
          </div>
        </div>
      </section>

      {/* Community & Organization Actions */}
      <section className="landing-section">
        <div className="section-head">
          <h2>For Communities &amp; Organizations</h2>
          <p>Register your group, record new plantations, or browse participating organizations</p>
        </div>

        <div className="community-grid">
          <div className="card action-card">
            <div className="action-card-top">
              <div className="feature-icon">
                <Icon name="add_location_alt" size={22} />
              </div>
              <div>
                <h3>Log a Plantation Drive</h3>
                <p>Sign in with your organization account to tag a GPS site and generate Unique Tree IDs.</p>
              </div>
            </div>
            <div className="action-card-links">
              <Link to="/log" className="btn btn-tonal">
                <Icon name="add" size={18} />
                <span>Log Plantation</span>
              </Link>
              <Link to="/auth" className="btn btn-ghost">
                <span>Register / Sign In</span>
              </Link>
            </div>
          </div>

          <div className="card action-card">
            <div className="action-card-top">
              <div className="feature-icon">
                <Icon name="groups" size={22} />
              </div>
              <div>
                <h3>Participating Organizations</h3>
                <p>View all registered colleges, NGOs, and civic groups along with their trees planted and survival rates.</p>
              </div>
            </div>
            <div className="action-card-links">
              <Link to="/organizations" className="btn btn-outlined">
                <Icon name="groups" size={18} />
                <span>View Organizations</span>
              </Link>
              <Link to="/dashboard" className="btn btn-ghost">
                <span>Open Monitor Dashboard</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
