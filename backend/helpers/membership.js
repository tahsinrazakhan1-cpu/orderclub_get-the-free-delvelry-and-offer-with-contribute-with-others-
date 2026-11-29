const pool = require("../db");

// Reusable helper that checks whether a user belongs to a given community
async function isCommunityMember(communityId, userId) {
  const result = await pool.query(
    "SELECT 1 FROM community_members WHERE community_id = $1 AND user_id = $2",
    [communityId, userId]
  );
  return result.rows.length > 0;
}

module.exports = { isCommunityMember };
