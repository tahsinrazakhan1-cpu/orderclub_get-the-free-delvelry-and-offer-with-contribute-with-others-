const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/auth");
const { normalizePlaceName, generateJoinCode } = require("../helpers/place");

const router = express.Router();

// Every community route requires a logged-in user
router.use(requireAuth);

// POST /communities — creates a new community and adds the creator as 'admin'
router.post("/", async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const description =
    typeof req.body.description === "string" ? req.body.description.trim() : "";

  if (!name) {
    return res.status(400).json({ error: "Community name is required." });
  }

  const normalized = normalizePlaceName(name);
  if (!normalized) {
    return res.status(400).json({ error: "Community name must include letters or numbers." });
  }

  const client = await pool.connect();
  try {
    const existing = await client.query(
      "SELECT id FROM communities WHERE name_normalized = $1",
      [normalized]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: "A place with this name already exists. Search for it and join using its code.",
      });
    }

    await client.query("BEGIN");

    // Generate a unique join_code (retry if the random code already exists)
    let community = null;
    while (!community) {
      const joinCode = generateJoinCode();
      try {
        const insertResult = await client.query(
          "INSERT INTO communities (name, name_normalized, description, join_code, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, description, join_code, created_by, created_at",
          [name, normalized, description, joinCode, req.user.id]
        );
        community = insertResult.rows[0];
      } catch (insertError) {
        // 23505 is PostgreSQL's unique_violation error code (join_code collision)
        if (insertError.code !== "23505") {
          throw insertError;
        }
      }
    }

    // Add the creator to community_members with the 'admin' role
    await client.query(
      "INSERT INTO community_members (community_id, user_id, role) VALUES ($1, $2, 'admin')",
      [community.id, req.user.id]
    );

    await client.query("COMMIT");
    res.status(201).json(community);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error creating community:", error.message);
    res.status(500).json({ error: "Database error while creating community." });
  } finally {
    client.release();
  }
});

// POST /communities/join — lets a logged-in user join a community using a join_code
router.post("/join", async (req, res) => {
  const joinCode =
    typeof req.body.join_code === "string"
      ? req.body.join_code.trim().toUpperCase()
      : "";

  if (!joinCode) {
    return res.status(400).json({ error: "Join code is required." });
  }

  try {
    const communityResult = await pool.query(
      "SELECT id, name, description, join_code, created_by, created_at FROM communities WHERE join_code = $1",
      [joinCode]
    );

    if (communityResult.rows.length === 0) {
      return res.status(404).json({ error: "Invalid join code. Community not found." });
    }

    const community = communityResult.rows[0];

    const memberCheck = await pool.query(
      "SELECT role FROM community_members WHERE community_id = $1 AND user_id = $2",
      [community.id, req.user.id]
    );

    if (memberCheck.rows.length > 0) {
      return res.status(409).json({ error: "You are already a member of this community." });
    }

    await pool.query(
      "INSERT INTO community_members (community_id, user_id, role) VALUES ($1, $2, 'member')",
      [community.id, req.user.id]
    );

    res.json(community);
  } catch (error) {
    console.error("Error joining community:", error.message);
    res.status(500).json({ error: "Database error while joining community." });
  }
});

// GET /communities — lists all communities the logged-in user belongs to
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        c.id,
        c.name,
        c.description,
        cm.role,
        (SELECT COUNT(*) FROM community_members cm2 WHERE cm2.community_id = c.id) AS member_count
      FROM communities c
      JOIN community_members cm ON cm.community_id = c.id
      WHERE cm.user_id = $1
      ORDER BY c.id ASC`,
      [req.user.id]
    );

    const communities = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      role: row.role,
      member_count: Number(row.member_count),
    }));

    res.json(communities);
  } catch (error) {
    console.error("Error fetching communities:", error.message);
    res.status(500).json({ error: "Database error while fetching communities." });
  }
});

// GET /communities/:id — returns community details and its member list (members only)
router.get("/:id", async (req, res) => {
  const communityId = Number(req.params.id);

  if (!Number.isInteger(communityId) || communityId < 1) {
    return res.status(404).json({ error: "Community not found." });
  }

  try {
    const communityResult = await pool.query(
      "SELECT id, name, description, join_code, created_by, created_at FROM communities WHERE id = $1",
      [communityId]
    );

    if (communityResult.rows.length === 0) {
      return res.status(404).json({ error: "Community not found." });
    }

    // Only members of this community are allowed to view its details
    const membershipResult = await pool.query(
      "SELECT role FROM community_members WHERE community_id = $1 AND user_id = $2",
      [communityId, req.user.id]
    );

    if (membershipResult.rows.length === 0) {
      return res.status(403).json({ error: "You are not a member of this community." });
    }

    const membersResult = await pool.query(
      `SELECT u.id, u.name, cm.role
      FROM community_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.community_id = $1
      ORDER BY cm.joined_at ASC`,
      [communityId]
    );

    res.json({
      ...communityResult.rows[0],
      members: membersResult.rows,
    });
  } catch (error) {
    console.error("Error fetching community details:", error.message);
    res.status(500).json({ error: "Database error while fetching community details." });
  }
});

module.exports = router;
