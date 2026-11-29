// Jura-inspired thin black progress line on a soft track
export default function ProgressBar({ total, target }) {
  const percent = target > 0 ? Math.min((total / target) * 100, 100) : 0;

  return (
    <div className="progress-track" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
