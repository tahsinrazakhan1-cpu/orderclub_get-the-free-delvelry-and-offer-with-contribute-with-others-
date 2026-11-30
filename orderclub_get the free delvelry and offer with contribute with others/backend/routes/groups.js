const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/auth");
const { isCommunityMember } = require("../helpers/membership");

const router = express.Router();

// Converts numeric strings from PostgreSQL into JavaScript numbers
function formatGroupRow(row) {
  return {
    ...row,
    target_amount: Number(row.target_amount),
    delivery_fee: row.delivery_fee !== undefined ? Number(row.delivery_fee) : undefined,
  };
}

// Calculates current total, remaining amount, and targetReached for a group order
async function getGroupTotals(groupOrderId, targetAmount) {
  const result = await pool.query(
    "SELECT COALESCE(SUM(price * quantity), 0) AS total FROM cart_items WHERE group_order_id = $1",
    [groupOrderId]
  );
  const total = Number(result.rows[0].total);
  return {
    total: total,
    remaining: Math.max(targetAmount - total, 0),
    targetReached: total >= targetAmount,
  };
}

// POST /communities/:id/groups — creates a new group order in a community
router.post("/communities/:id/groups", requireAuth, async (req, res) => {
  const communityId = Number(req.params.id);
  if (!Number.isInteger(communityId) || communityId < 1) {
    return res.status(404).json({ error: "Community not found." });
  }

  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const rawStore = typeof req.body.store === "string" ? req.body.store.trim() : "";
  const customStore =
    typeof req.body.custom_store === "string" ? req.body.custom_store.trim() : "";
  const allowedStores = [
    "Blinkit",
    "Zomato",
    "Swiggy Instamart",
    "Zepto",
    "Amazon",
    "Other",
  ];

  let store = rawStore;
  if (!allowedStores.includes(rawStore)) {
    return res.status(400).json({
      error:
        "Store must be one of: Blinkit, Zomato, Swiggy Instamart, Zepto, Amazon, or Other.",
    });
  }
  if (rawStore === "Other" && customStore) {
    if (customStore.length > 30) {
      return res.status(400).json({
        error: "Custom store name must be 30 characters or fewer.",
      });
    }
    store = customStore;
  }
  const pickupPoint =
    typeof req.body.pickup_point === "string" ? req.body.pickup_point.trim() : "";
  const targetAmount = Number(req.body.target_amount);

  if (!title) {
    return res.status(400).json({ error: "Group title is required." });
  }

  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    return res.status(400).json({ error: "target_amount must be a number greater than 0." });
  }

  let deliveryFee = 0;
  if (
    req.body.delivery_fee !== undefined &&
    req.body.delivery_fee !== null &&
    req.body.delivery_fee !== ""
  ) {
    deliveryFee = Number(req.body.delivery_fee);
    if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
      return res.status(400).json({ error: "delivery_fee must be a number >= 0." });
    }
  }

  let deadline = null;
  if (
    req.body.deadline !== undefined &&
    req.body.deadline !== null &&
    req.body.deadline !== ""
  ) {
    const parsedDate = new Date(req.body.deadline);
    if (isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
      return res.status(400).json({ error: "deadline must be a valid future date." });
    }
    deadline = parsedDate.toISOString();
  }

  try {
    const communityCheck = await pool.query(
      "SELECT id FROM communities WHERE id = $1",
      [communityId]
    );
    if (communityCheck.rows.length === 0) {
      return res.status(404).json({ error: "Community not found." });
    }

    const isMember = await isCommunityMember(communityId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: "You must be a member of this community." });
    }

    const result = await pool.query(
      `INSERT INTO group_orders
        (community_id, title, store, target_amount, delivery_fee, pickup_point, deadline, leader_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, community_id, title, store, target_amount, delivery_fee, pickup_point, deadline, status, leader_id, created_at`,
      [
        communityId,
        title,
        store,
        targetAmount,
        deliveryFee,
        pickupPoint,
        deadline,
        req.user.id,
      ]
    );

    const io = req.app.get("io");
    if (io) {
      io.to(`community:${communityId}`).emit("community:groups-updated", { communityId });
    }

    res.status(201).json(formatGroupRow(result.rows[0]));
  } catch (error) {
    console.error("Error creating group order:", error.message);
    res.status(500).json({ error: "Database error while creating group order." });
  }
});

