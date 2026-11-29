// Formats a number with thousands separators for display only (e.g. 1250 -> "1,250")
export function formatRupees(amount) {
  const num = Number(amount || 0);
  return num.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
