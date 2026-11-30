const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/auth");
const { normalizePlaceName, generateJoinCode } = require("../helpers/place");

const router = express.Router();

// GET /places/search?q= — searches communities by normalized name (never returns join_code)
router.get("/places/search", requireAuth, async (req, res) => {
  const normalizedQuery = normalizePlaceName(req.query.q);
  if (normalizedQuery.length < 2) {
    return res.status(400).json({
      error: "Please enter at least 2 letters or numbers to search.",
    });
  }

  try {
    const result = await pool.query(
      `SELECT
        c.id,
        c.name,
        COUNT(cm.user_id) AS member_count
      FROM communities c
      LEFT JOIN community_members cm ON cm.community_id = c.id
      WHERE c.name_normalized LIKE $1
      GROUP BY c.id, c.name
      ORDER BY member_count DESC, c.name ASC
      LIMIT 10`,
      [`%${normalizedQuery}%`]
    );

    const places = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      member_count: Number(row.member_count),
    }));

    res.json(places);
  } catch (error) {
    console.error("Error searching places:", error.message);
    res.status(500).json({ error: "Database error while searching places." });
  }
});

// POST /me/place — sets or changes the user's home place (by joining or creating)
router.post("/me/place", requireAuth, async (req, res) => {
  const hasJoin =
    req.body.communityId !== undefined && req.body.joinCode !== undefined;
  const hasCreate = req.body.create && typeof req.body.create === "object";

  if (!hasJoin && !hasCreate) {
    return res.status(400).json({
      error: "Provide either { communityId, joinCode } or { create: { name, description } }.",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Check if the user already has a home place
    const userResult = await client.query(
      "SELECT home_community_id FROM users WHERE id = $1",
      [req.user.id]
    );
    const currentHomeId = userResult.rows[0]?.home_community_id || null;

    // Helper to block changing home place if user has active items or unpaid payments in old place
    async function ensureCanLeaveOldPlace(targetCommunityId) {
      if (!currentHomeId || currentHomeId === targetCommunityId) return null;

      const activeItemsResult = await client.query(
        `SELECT 1
        FROM cart_items ci
        JOIN group_orders g ON g.id = ci.group_order_id
        WHERE ci.user_id = $1
          AND g.community_id = $2
          AND g.status IN ('open', 'locked')
        LIMIT 1`,
        [req.user.id, currentHomeId]
      );
      if (activeItemsResult.rows.length > 0) {
        return "You cannot change your home place while you have items in an open or locked group order.";
      }

      const unpaidResult = await client.query(
        `SELECT 1
        FROM payments p
        JOIN group_orders g ON g.id = p.group_order_id
        WHERE p.user_id = $1
          AND g.community_id = $2
          AND p.paid = FALSE
        LIMIT 1`,
        [req.user.id, currentHomeId]
      );
      if (unpaidResult.rows.length > 0) {
        return "You cannot change your home place while you have unpaid payments in your current place.";
      }

      return null;
    }

    if (hasJoin) {
      const communityId = Number(req.body.communityId);
      const joinCode =
        typeof req.body.joinCode === "string"
          ? req.body.joinCode.trim().toUpperCase()
          : "";

      if (!Number.isInteger(communityId) || communityId < 1 || !joinCode) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Valid communityId and joinCode are required." });
      }

      const commResult = await client.query(
        "SELECT id, name, join_code FROM communities WHERE id = $1",
        [communityId]
      );
      if (commResult.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Place not found." });
      }

      const community = commResult.rows[0];
      if (community.join_code !== joinCode) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Invalid join code." });
      }

      const blockReason = await ensureCanLeaveOldPlace(community.id);
      if (blockReason) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: blockReason });
      }

      await client.query(
        `INSERT INTO community_members (community_id, user_id, role)
        VALUES ($1, $2, 'member')
        ON CONFLICT (community_id, user_id) DO NOTHING`,
        [community.id, req.user.id]
      );

      await client.query("UPDATE users SET home_community_id = $1 WHERE id = $2", [
        community.id,
        req.user.id,
      ]);

      await client.query("COMMIT");
      return res.json({
        homePlace: { id: community.id, name: community.name },
      });
    }

    // Creating a new place
    const name =
      typeof req.body.create.name === "string" ? req.body.create.name.trim() : "";
    const description =
      typeof req.body.create.description === "string"
        ? req.body.create.description.trim()
        : "";

    if (!name) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Place name is required." });
    }

    const normalized = normalizePlaceName(name);
    if (!normalized) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Place name must include letters or numbers." });
    }

    const existingResult = await client.query(
      "SELECT id FROM communities WHERE name_normalized = $1",
      [normalized]
    );
    if (existingResult.rows.length > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "A place with this name already exists. Search for it and join using its code.",
      });
    }

    const blockReason = await ensureCanLeaveOldPlace(null);
    if (blockReason) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: blockReason });
    }

    let createdCommunity = null;
    while (!createdCommunity) {
      const joinCode = generateJoinCode();
      try {
        const insertResult = await client.query(
          `INSERT INTO communities (name, name_normalized, description, join_code, created_by)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING id, name, join_code`,
          [name, normalized, description, joinCode, req.user.id]
        );
        createdCommunity = insertResult.rows[0];
      } catch (err) {
        if (err.code !== "23505") throw err;
      }
    }

    await client.query(
      "INSERT INTO community_members (community_id, user_id, role) VALUES ($1, $2, 'admin')",
      [createdCommunity.id, req.user.id]
    );

    await client.query("UPDATE users SET home_community_id = $1 WHERE id = $2", [
      createdCommunity.id,
      req.user.id,
    ]);

    await client.query("COMMIT");
    return res.status(201).json({
      homePlace: { id: createdCommunity.id, name: createdCommunity.name },
      join_code: createdCommunity.join_code,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error setting home place:", error.message);
    res.status(500).json({ error: "Database error while setting home place." });
  } finally {
    client.release();
  }
});

