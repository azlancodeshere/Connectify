import { useState } from 'react';
import { api, resolveImageUrl } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';
import Modal from './Modal';
import {
  IconComment,
  IconHeart,
  IconSend,
  IconShare,
  IconTrash,
} from './Icons';

const COLOR_PALETTE = ['#2563eb', '#4f46e5', '#0891b2', '#059669', '#7c3aed', '#e11d48', '#ea580c'];

/**
 * Deterministic avatar color for a name — same input always maps to the
 * same palette entry (used as a fallback when no stored color exists).
 * @param {string} name
 * @returns {string} Hex color.
 */
function colorForName(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return COLOR_PALETTE[Math.abs(hash) % COLOR_PALETTE.length];
}

/**
 * Relative timestamp ("just now", "5m ago", "3h ago", …) falling back to
 * a short date for anything older than a week.
 * @param {string} iso - ISO date string.
 * @returns {string}
 */
function timeAgo(iso) {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Builds the "Liked by X, Y and 2 others" line, listing the current user as
 * "You" first when they've liked the post.
 * @param {string[]} likes - Usernames who liked the post.
 * @param {string} [currentUsername] - Signed-in user's name.
 * @returns {string} Empty string when there are no likes.
 */
function formatLikesSummary(likes = [], currentUsername) {
  if (likes.length === 0) return '';
  const ordered = currentUsername && likes.includes(currentUsername)
    ? ['You', ...likes.filter((u) => u !== currentUsername)]
    : likes;

  if (ordered.length === 1) return ordered[0];
  if (ordered.length === 2) return `${ordered[0]} and ${ordered[1]}`;
  return `${ordered[0]}, ${ordered[1]} and ${ordered.length - 2} ${ordered.length - 2 === 1 ? 'other' : 'others'}`;
}







/**
 * A single post card: author header, text/image body, like/comment/share
 * actions, expandable comment thread, and the "Liked by" / delete / lightbox
 * modals. All mutations update optimistically via onUpdated/onDeleted.
 * @param {{ post: object, onUpdated?: Function, onDeleted?: Function }} props
 * @returns {JSX.Element}
 */
export default function PostCard({ post, onUpdated, onDeleted }) {
  const { user } = useAuth();
  const toast = useToast();

  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [likePop, setLikePop] = useState(false);
  const [likeInFlight, setLikeInFlight] = useState(false);
  const [likesOpen, setLikesOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const likes = post.likes || [];
  const comments = post.comments || [];
  const liked = Boolean(user?.username && likes.includes(user.username));
  const isOwner = post.author === user?.id || post.authorName === user?.username;
  const authorInitial = post.authorName?.charAt(0).toUpperCase() || '?';

  /**
   * Optimistically toggles the like locally, then syncs with the server
   * (rolling back and toasting an error if the request fails).
   */
  const handleLike = async () => {
    if (likeInFlight || !user) return;

    
    const previousPost = post;
    const nextLikes = liked
      ? likes.filter((name) => name !== user.username)
      : [...likes, user.username];

    if (!liked) {
      setLikePop(true);
      setTimeout(() => setLikePop(false), 420);
    }

    onUpdated?.({ ...post, likes: nextLikes, likeCount: nextLikes.length });
    setLikeInFlight(true);

    try {
      const { post: serverPost } = await api.toggleLike(post.id);
      onUpdated?.(serverPost);
    } catch (err) {
      
      onUpdated?.(previousPost);
      toast.error(err.message);
    } finally {
      setLikeInFlight(false);
    }
  };

  /**
   * Submits a new comment: appends it optimistically as "Sending…", then
   * replaces it with the server's copy (or rolls back on error).
   * @param {Event} e - Form submit event.
   */
  const handleComment = async (e) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean || commentBusy || !user) return;

    // Optimistic append so the comment appears immediately in the UI.
    const previousPost = post;
    const tempId = `temp-${Date.now()}`;
    const optimisticComment = {
      _id: tempId,
      user: user.username,
      userAvatarColor: user.avatarColor,
      text: clean,
      createdAt: new Date().toISOString(),
      _pending: true,
    };
    const optimisticComments = [...comments, optimisticComment];
    onUpdated?.({
      ...post,
      comments: optimisticComments,
      commentCount: optimisticComments.length,
    });
    setCommentText('');
    setShowComments(true);
    setCommentBusy(true);

    try {
      const { post: updated } = await api.addComment(post.id, clean);
      onUpdated?.(updated);
    } catch (err) {
      onUpdated?.(previousPost);
      setCommentText(clean);
      toast.error(err.message);
    } finally {
      setCommentBusy(false);
    }
  };

  /**
   * Optimistically removes a comment, then deletes it on the server
   * (restoring it if the request fails).
   * @param {string} commentId
   */
  const handleDeleteComment = async (commentId) => {
    const previousPost = post;
    const nextComments = comments.filter((c) => c._id !== commentId);
    onUpdated?.({ ...post, comments: nextComments, commentCount: nextComments.length });

    try {
      const { post: updated } = await api.deleteComment(post.id, commentId);
      onUpdated?.(updated);
      toast.info('Comment removed');
    } catch (err) {
      onUpdated?.(previousPost);
      toast.error(err.message);
    }
  };

  /** Confirms and performs post deletion, then notifies the parent via onDeleted. */
  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await api.deletePost(post.id);
      setConfirmOpen(false);
      onDeleted?.(post.id);
      toast.info('Post deleted');
    } catch (err) {
      toast.error(err.message);
      setDeleting(false);
    }
  };

  /** Copies a shareable link for this post to the clipboard. */
  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Post link copied to clipboard!');
      } else {
        toast.info(shareUrl);
      }
    } catch {
      toast.error('Could not copy link');
    }
  };

  return (
    <>
      <article className="card post-card">
        <header className="post-header">
          <span
            className="avatar avatar-md"
            style={{ background: post.authorAvatarColor || colorForName(post.authorName) }}
          >
            {authorInitial}
          </span>
          <div className="post-meta">
            <div className="post-author-row">
              <span className="post-author">{post.authorName}</span>
              {isOwner && <span className="you-badge">You</span>}
            </div>
            <time
              className="post-time"
              dateTime={post.createdAt}
              title={new Date(post.createdAt).toLocaleString()}
            >
              {timeAgo(post.createdAt)}
            </time>
          </div>
          {isOwner && (
            <button
              type="button"
              className="icon-btn post-delete-btn"
              onClick={() => setConfirmOpen(true)}
              title="Delete post"
              aria-label="Delete post"
            >
              <IconTrash size={17} />
            </button>
          )}
        </header>

        {post.text && <p className="post-text">{post.text}</p>}

        {post.image && (
          <div
            className="post-image-wrap"
            onClick={() => setLightboxOpen(true)}
            role="button"
            tabIndex={0}
            aria-label="View image full screen"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setLightboxOpen(true);
            }}
          >
            <img
              className="post-image"
              src={resolveImageUrl(post.image)}
              alt="Post attachment"
              loading="lazy"
              decoding="async"
            />
          </div>
        )}

        {(likes.length > 0 || comments.length > 0) && (
          <div className="post-engagement">
            {likes.length > 0 ? (
              <button
                type="button"
                className="liked-by-btn"
                onClick={() => setLikesOpen(true)}
                title="View everyone who liked this post"
              >
                <span className="liked-by-dot">
                  <IconHeart size={11} filled />
                </span>
                <span>
                  Liked by <strong>{formatLikesSummary(likes, user?.username)}</strong>
                </span>
              </button>
            ) : (
              <span />
            )}

            {comments.length > 0 && (
              <button
                type="button"
                className="comment-count-btn"
                onClick={() => setShowComments((v) => !v)}
              >
                {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
              </button>
            )}
          </div>
        )}

        <div className="post-actions">
          <button
            type="button"
            className={`post-action ${liked ? 'liked' : ''} ${likePop ? 'heart-pop' : ''}`}
            onClick={handleLike}
          >
            <span className="heart-icon">
              <IconHeart size={18} filled={liked} />
            </span>
            <span>{liked ? 'Liked' : 'Like'}</span>
          </button>

          <button
            type="button"
            className="post-action"
            onClick={() => setShowComments((v) => !v)}
          >
            <IconComment size={18} />
            <span>Comment</span>
          </button>

          <button type="button" className="post-action" onClick={handleShare}>
            <IconShare size={17} />
            <span>Share</span>
          </button>
        </div>

        {showComments && (
          <section className="comments" aria-label="Comments">
            {comments.length > 0 ? (
              <ul className="comment-list">
                {comments.map((c) => {
                  const canDelete = c.user === user?.username || isOwner;
                  const cColor = c.userAvatarColor || colorForName(c.user);
                  return (
                    <li key={c._id || `${c.user}-${c.createdAt}`} className="comment">
                      <span className="avatar avatar-xs" style={{ background: cColor }}>
                        {c.user?.charAt(0).toUpperCase() || '?'}
                      </span>
                      <div className="comment-bubble-wrap">
                        <div className="comment-bubble">
                          <span className="comment-user">{c.user}</span>
                          <span className="comment-text">{c.text}</span>
                        </div>
                        <div className="comment-meta-row">
                          <span>{c._pending ? 'Sending…' : timeAgo(c.createdAt)}</span>
                          {canDelete && c._id && !c._pending && (
                            <button
                              type="button"
                              className="comment-delete-link"
                              onClick={() => handleDeleteComment(c._id)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="no-comments">No comments yet — start the conversation!</p>
            )}

            <form className="comment-form" onSubmit={handleComment}>
              <span className="avatar avatar-xs" style={{ background: user?.avatarColor }}>
                {user?.username?.charAt(0).toUpperCase() || '?'}
              </span>
              <input
                type="text"
                className="comment-input"
                placeholder="Write a comment…"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                maxLength={1000}
              />
              <button
                type="submit"
                className="btn btn-primary comment-send-btn"
                disabled={commentBusy || !commentText.trim()}
                aria-label="Send comment"
              >
                <IconSend size={15} />
              </button>
            </form>
          </section>
        )}
      </article>

      
      <Modal
        open={likesOpen}
        onClose={() => setLikesOpen(false)}
        title={`Liked by (${likes.length})`}
        size="sm"
      >
        <ul className="likes-modal-list">
          {likes.map((username) => (
            <li key={username} className="likes-modal-item">
              <span
                className="avatar avatar-sm"
                style={{ background: colorForName(username) }}
              >
                {username.charAt(0).toUpperCase()}
              </span>
              <span className="likes-modal-name">
                {username}
                {username === user?.username ? ' (You)' : ''}
              </span>
              <span className="likes-modal-icon">
                <IconHeart size={16} filled />
              </span>
            </li>
          ))}
        </ul>
      </Modal>

      
      <Modal
        open={confirmOpen}
        onClose={() => !deleting && setConfirmOpen(false)}
        title="Delete post?"
        size="sm"
      >
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
          This will permanently remove your post along with its likes and comments.
        </p>
        <div className="confirm-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setConfirmOpen(false)}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={handleConfirmDelete}
            disabled={deleting}
          >
            {deleting ? 'Deleting…' : 'Delete Post'}
          </button>
        </div>
      </Modal>

      
      {post.image && (
        <Modal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={`${post.authorName}'s photo`}
          size="lg"
        >
          <img
            className="lightbox-img"
            src={resolveImageUrl(post.image)}
            alt="Full size post attachment"
          />
        </Modal>
      )}
    </>
  );
}
