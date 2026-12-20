import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  IconBookmarkHeart,
  IconClose,
  IconFlame,
  IconHome,
  IconLogOut,
  IconMoon,
  IconPlus,
  IconSearch,
  IconSparkles,
  IconSun,
  IconUser,
} from './Icons';







/**
 * App shell: top bar (brand, search, theme toggle, logout), left sidebar
 * (profile card + feed filters), main content area, right widgets, and the
 * mobile bottom navigation.
 * @param {{ children: any, activeTab: string, onTabChange: Function, search: string, onSearchChange: Function, onFocusComposer: Function, stats: object }} props
 */
export default function Layout({
  children,
  activeTab = 'all',
  onTabChange,
  search = '',
  onSearchChange,
  onFocusComposer,
  stats = { totalPosts: 0, totalLikes: 0, totalComments: 0, userPosts: 0, userLikesReceived: 0 },
}) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const initial = user?.username?.charAt(0).toUpperCase() || '?';

  const navItems = [
    { id: 'all', label: 'Home Feed', short: 'Feed', icon: IconHome, badge: stats.totalPosts },
    { id: 'popular', label: 'Popular', short: 'Popular', icon: IconFlame },
    { id: 'mine', label: 'My Posts', short: 'My Posts', icon: IconUser, badge: stats.userPosts },
    { id: 'liked', label: 'Liked by Me', short: 'Liked', icon: IconBookmarkHeart },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" to="/" onClick={() => onTabChange?.('all')}>
            <span className="brand-mark">C</span>
            <span className="brand-word">
              <span className="brand-name">Connectify</span>
              <span className="brand-tag">Social Feed</span>
            </span>
          </Link>

          <div className="topbar-search">
            <span className="topbar-search-icon">
              <IconSearch size={16} />
            </span>
            <input
              type="text"
              placeholder="Search posts or usernames…"
              value={search}
              onChange={(e) => onSearchChange?.(e.target.value)}
              aria-label="Search posts or usernames"
            />
            {search && (
              <button
                type="button"
                className="topbar-search-clear"
                onClick={() => onSearchChange?.('')}
                aria-label="Clear search"
              >
                <IconClose size={13} />
              </button>
            )}
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <IconSun size={18} /> : <IconMoon size={18} />}
            </button>

            <div className="user-pill">
              <span className="avatar avatar-sm" style={{ background: user?.avatarColor }}>
                {initial}
              </span>
              <span className="user-pill-name">{user?.username}</span>
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={logout}
              title="Log out"
              aria-label="Log out"
            >
              <IconLogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      <div className="layout-body">
        
        <aside className="sidebar-left">
          <div className="card profile-card">
            <div className="profile-banner" />
            <div className="profile-card-body">
              <div className="profile-avatar-wrap">
                <span className="avatar avatar-lg" style={{ background: user?.avatarColor }}>
                  {initial}
                </span>
              </div>
              <div className="profile-name">{user?.username}</div>
              <div className="profile-handle">{user?.email}</div>
              <div className="profile-stats">
                <div className="profile-stat">
                  <strong>{stats.userPosts}</strong>
                  <span>Posts</span>
                </div>
                <div className="profile-stat">
                  <strong>{stats.userLikesReceived}</strong>
                  <span>Likes</span>
                </div>
              </div>
            </div>
          </div>

          <nav className="card side-nav" aria-label="Feed filters">
            {navItems.map(({ id, label, icon: Icon, badge }) => (
              <button
                key={id}
                type="button"
                className={`side-link ${activeTab === id ? 'active' : ''}`}
                onClick={() => onTabChange?.(id)}
              >
                <Icon size={18} />
                <span>{label}</span>
                {typeof badge === 'number' && badge > 0 && (
                  <span className="side-link-badge">{badge}</span>
                )}
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="btn btn-primary btn-block btn-pill"
            onClick={onFocusComposer}
          >
            <IconPlus size={18} /> Create Post
          </button>
        </aside>

        
        <main className="main-content">{children}</main>

        
        <aside className="sidebar-right">
          <div className="card widget">
            <h3 className="widget-title">
              <span className="widget-title-icon">
                <IconSparkles size={17} />
              </span>
              Community Pulse
            </h3>
            <div className="community-grid">
              <div className="community-row">
                <span className="community-row-label">Total Posts</span>
                <span className="community-row-val">{stats.totalPosts}</span>
              </div>
              <div className="community-row">
                <span className="community-row-label">Total Likes</span>
                <span className="community-row-val">{stats.totalLikes}</span>
              </div>
              <div className="community-row">
                <span className="community-row-label">Total Comments</span>
                <span className="community-row-val">{stats.totalComments}</span>
              </div>
            </div>
          </div>

          <div className="card widget">
            <h3 className="widget-title">Quick Tips</h3>
            <ul className="tip-list">
              <li className="tip-item">
                <span className="tip-bullet" />
                <span>Post text, an uploaded image, an image URL, or both together.</span>
              </li>
              <li className="tip-item">
                <span className="tip-bullet" />
                <span>Press <strong>Ctrl / Cmd + Enter</strong> inside the composer to publish faster.</span>
              </li>
              <li className="tip-item">
                <span className="tip-bullet" />
                <span>Click any post&apos;s <strong>Liked by</strong> row to see every username who liked it.</span>
              </li>
            </ul>
          </div>

          <p className="sidebar-footer">
            Connectify · Built with React, Express &amp; MongoDB (2 collections).
          </p>
        </aside>
      </div>

      
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => onTabChange?.('all')}
        >
          <IconHome size={20} />
          <span>Feed</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'popular' ? 'active' : ''}`}
          onClick={() => onTabChange?.('popular')}
        >
          <IconFlame size={20} />
          <span>Popular</span>
        </button>

        <button
          type="button"
          className="bottom-nav-fab"
          onClick={onFocusComposer}
          aria-label="Create new post"
          title="Create new post"
        >
          <IconPlus size={22} />
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'mine' ? 'active' : ''}`}
          onClick={() => onTabChange?.('mine')}
        >
          <IconUser size={20} />
          <span>My Posts</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'liked' ? 'active' : ''}`}
          onClick={() => onTabChange?.('liked')}
        >
          <IconBookmarkHeart size={20} />
          <span>Liked</span>
        </button>
      </nav>
    </div>
  );
}
