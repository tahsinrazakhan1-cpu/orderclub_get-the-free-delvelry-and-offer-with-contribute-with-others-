// Normalizes a place/community name: lowercase, trim, keep only letters and digits
function normalizePlaceName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

// Generates a random 6-character uppercase join code using letters and digits
function generateJoinCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    const randomIndex = Math.floor(Math.random() * chars.length);
    code += chars[randomIndex];
  }
  return code;
}

module.exports = { normalizePlaceName, generateJoinCode };
