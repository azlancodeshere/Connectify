import { IconCheck, IconComment, IconHeart, IconSparkles } from './Icons';





/**
 * Brand/marketing hero panel shown beside the login and signup forms —
 * split-panel showcase with a sample post preview and feature list.
 * @returns {JSX.Element}
 */
export default function AuthShowcase() {
  return (
    <aside className="auth-hero" aria-label="About Connectify">
      <div className="auth-hero-top">
        <div className="brand auth-hero-brand">
          <span className="brand-mark">C</span>
          <span className="brand-word">
            <span className="brand-name">Connectify</span>
            <span className="brand-tag">Social Feed</span>
          </span>
        </div>
      </div>

      <div className="auth-hero-body">
        <div className="auth-hero-pill">
          <IconSparkles size={14} />
          <span>Built for the 3W Full Stack Challenge</span>
        </div>
        <h1>Share ideas, photos, and moments instantly.</h1>
        <p>
          A clean, fast social community inspired by the TaskPlanet Social page —
          post updates, react in real time, and join conversations with everyone.
        </p>

        <div className="hero-preview-card" aria-hidden="true">
          <div className="hero-preview-head">
            <span className="avatar avatar-sm" style={{ background: '#4f46e5' }}>
              A
            </span>
            <div>
              <div className="hero-preview-name">alex_dev</div>
              <div className="hero-preview-time">2m ago</div>
            </div>
          </div>
          <p className="hero-preview-text">
            Just shipped the new Connectify social feed with instant likes,
            comment threads, dark mode, and smart pagination.
          </p>
          <div className="hero-preview-footer">
            <span className="hero-preview-like">
              <IconHeart size={15} filled /> 24 likes
            </span>
            <span className="hero-preview-comment">
              <IconComment size={15} /> 6 comments
            </span>
          </div>
        </div>
      </div>

      <div className="auth-hero-features">
        <span className="auth-hero-feature">
          <IconCheck size={15} /> Text &amp; image posts
        </span>
        <span className="auth-hero-feature">
          <IconCheck size={15} /> Instant likes &amp; comments
        </span>
        <span className="auth-hero-feature">
          <IconCheck size={15} /> Smart pagination &amp; search
        </span>
      </div>
    </aside>
  );
}
