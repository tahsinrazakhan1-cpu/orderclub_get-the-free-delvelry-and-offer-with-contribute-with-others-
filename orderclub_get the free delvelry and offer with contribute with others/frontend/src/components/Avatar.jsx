// Displays a round avatar with up to two initials and a soft palette tint
export default function Avatar({ name = "?", size = "md" }) {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : (parts[0]?.slice(0, 2) || "?").toUpperCase();

  const tints = ["avatar-periwinkle", "avatar-mint", "avatar-pink"];
  const code = initials.charCodeAt(0) || 0;
  const tintClass = tints[code % tints.length];

  return (
    <span className={`avatar avatar-${size} ${tintClass}`} aria-hidden="true">
      {initials}
    </span>
  );
}
