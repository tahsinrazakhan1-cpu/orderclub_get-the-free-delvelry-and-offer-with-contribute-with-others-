// Original inline SVG illustration (shared delivery bag & parcel) in the app's palette
export default function AuthIllustration() {
  return (
    <div className="auth-art" aria-hidden="true">
      <svg width="150" height="110" viewBox="0 0 150 110" fill="none">
        {/* Soft mint parcel box */}
        <rect x="20" y="34" width="64" height="58" rx="14" fill="#85F1BA" stroke="#111111" strokeWidth="3" />
        <path d="M20 52H84" stroke="#111111" strokeWidth="3" />
        <rect x="44" y="34" width="16" height="22" rx="4" fill="#FFFFFF" stroke="#111111" strokeWidth="2.5" />

        {/* Overlapping white shopping bag */}
        <path
          d="M72 42H128L122 92C121.4 95.4 118.5 98 115 98H85C81.5 98 78.6 95.4 78 92L72 42Z"
          fill="#FFFFFF"
          stroke="#111111"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M87 42V32C87 24.8 92.8 19 100 19C107.2 19 113 24.8 113 32V42"
          stroke="#111111"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Pink tag badge */}
        <circle cx="118" cy="30" r="14" fill="#FC9FC5" stroke="#111111" strokeWidth="2.5" />
        <path d="M112 30L116 34L124 26" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
