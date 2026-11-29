// Pill badge for group order status (open = mint, locked = amber, ordered = periwinkle, delivered = grey)
export default function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}