// GET /communities/:id/groups — lists all group orders in a community (newest first)
router.get("/communities/:id/groups", requireAuth, async (req, res) => {
  const communityId = Number(req.params.id);
  if (!Number.isInteger(communityId) || communityId < 1) {
    return res.status(404).json({ error: "Community not found." });
  }

  const statusFilter =
    typeof req.query.status === "string" ? req.query.status.trim() : "";

  try {
    const communityCheck = await pool.query(
      "SELECT id FROM communities WHERE id = $1",
      [communityId]
    );
    if (communityCheck.rows.length === 0) {
      return res.status(404).json({ error: "Community not found." });
    }

    const isMember = await isCommunityMember(communityId, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: "You must be a member of this community." });
    }

    const params = [communityId];
    let whereClause = "WHERE g.community_id = $1";
    if (statusFilter) {
      params.push(statusFilter);
      whereClause += " AND g.status = $2";
    }

    // LEFT JOIN keeps groups that have 0 cart_items yet
    const result = await pool.query(
      `SELECT
        g.id,
        g.title,
        g.store,
        g.status,
        g.target_amount,
        g.deadline,
        u.name AS leader_name,
        COALESCE(SUM(ci.price * ci.quantity), 0) AS total,
        COUNT(DISTINCT ci.user_id) AS member_count
      FROM group_orders g
      JOIN users u ON u.id = g.leader_id
      LEFT JOIN cart_items ci ON ci.group_order_id = g.id
      ${whereClause}
      GROUP BY g.id, u.name
      ORDER BY g.created_at DESC, g.id DESC`,
      params
    );

    const groups = result.rows.map((row) => {
      const targetAmount = Number(row.target_amount);
      const total = Number(row.total);
      return {
        id: row.id,
        title: row.title,
        store: row.store,
        status: row.status,
        target_amount: targetAmount,
        total: total,
        remaining: Math.max(targetAmount - total, 0),
        targetReached: total >= targetAmount,
        member_count: Number(row.member_count),
        leader_name: row.leader_name,
        deadline: row.deadline,
      };
    });

    res.json(groups);
  } catch (error) {
    console.error("Error listing group orders:", error.message);
    res.status(500).json({ error: "Database error while listing group orders." });
  }
});

// GET /groups/:id — returns full details, items, and per-member subtotals for a group
router.get("/groups/:id", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId < 1) {
    return res.status(404).json({ error: "Group order not found." });
  }

  try {
    const groupResult = await pool.query(
      `SELECT
        g.id,
        g.community_id,
        g.title,
        g.store,
        g.target_amount,
        g.delivery_fee,
        g.pickup_point,
        g.deadline,
        g.status,
        g.leader_id,
        g.created_at,
        u.name AS leader_name
      FROM group_orders g
      JOIN users u ON u.id = g.leader_id
      WHERE g.id = $1`,
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({ error: "Group order not found." });
    }

    const group = formatGroupRow(groupResult.rows[0]);

    const isMember = await isCommunityMember(group.community_id, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: "You are not a member of this community." });
    }

    const itemsResult = await pool.query(
      `SELECT
        ci.id,
        ci.user_id,
        u.name AS member_name,
        ci.name,
        ci.price,
        ci.quantity,
        ci.created_at
      FROM cart_items ci
      JOIN users u ON u.id = ci.user_id
      WHERE ci.group_order_id = $1
      ORDER BY ci.id ASC`,
      [groupId]
    );

    let total = 0;
    const memberSubtotals = {};
    const items = itemsResult.rows.map((row) => {
      const price = Number(row.price);
      const lineTotal = price * row.quantity;
      total += lineTotal;

      if (!memberSubtotals[row.member_name]) {
        memberSubtotals[row.member_name] = 0;
      }
      memberSubtotals[row.member_name] += lineTotal;

      return {
        id: row.id,
        user_id: row.user_id,
        member_name: row.member_name,
        name: row.name,
        price: price,
        quantity: row.quantity,
        created_at: row.created_at,
      };
    });

    res.json({
      ...group,
      items: items,
      total: total,
      remaining: Math.max(group.target_amount - total, 0),
      targetReached: total >= group.target_amount,
      memberSubtotals: memberSubtotals,
    });
  } catch (error) {
    console.error("Error fetching group order details:", error.message);
    res.status(500).json({ error: "Database error while fetching group order." });
  }
});

