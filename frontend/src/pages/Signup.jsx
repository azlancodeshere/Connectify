import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import AuthShowcase from '../components/AuthShowcase';
import { IconEye, IconEyeOff, IconMoon, IconSun } from '../components/Icons';

/**
 * Signup page: validates username/password rules client-side, then creates
 * the account via useAuth().signup() and lands on the feed.
 * @returns {JSX.Element}
 */
export default function Signup() {
  const { signup } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  /** Updates a single form field by name and clears any stale error. */
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  /**
   * Client-side validation (username length/charset, password length), then
   * account creation. Errors render inline; success persists the session.
   * @param {Event} e - Form submit event.
   */
  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = form.username.trim();
    if (cleanName.length < 3 || cleanName.length > 30) {
      setError('Username must be between 3 and 30 characters.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(cleanName)) {
      setError('Username can only contain letters, numbers, dots, underscores, or hyphens.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      await signup({ ...form, username: cleanName });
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
            <h2>Create your account</h2>
            <p>Join Connectify and start posting in seconds.</p>
          </div>

          <form onSubmit={handleSubmit} className="auth-form">
            <label className="field">
              <span>Username</span>
              <input
                type="text"
                name="username"
                placeholder="e.g. alex_dev"
                value={form.username}
                onChange={handleChange}
                autoComplete="username"
                minLength={3}
                maxLength={30}
                required
              />
              <span className="field-hint">3–30 chars: letters, numbers, . _ or -</span>
            </label>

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
                  placeholder="At least 6 characters"
                  value={form.password}
                  onChange={handleChange}
                  autoComplete="new-password"
                  minLength={6}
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
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Log in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
