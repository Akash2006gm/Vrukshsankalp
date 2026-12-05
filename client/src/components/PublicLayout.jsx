import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';

export default function PublicLayout({ children }) {
  const { org, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === '/';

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
    <div className="public-shell">
      <header className="public-header">
        <div className="public-header-inner">
          <Link to="/" className="public-brand">
            <div className="brand-mark">
              <Icon name="forest" filled size={20} />
            </div>
            <div className="brand-text">
              <span className="brand-title">VrukshSankalp</span>
              <span className="brand-sub">Green Cover Portal</span>
            </div>
          </Link>

          <div className="topbar-actions">
            {!isHome && (
              <Link to="/" className="btn btn-ghost" style={{ height: 34, fontSize: 13 }}>
                <Icon name="arrow_back" size={18} />
                <span>Back to Home</span>
              </Link>
            )}
            {org && (
              <>
                <div className="org-chip" title={`${org.name} (${org.type})`}>
                  <span className="org-avatar">{initials}</span>
                  <span>{org.name}</span>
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
            )}
          </div>
        </div>
      </header>

      <main className="public-main">{children}</main>
    </div>
  );
}