// GET /feed — returns open group orders in the logged-in user's home place
router.get("/feed", requireAuth, async (req, res) => {
  try {
    const userResult = await pool.query(
      "SELECT home_community_id FROM users WHERE id = $1",
      [req.user.id]
    );
    const homeCommunityId = userResult.rows[0]?.home_community_id;

    if (!homeCommunityId) {
      return res.status(400).json({ error: "Please choose a home place first." });
    }

    const storeFilter =
      typeof req.query.store === "string" ? req.query.store.trim() : "";

    const params = [homeCommunityId];
    let storeClause = "";
    if (storeFilter) {
      params.push(storeFilter);
      storeClause = "AND g.store = $2";
    }

    const result = await pool.query(
      `SELECT
        g.id,
        g.title,
        g.store,
        g.target_amount,
        g.deadline,
        g.created_at,
        u.name AS leader_name,
        COALESCE(SUM(ci.price * ci.quantity), 0) AS total,
        COUNT(DISTINCT ci.user_id) AS member_count
      FROM group_orders g
      JOIN users u ON u.id = g.leader_id
      LEFT JOIN cart_items ci ON ci.group_order_id = g.id
      WHERE g.community_id = $1
        AND g.status = 'open'
        AND (g.deadline IS NULL OR g.deadline > NOW())
        ${storeClause}
      GROUP BY g.id, u.name
      ORDER BY g.created_at DESC, g.id DESC`,
      params
    );

    const nowMs = Date.now();
    const oneHourMs = 60 * 60 * 1000;

    const feed = result.rows.map((row) => {
      const targetAmount = Number(row.target_amount);
      const total = Number(row.total);
      const deadlineMs = row.deadline ? new Date(row.deadline).getTime() : null;
      const closingSoon =
        deadlineMs !== null && deadlineMs > nowMs && deadlineMs - nowMs <= oneHourMs;

      return {
        id: row.id,
        title: row.title,
        store: row.store,
        leader_name: row.leader_name,
        createdAt: row.created_at,
        deadline: row.deadline,
        target_amount: targetAmount,
        total: total,
        remaining: Math.max(targetAmount - total, 0),
        targetReached: total >= targetAmount,
        member_count: Number(row.member_count),
        closingSoon: closingSoon,
      };
    });

    res.json(feed);
  } catch (error) {
    console.error("Error fetching home feed:", error.message);
    res.status(500).json({ error: "Database error while fetching feed." });
  }
});

module.exports = router;
