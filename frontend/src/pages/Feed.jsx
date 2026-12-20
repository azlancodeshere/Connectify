import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout';
import CreatePost from '../components/CreatePost';
import PostCard from '../components/PostCard';
import PostSkeleton from '../components/PostSkeleton';
import {
  IconClose,
  IconFlame,
  IconHome,
  IconSearch,
  IconSparkles,
  IconUser,
} from '../components/Icons';

const PAGE_SIZE = 6;
const FEED_CACHE_KEY = 'connectify_feed_cache_v1';

const EMPTY_STATS = {
  totalPosts: 0,
  totalLikes: 0,
  totalComments: 0,
  userPosts: 0,
  userLikesReceived: 0,
};

const TAB_CONFIG = {
  all: { filter: 'all', sort: 'latest', emptyTitle: 'No posts yet', emptyText: 'Be the first to share an update or photo with the community!' },
  popular: { filter: 'all', sort: 'popular', emptyTitle: 'No popular posts yet', emptyText: 'Like posts you enjoy to surface them here.' },
  mine: { filter: 'mine', sort: 'latest', emptyTitle: 'You haven’t posted yet', emptyText: 'Use the composer above to publish your first post!' },
  liked: { filter: 'liked', sort: 'latest', emptyTitle: 'No liked posts yet', emptyText: 'Posts you like will show up in this collection.' },
};

/**
 * Reads the cached first-page feed for instant paint on reload.
 * @param {string} [userId] - Cache is per-user; guests (undefined) are ignored.
 * @returns {{ posts: object[], total: number, hasMore: boolean, stats: object }|null}
 */
