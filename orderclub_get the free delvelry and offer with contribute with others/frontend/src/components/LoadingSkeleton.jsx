// Simple loading skeleton placeholder shown while API data is loading
export default function LoadingSkeleton({ label = "Loading..." }) {
  return (
    <div className="skeleton-wrap" aria-busy="true">
      <div className="skeleton-card">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line skeleton-sub" />
        <div className="skeleton-line skeleton-bar" />
      </div>
      <div className="skeleton-card">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line skeleton-sub" />
      </div>
      <p className="muted-text center-text">{label}</p>
    </div>
  );
}
