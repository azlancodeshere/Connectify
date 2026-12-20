import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Feed from './pages/Feed';

/** Full-page spinner shown while the auth session is being restored. */
function FullScreenLoader() {
  return (
    <div className="full-loader">
      <span className="spinner" aria-hidden="true" />
      <span>Loading Connectify…</span>
    </div>
  );
}


/**
 * Route wrapper that requires a signed-in user — redirects to /login otherwise.
 * @param {{ children: any }} props
 */
function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}


/**
 * Route wrapper for auth pages — already-signed-in users are redirected to /.
 * @param {{ children: any }} props
 */
function GuestRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return isAuthenticated ? <Navigate to="/" replace /> : children;
}

/**
 * App root: defines the three routes (feed, login, signup), guards them with
 * ProtectedRoute/GuestRoute, and sends unknown paths to the feed.
 * @returns {JSX.Element}
 */
export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Feed />
          </ProtectedRoute>
        }
      />
      <Route
        path="/login"
        element={
          <GuestRoute>
            <Login />
          </GuestRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <GuestRoute>
            <Signup />
          </GuestRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
