import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';

export default function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState('College Club');
  const [coordinatorName, setCoordinatorName] = useState('');
  const [city, setCity] = useState('Vijayapura');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let result;
      if (mode === 'login') {
        result = await login(email, password);
      } else {
        result = await register({
          name,
          type,
          coordinator_name: coordinatorName,
          email,
          password,
          city,
        });
      }
      navigate(result?.user?.role === 'caretaker' ? '/caretaker' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <div className="brand-mark" style={{ width: 38, height: 38 }}>
            <Icon name="forest" filled size={22} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
              {mode === 'login' ? 'Organization Sign In' : 'Register Organization'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {mode === 'login'
                ? 'Sign in to log plantation drives and update tree statuses'
                : 'Create an account for your college club, NGO, or community'}
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            padding: 4,
            borderRadius: 'var(--radius-pill)',
            background: 'var(--bg-container)',
            marginBottom: 20,
          }}
        >
          <button
            type="button"
            className="btn"
            style={{
              height: 32,
              background: mode === 'login' ? 'var(--bg-canvas)' : 'transparent',
              color: mode === 'login' ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: mode === 'login' ? 'var(--shadow-xs)' : 'none',
            }}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className="btn"
            style={{
              height: 32,
              background: mode === 'register' ? 'var(--bg-canvas)' : 'transparent',
              color: mode === 'register' ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: mode === 'register' ? 'var(--shadow-xs)' : 'none',
            }}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 16 }}>
            <Icon name="error_outline" size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'register' && (
            <>
              <div className="field">
                <label htmlFor="org-name">Organization / Community Name</label>
                <input
                  id="org-name"
                  className="input"
                  required
                  placeholder="e.g., BLDEA Green Warriors"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="org-type">Category</label>
                  <select id="org-type" className="select" value={type} onChange={(e) => setType(e.target.value)}>
                    <option value="College Club">College Club</option>
                    <option value="NGO">NGO</option>
                    <option value="Community Group">Community Group</option>
                    <option value="Municipal Body">Municipal Body</option>
                    <option value="Corporate CSR">Corporate CSR</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="org-city">City</label>
                  <input
                    id="org-city"
                    className="input"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="org-coord">Coordinator Name</label>
                <input
                  id="org-coord"
                  className="input"
                  required
                  placeholder="e.g., Akash Kulkarni"
                  value={coordinatorName}
                  onChange={(e) => setCoordinatorName(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email Address</label>
            <input
              id="auth-email"
              type="email"
              className="input"
              required
              autoComplete="email"
              placeholder="name@organization.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              className="input"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ marginTop: 4 }} disabled={loading}>
            <span>{loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Organization Account'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