// POST /groups/:id/items — adds an item to an open group order for the logged-in member
router.post("/groups/:id/items", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId < 1) {
    return res.status(404).json({ error: "Group order not found." });
  }

  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const price = Number(req.body.price);
  const quantity = Number(req.body.quantity);

  if (!name) {
    return res.status(400).json({ error: "Item name is required." });
  }

  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    return res.status(400).json({
      error: "Price must be a number greater than 0 and at most 100000.",
    });
  }

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return res.status(400).json({
      error: "Quantity must be a whole number from 1 to 100.",
    });
  }

  try {
    const groupResult = await pool.query(
      "SELECT id, community_id, target_amount, status FROM group_orders WHERE id = $1",
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({ error: "Group order not found." });
    }

    const group = groupResult.rows[0];
    const isMember = await isCommunityMember(group.community_id, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: "You are not a member of this community." });
    }

    if (group.status !== "open") {
      return res.status(400).json({ error: "This group order is no longer accepting items" });
    }

    const insertResult = await pool.query(
      `INSERT INTO cart_items (group_order_id, user_id, name, price, quantity)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, group_order_id, user_id, name, price, quantity, created_at`,
      [groupId, req.user.id, name, price, quantity]
    );

    const newItem = {
      ...insertResult.rows[0],
      price: Number(insertResult.rows[0].price),
    };

    const totals = await getGroupTotals(groupId, Number(group.target_amount));

    const io = req.app.get("io");
    if (io) {
      io.to(`group:${groupId}`).emit("group:updated", { groupId });
      io.to(`community:${group.community_id}`).emit("community:groups-updated", {
        communityId: group.community_id,
      });
    }

    res.status(201).json({
      item: newItem,
      ...totals,
    });
  } catch (error) {
    console.error("Error adding item to group order:", error.message);
    res.status(500).json({ error: "Database error while adding item." });
  }
});

// DELETE /cart-items/:itemId — deletes an item (allowed for item owner or group leader)
router.delete("/cart-items/:itemId", requireAuth, async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId < 1) {
    return res.status(404).json({ error: "Item not found." });
  }

  try {
    const itemResult = await pool.query(
      `SELECT
        ci.id,
        ci.group_order_id,
        ci.user_id,
        ci.name,
        ci.price,
        ci.quantity,
        ci.created_at,
        g.leader_id,
        g.community_id,
        g.status,
        g.target_amount
      FROM cart_items ci
      JOIN group_orders g ON g.id = ci.group_order_id
      WHERE ci.id = $1`,
      [itemId]
    );

    if (itemResult.rows.length === 0) {
      return res.status(404).json({ error: "Item not found." });
    }

    const row = itemResult.rows[0];
    const isOwner = row.user_id === req.user.id;
    const isLeader = row.leader_id === req.user.id;

    if (!isOwner && !isLeader) {
      return res.status(403).json({
        error: "Only the item owner or the group leader can delete this item.",
      });
    }

    if (row.status !== "open") {
      return res.status(400).json({ error: "This group order is no longer accepting items" });
    }

    await pool.query("DELETE FROM cart_items WHERE id = $1", [itemId]);

    const totals = await getGroupTotals(row.group_order_id, Number(row.target_amount));

    const io = req.app.get("io");
    if (io) {
      io.to(`group:${row.group_order_id}`).emit("group:updated", {
        groupId: row.group_order_id,
      });
      io.to(`community:${row.community_id}`).emit("community:groups-updated", {
        communityId: row.community_id,
      });
    }

    res.json({
      item: {
        id: row.id,
        group_order_id: row.group_order_id,
        user_id: row.user_id,
        name: row.name,
        price: Number(row.price),
        quantity: row.quantity,
        created_at: row.created_at,
      },
      ...totals,
    });
  } catch (error) {
    console.error("Error deleting cart item:", error.message);
    res.status(500).json({ error: "Database error while deleting item." });
  }
});