function readFeedCache(userId) {
  try {
    const raw = localStorage.getItem(FEED_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.userId !== userId || !Array.isArray(parsed.posts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Persists the first page of the default feed to localStorage for instant
 * reloads. Silently ignores quota errors.
 * @param {string} [userId]
 * @param {{ posts: object[], total: number, hasMore: boolean, stats: object }} payload
 */
function writeFeedCache(userId, payload) {
  try {
    localStorage.setItem(
      FEED_CACHE_KEY,
      JSON.stringify({ userId, ...payload, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors.
  }
}

/**
 * Main feed page: composes posts, applies debounced search, switches between
 * All/Popular/My/Liked tabs, and paginates with "Load more". Keeps an
 * in-memory + localStorage cache for instant reloads and updates stats
 * optimistically on create/update/delete.
 * @returns {JSX.Element}
 */
export default function Feed() {
  const { user } = useAuth();
  const composerInputRef = useRef(null);
  const initialCache = useRef(readFeedCache(user?.id));
  const postsRef = useRef(initialCache.current?.posts || []);
  const requestIdRef = useRef(0);

  const [posts, setPosts] = useState(() => initialCache.current?.posts || []);
  const [activeTab, setActiveTab] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(() => initialCache.current?.total || 0);
  const [hasMore, setHasMore] = useState(() => Boolean(initialCache.current?.hasMore));
  const [stats, setStats] = useState(() => initialCache.current?.stats || EMPTY_STATS);
  const [loading, setLoading] = useState(() => !initialCache.current?.posts?.length);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  // Debounce search input so we don't spam the API while typing.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  /**
   * Fetches one page of the feed for the given tab/search.
   * Shows skeleton, stale-while-revalidate, or load-more states as appropriate,
   * ignores out-of-order responses, and caches page 1 of the default tab.
   * @param {number} targetPage - 1-based page to load.
   * @param {boolean} append - Append to the list (load more) instead of replacing.
   * @param {'all'|'popular'|'mine'|'liked'} tab
   * @param {string} searchQuery - Already-debounced search text.
   */
  const loadFeed = useCallback(
    async (targetPage, append, tab, searchQuery) => {
      const reqId = ++requestIdRef.current;
      const cfg = TAB_CONFIG[tab] || TAB_CONFIG.all;
      const hasExistingPosts = postsRef.current.length > 0;

      if (append) {
        setLoadingMore(true);
      } else if (tab === 'all' && !searchQuery && hasExistingPosts) {
        // Stale-while-revalidate: keep cached posts visible while refreshing quietly.
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      try {
        const data = await api.getFeed({
          page: targetPage,
          limit: PAGE_SIZE,
          filter: cfg.filter,
          sort: cfg.sort,
          search: searchQuery,
        });

        // Ignore stale responses if the user switched tabs or typed again mid-request.
        if (reqId !== requestIdRef.current) return;

        setPosts((prev) => {
          const merged = append ? [...prev, ...data.posts] : data.posts;
          // Deduplicate by id in case new posts arrived between pages.
          return merged.filter((p, i) => merged.findIndex((x) => x.id === p.id) === i);
        });
        setPage(targetPage);
        setTotal(data.total ?? data.posts.length);
        setHasMore(Boolean(data.hasMore));
        if (data.stats) setStats(data.stats);

        // Cache first page of the default feed for instant reloads.
        if (targetPage === 1 && !append && tab === 'all' && !searchQuery) {
          writeFeedCache(user?.id, {
            posts: data.posts,
            total: data.total ?? data.posts.length,
            hasMore: Boolean(data.hasMore),
            stats: data.stats || EMPTY_STATS,
          });
        }
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setError(err.message);
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [user?.id]
  );

  useEffect(() => {
    loadFeed(1, false, activeTab, debouncedSearch);
  }, [activeTab, debouncedSearch, loadFeed]);

  /** Scrolls to and focuses the create-post composer (sidebar/mobile buttons). */
  const handleFocusComposer = () => {
    if (composerInputRef.current) {
      composerInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => composerInputRef.current?.focus(), 220);
    }
  };

  /**
   * Called by CreatePost after a successful publish: bumps stats, prepends the
   * post to the current view (or switches to the All tab when it wouldn't show).
   * @param {object} newPost
   */
  const handleCreated = (newPost) => {
    const nextStats = {
      ...stats,
      totalPosts: stats.totalPosts + 1,
      userPosts: stats.userPosts + 1,
    };
    setStats(nextStats);

    if (activeTab === 'all' || activeTab === 'mine' || (activeTab === 'popular' && !debouncedSearch)) {
      if (!debouncedSearch) {
        const nextPosts = [newPost, ...posts];
        setPosts(nextPosts);
        setTotal((prev) => prev + 1);
        if (activeTab === 'all') {
          writeFeedCache(user?.id, {
            posts: nextPosts.slice(0, PAGE_SIZE),
            total: total + 1,
            hasMore,
            stats: nextStats,
          });
        }
      } else {
        loadFeed(1, false, activeTab, debouncedSearch);
      }
    } else {
      setActiveTab('all');
      setSearchInput('');
    }
  };

  /**
   * Applies an updated post (from like/comment) into the list, adjusting the
   * community/personal stats by the like and comment deltas.
   * @param {object} updatedPost
   */
  const handlePostUpdated = useCallback(
    (updatedPost) => {
      setPosts((prev) => {
        const previous = prev.find((p) => p.id === updatedPost.id);
        let nextStats = stats;
        if (previous) {
          const likeDiff = (updatedPost.likes?.length || 0) - (previous.likes?.length || 0);
          const commentDiff = (updatedPost.comments?.length || 0) - (previous.comments?.length || 0);
          const isMine = previous.author === user?.id || previous.authorName === user?.username;

          if (likeDiff !== 0 || commentDiff !== 0) {
            nextStats = {
              ...stats,
              totalLikes: Math.max(0, stats.totalLikes + likeDiff),
              totalComments: Math.max(0, stats.totalComments + commentDiff),
              userLikesReceived: isMine
                ? Math.max(0, stats.userLikesReceived + likeDiff)
                : stats.userLikesReceived,
            };
            setStats(nextStats);
          }
        }
        const nextPosts = prev.map((p) => (p.id === updatedPost.id ? updatedPost : p));
        if (activeTab === 'all' && !debouncedSearch) {
          writeFeedCache(user?.id, {
            posts: nextPosts.slice(0, PAGE_SIZE),
            total,
            hasMore,
            stats: nextStats,
          });
        }
        return nextPosts;
      });
    },
    [activeTab, debouncedSearch, hasMore, stats, total, user]
  );

  /**
   * Removes a deleted post from the list and subtracts its likes/comments
   * from the stats so the sidebar stays accurate.
   * @param {string} id - Deleted post id.
   */
  const handleDeleted = useCallback(
    (id) => {
      setPosts((prev) => {
        const target = prev.find((p) => p.id === id);
        let nextStats = stats;
        if (target) {
          const likeCount = target.likes?.length || 0;
          const commentCount = target.comments?.length || 0;
          const isMine = target.author === user?.id || target.authorName === user?.username;
          nextStats = {
            totalPosts: Math.max(0, stats.totalPosts - 1),
            totalLikes: Math.max(0, stats.totalLikes - likeCount),
            totalComments: Math.max(0, stats.totalComments - commentCount),
            userPosts: isMine ? Math.max(0, stats.userPosts - 1) : stats.userPosts,
            userLikesReceived: isMine
              ? Math.max(0, stats.userLikesReceived - likeCount)
              : stats.userLikesReceived,
          };
          setStats(nextStats);
        }
        const nextPosts = prev.filter((p) => p.id !== id);
        if (activeTab === 'all' && !debouncedSearch) {
          writeFeedCache(user?.id, {
            posts: nextPosts.slice(0, PAGE_SIZE),
            total: Math.max(0, total - 1),
            hasMore,
            stats: nextStats,
          });
        }
        return nextPosts;
      });
      setTotal((prev) => Math.max(0, prev - 1));
    },
    [activeTab, debouncedSearch, hasMore, stats, total, user]
  );

  const cfg = TAB_CONFIG[activeTab] || TAB_CONFIG.all;

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={(tab) => {
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      search={searchInput}
      onSearchChange={setSearchInput}
      onFocusComposer={handleFocusComposer}
      stats={stats}
    >
      {/* Mobile Search Bar */}
      <div className="mobile-search-wrap">
        <span className="topbar-search-icon">
          <IconSearch size={16} />
        </span>
        <input
          type="text"
          placeholder="Search posts or usernames…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Search posts or usernames"
        />
        {searchInput && (
          <button
            type="button"
            className="topbar-search-clear"
            onClick={() => setSearchInput('')}
            aria-label="Clear search"
          >
            <IconClose size={13} />
          </button>
        )}
      </div>

      {/* Create Post Composer */}
      <CreatePost onCreated={handleCreated} inputRef={composerInputRef} />

      {/* Segmented Feed Tabs (TaskPlanet Social style) */}
      <div className="feed-tabs-bar">
        <div className="segmented-tabs" role="tablist" aria-label="Feed view">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            <IconHome size={15} /> All Posts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'popular'}
            className={`tab-btn ${activeTab === 'popular' ? 'active' : ''}`}
            onClick={() => setActiveTab('popular')}
          >
            <IconFlame size={15} /> Popular
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mine'}
            className={`tab-btn ${activeTab === 'mine' ? 'active' : ''}`}
            onClick={() => setActiveTab('mine')}
          >
            <IconUser size={15} /> My Posts
          </button>
        </div>

        {refreshing ? (
          <span className="feed-count-chip">Updating…</span>
        ) : !loading && total > 0 ? (
          <span className="feed-count-chip">
            {total} {total === 1 ? 'post' : 'posts'}
          </span>
        ) : null}
      </div>

      {debouncedSearch && (
        <div className="search-banner">
          <span>
            Showing results for <strong>&ldquo;{debouncedSearch}&rdquo;</strong>
          </span>
          <button
            type="button"
            className="btn btn-soft btn-sm btn-pill"
            onClick={() => setSearchInput('')}
          >
            Clear
          </button>
        </div>
      )}

      {error && (
        <div className="card feed-error-card" role="alert">
          <p className="form-error">{error}</p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => loadFeed(page, posts.length > 0, activeTab, debouncedSearch)}
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="feed-list">
          <PostSkeleton />
          <PostSkeleton />
        </div>
      ) : posts.length === 0 && !error ? (
        <div className="card empty-feed">
          <span className="empty-icon-circle">
            <IconSparkles size={26} />
          </span>
          <h3>{debouncedSearch ? 'No matching posts' : cfg.emptyTitle}</h3>
          <p>
            {debouncedSearch
              ? `We couldn't find any posts matching "${debouncedSearch}".`
              : cfg.emptyText}
          </p>
          {debouncedSearch && (
            <button
              type="button"
              className="btn btn-soft btn-sm btn-pill"
              style={{ marginTop: 8 }}
              onClick={() => setSearchInput('')}
            >
              Reset search
            </button>
          )}
        </div>
      ) : (
        <div className="feed-list">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onUpdated={handlePostUpdated}
              onDeleted={handleDeleted}
            />
          ))}
        </div>
      )}

      {hasMore && !loading && (
        <div className="pagination-bar">
          <button
            type="button"
            className="btn btn-outline btn-block btn-pill"
            onClick={() => loadFeed(page + 1, true, activeTab, debouncedSearch)}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading more posts…' : 'Load more posts'}
          </button>
          <span className="pagination-info">
            Showing {posts.length} of {total} posts
          </span>
        </div>
      )}

      {!hasMore && !loading && posts.length > 0 && (
        <p className="feed-end">You&apos;re all caught up</p>
      )}
    </Layout>
  );
}
