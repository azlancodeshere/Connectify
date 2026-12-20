


/**
 * Shimmering placeholder card shown while the first page of the feed loads.
 * @returns {JSX.Element}
 */
export default function PostSkeleton() {
  return (
    <div className="card post-card skeleton-card" aria-hidden="true">
      <div className="post-header">
        <div className="skeleton skeleton-avatar" />
        <div className="skeleton-meta">
          <div className="skeleton skeleton-line w-40" />
          <div className="skeleton skeleton-line w-24" />
        </div>
      </div>
      <div className="skeleton skeleton-line w-95" />
      <div className="skeleton skeleton-line w-75" />
      <div className="skeleton skeleton-media" />
      <div className="skeleton-actions">
        <div className="skeleton skeleton-pill" />
        <div className="skeleton skeleton-pill" />
        <div className="skeleton skeleton-pill" />
      </div>
    </div>
  );
}