// GET /groups/:id/my-items — returns only the logged-in user's items and personal subtotal
router.get("/groups/:id/my-items", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId < 1) {
    return res.status(404).json({ error: "Group order not found." });
  }

  try {
    const groupResult = await pool.query(
      "SELECT id, community_id FROM group_orders WHERE id = $1",
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({ error: "Group order not found." });
    }

    const isMember = await isCommunityMember(groupResult.rows[0].community_id, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: "You are not a member of this community." });
    }

    const itemsResult = await pool.query(
      `SELECT id, group_order_id, user_id, name, price, quantity, created_at
      FROM cart_items
      WHERE group_order_id = $1 AND user_id = $2
      ORDER BY id ASC`,
      [groupId, req.user.id]
    );

    let subtotal = 0;
    const items = itemsResult.rows.map((row) => {
      const price = Number(row.price);
      subtotal += price * row.quantity;
      return {
        ...row,
        price: price,
      };
    });

    res.json({
      items: items,
      subtotal: subtotal,
    });
  } catch (error) {
    console.error("Error fetching user's items:", error.message);
    res.status(500).json({ error: "Database error while fetching your items." });
  }
});

// GET /groups/:id/messages — returns the last 50 chat messages (oldest first), with optional ?before=<id>
router.get("/groups/:id/messages", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId < 1) {
    return res.status(404).json({ error: "Group order not found." });
  }

  const beforeId = req.query.before ? Number(req.query.before) : null;
  if (req.query.before && (!Number.isInteger(beforeId) || beforeId < 1)) {
    return res.status(400).json({ error: "before must be a valid message ID." });
  }

  try {
    const groupResult = await pool.query(
      "SELECT id, community_id FROM group_orders WHERE id = $1",
      [groupId]
    );
    if (groupResult.rows.length === 0) {
      return res.status(404).json({ error: "Group order not found." });
    }

    const isMember = await isCommunityMember(groupResult.rows[0].community_id, req.user.id);
    if (!isMember) {
      return res.status(403).json({ error: "You are not a member of this community." });
    }

    const params = [groupId];
    let beforeClause = "";
    if (beforeId) {
      params.push(beforeId);
      beforeClause = "AND m.id < $2";
    }

    const result = await pool.query(
      `SELECT m.id, m.group_order_id, m.user_id, u.name AS user_name, m.body, m.created_at
      FROM messages m
      JOIN users u ON u.id = m.user_id
      WHERE m.group_order_id = $1 ${beforeClause}
      ORDER BY m.id DESC
      LIMIT 50`,
      params
    );

    // Reverse so messages are returned oldest-first
    const messages = result.rows.reverse().map((row) => ({
      id: row.id,
      groupId: row.group_order_id,
      userId: row.user_id,
      userName: row.user_name,
      body: row.body,
      createdAt: row.created_at,
    }));

    res.json(messages);
  } catch (error) {
    console.error("Error fetching messages:", error.message);
    res.status(500).json({ error: "Database error while fetching messages." });
  }
});

module.exports = router;
