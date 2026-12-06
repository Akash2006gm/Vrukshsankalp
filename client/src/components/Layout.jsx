import { useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';

const PAGE_TITLES = {
  '/dashboard': 'Overview',
  '/map': 'Green Cover Map',
  '/trees': 'Tree Registry',
  '/zones': 'Zones & Verification',
  '/caretaker': 'Caretaker Checklist',
};

export default function Layout({ children }) {
  const { org, user, isCoordinator, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const pageTitle = PAGE_TITLES[location.pathname] || 'Dashboard';

  const initials = org?.name
    ? org.name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
    : '';

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar${mobileOpen ? ' open' : ''}`} aria-label="Dashboard navigation">
        <Link to="/" className="sidebar-brand" title="Back to Home">
          <div className="brand-mark">
            <Icon name="forest" filled size={20} />
          </div>
          <div className="brand-text">
            <span className="brand-title">VrukshSankalp</span>
            <span className="brand-sub">Green Cover Portal</span>
          </div>
        </Link>

        <nav className="sidebar-nav" onClick={() => setMobileOpen(false)}>
          <div className="nav-section-label">Monitor</div>
          <NavLink to="/dashboard" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Icon name="dashboard" />
            <span>Overview</span>
          </NavLink>
          <NavLink to="/map" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Icon name="map" />
            <span>Green Cover Map</span>
          </NavLink>
          <NavLink to="/trees" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Icon name="park" />
            <span>Tree Registry</span>
          </NavLink>

          <div className="nav-section-label" style={{ marginTop: 14 }}>Field &amp; Care</div>
          <NavLink to="/caretaker" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Icon name="checklist" />
            <span>Caretaker Tasks</span>
          </NavLink>
          {(!org || isCoordinator) && (
            <NavLink to="/zones" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <Icon name="verified_user" />
              <span>Zones &amp; Verify</span>
            </NavLink>
          )}
        </nav>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              <Icon name={mobileOpen ? 'close' : 'menu'} />
            </button>
            <h1 className="page-title">{pageTitle}</h1>
          </div>

          <div className="topbar-actions">
            <Link to="/" className="btn btn-ghost" style={{ height: 34, fontSize: 13 }}>
              <Icon name="home" size={18} />
              <span>Home</span>
            </Link>
            {org ? (
              <>
                <div className="org-chip" title={`${org.name} (${user?.role || org.type})`}>
                  <span className="org-avatar">{initials}</span>
                  <span>{user?.name ? `${user.name} · ${user.role}` : org.name}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <Icon name="logout" size={19} />
                </button>
              </>
            ) : (
              <Link to="/auth" className="btn btn-primary">
                <Icon name="login" size={18} />
                <span>Organization Sign In</span>
              </Link>
            )}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
