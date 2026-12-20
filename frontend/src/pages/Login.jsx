import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import AuthShowcase from '../components/AuthShowcase';
import { IconEye, IconEyeOff, IconMoon, IconSun } from '../components/Icons';

/**
 * Login page: split-panel form that authenticates via useAuth().login()
 * and redirects to the feed on success.
 * @returns {JSX.Element}
 */
export default function Login() {
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  /** Updates a single form field by name and clears any stale error. */
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  /**
   * Submits the credentials to the API, surfacing failures inline.
   * On success AuthContext persists the session and redirects.
   * @param {Event} e - Form submit event.
   */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(form);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthShowcase />

      <div className="auth-form-panel">
        <div className="auth-card card">
          <div className="auth-theme-row">
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <IconSun size={16} /> : <IconMoon size={16} />}
            </button>
          </div>

          <div className="auth-mobile-brand">
            <div className="brand">
              <span className="brand-mark">C</span>
              <span className="brand-word">
                <span className="brand-name">Connectify</span>
                <span className="brand-tag">Social Feed</span>
              </span>
            </div>
          </div>

          <div className="auth-header">
            <h2>Welcome back</h2>
            <p>Log in to view the feed and share your next post.</p>
          </div>

          <form onSubmit={handleSubmit} className="auth-form">
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                name="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <div className="input-wrap input-with-toggle">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={handleChange}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <IconEyeOff size={17} /> : <IconEye size={17} />}
                </button>
              </div>
            </label>

            {error && (
              <div className="error-alert" role="alert">
                {error}
              </div>
            )}

            <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
              {loading ? 'Logging in…' : 'Log in'}
            </button>
          </form>

          <p className="auth-switch">
            Don&apos;t have an account? <Link to="/signup">Create one free</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
