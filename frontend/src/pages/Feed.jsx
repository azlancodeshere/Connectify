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

const PAGE_SIZE = 10;

const TAB_CONFIG = {
  all: { filter: 'all', sort: 'latest', emptyTitle: 'No posts yet', emptyText: 'Be the first to share an update or photo with the community!' },
  popular: { filter: 'all', sort: 'popular', emptyTitle: 'No popular posts yet', emptyText: 'Like posts you enjoy to surface them here.' },
  mine: { filter: 'mine', sort: 'latest', emptyTitle: 'You haven’t posted yet', emptyText: 'Use the composer above to publish your first post!' },
  liked: { filter: 'liked', sort: 'latest', emptyTitle: 'No liked posts yet', emptyText: 'Posts you like will show up in this collection.' },
};

export default function Feed() {
  const { user } = useAuth();
  const composerInputRef = useRef(null);

  const [posts, setPosts] = useState([]);
  const [activeTab, setActiveTab] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [stats, setStats] = useState({
    totalPosts: 0,
    totalLikes: 0,
    totalComments: 0,
    userPosts: 0,
    userLikesReceived: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadFeed = useCallback(async (targetPage, append, tab, searchQuery) => {
    const cfg = TAB_CONFIG[tab] || TAB_CONFIG.all;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');

    try {
      const data = await api.getFeed({
        page: targetPage,
        limit: PAGE_SIZE,
        filter: cfg.filter,
        sort: cfg.sort,
        search: searchQuery,
      });

      setPosts((prev) => {
        const merged = append ? [...prev, ...data.posts] : data.posts;
        
        return merged.filter((p, i) => merged.findIndex((x) => x.id === p.id) === i);
      });
      setPage(targetPage);
      setTotal(data.total ?? data.posts.length);
      setHasMore(Boolean(data.hasMore));
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadFeed(1, false, activeTab, debouncedSearch);
  }, [activeTab, debouncedSearch, loadFeed]);

  const handleFocusComposer = () => {
    if (composerInputRef.current) {
      composerInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => composerInputRef.current?.focus(), 220);
    }
  };

  const handleCreated = (newPost) => {
    
    setStats((prev) => ({
      ...prev,
      totalPosts: prev.totalPosts + 1,
      userPosts: prev.userPosts + 1,
    }));

    if (activeTab === 'all' || activeTab === 'mine' || (activeTab === 'popular' && !debouncedSearch)) {
      if (!debouncedSearch) {
        setPosts((prev) => [newPost, ...prev]);
        setTotal((prev) => prev + 1);
      } else {
        loadFeed(1, false, activeTab, debouncedSearch);
      }
    } else {
      setActiveTab('all');
      setSearchInput('');
    }
  };

  const handlePostUpdated = useCallback(
    (updatedPost) => {
      setPosts((prev) => {
        const previous = prev.find((p) => p.id === updatedPost.id);
        if (previous) {
          const likeDiff = (updatedPost.likes?.length || 0) - (previous.likes?.length || 0);
          const commentDiff = (updatedPost.comments?.length || 0) - (previous.comments?.length || 0);
          const isMine = previous.author === user?.id || previous.authorName === user?.username;

          if (likeDiff !== 0 || commentDiff !== 0) {
            setStats((s) => ({
              ...s,
              totalLikes: Math.max(0, s.totalLikes + likeDiff),
              totalComments: Math.max(0, s.totalComments + commentDiff),
              userLikesReceived: isMine
                ? Math.max(0, s.userLikesReceived + likeDiff)
                : s.userLikesReceived,
            }));
          }
        }
        return prev.map((p) => (p.id === updatedPost.id ? updatedPost : p));
      });
    },
    [user]
  );

  const handleDeleted = useCallback(
    (id) => {
      setPosts((prev) => {
        const target = prev.find((p) => p.id === id);
        if (target) {
          const likeCount = target.likes?.length || 0;
          const commentCount = target.comments?.length || 0;
          const isMine = target.author === user?.id || target.authorName === user?.username;
          setStats((s) => ({
            totalPosts: Math.max(0, s.totalPosts - 1),
            totalLikes: Math.max(0, s.totalLikes - likeCount),
            totalComments: Math.max(0, s.totalComments - commentCount),
            userPosts: isMine ? Math.max(0, s.userPosts - 1) : s.userPosts,
            userLikesReceived: isMine
              ? Math.max(0, s.userLikesReceived - likeCount)
              : s.userLikesReceived,
          }));
        }
        return prev.filter((p) => p.id !== id);
      });
      setTotal((prev) => Math.max(0, prev - 1));
    },
    [user]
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

      
      <CreatePost onCreated={handleCreated} inputRef={composerInputRef} />

      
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

        {!loading && total > 0 && (
          <span className="feed-count-chip">
            {total} {total === 1 ? 'post' : 'posts'}
          </span>
        )}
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
