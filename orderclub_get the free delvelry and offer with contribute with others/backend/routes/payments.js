const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/auth");
const { isCommunityMember } = require("../helpers/membership");

const router = express.Router();

// Fetches all payments for a group along with collected, pending, and grand totals
async function getPaymentSummary(groupOrderId) {
  const result = await pool.query(
    `SELECT p.user_id, u.name, p.amount_owed, p.paid, p.paid_at
    FROM payments p
    JOIN users u ON u.id = p.user_id
    WHERE p.group_order_id = $1
    ORDER BY p.user_id ASC`,
    [groupOrderId]
  );

  let collectedPaise = 0;
  let pendingPaise = 0;

  const payments = result.rows.map((row) => {
    const amountOwed = Number(row.amount_owed);
    const paise = Math.round(amountOwed * 100);
    if (row.paid) {
      collectedPaise += paise;
    } else {
      pendingPaise += paise;
    }

    return {
      user_id: row.user_id,
      name: row.name,
      amount_owed: amountOwed,
      paid: row.paid,
      paid_at: row.paid_at,
    };
  });

  return {
    payments: payments,
    totalCollected: collectedPaise / 100,
    totalPending: pendingPaise / 100,
    grandTotal: (collectedPaise + pendingPaise) / 100,
  };
}

// POST /groups/:id/lock — leader locks the group order and splits delivery fee in paise
router.post("/groups/:id/lock", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId < 1) {
    return res.status(404).json({ error: "Group order not found." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const groupResult = await client.query(
      "SELECT id, community_id, status, leader_id, target_amount, delivery_fee FROM group_orders WHERE id = $1 FOR UPDATE",
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Group order not found." });
    }

    const group = groupResult.rows[0];
    if (group.leader_id !== req.user.id) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Only the group leader can lock this order." });
    }

    if (group.status !== "open") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Only an open group order can be locked." });
    }

    const memberTotalsResult = await client.query(
      `SELECT user_id, SUM(price * quantity) AS subtotal
      FROM cart_items
      WHERE group_order_id = $1
      GROUP BY user_id
      ORDER BY user_id ASC`,
      [groupId]
    );

    if (memberTotalsResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Cannot lock an empty group order" });
    }

    // Lock the group order
    await client.query("UPDATE group_orders SET status = 'locked' WHERE id = $1", [groupId]);

    // Split delivery fee in whole paise so shares add up exactly
    const deliveryFeePaise = Math.round(Number(group.delivery_fee || 0) * 100);
    const memberCount = memberTotalsResult.rows.length;
    const baseSharePaise = Math.floor(deliveryFeePaise / memberCount);
    const remainderPaise = deliveryFeePaise % memberCount;

    let itemsTotalPaise = 0;

    for (let i = 0; i < memberCount; i++) {
      const row = memberTotalsResult.rows[i];
      const subtotalPaise = Math.round(Number(row.subtotal) * 100);
      itemsTotalPaise += subtotalPaise;

      const extraPaise = i < remainderPaise ? 1 : 0;
      const amountOwed = (subtotalPaise + baseSharePaise + extraPaise) / 100;

      await client.query(
        "INSERT INTO payments (group_order_id, user_id, amount_owed) VALUES ($1, $2, $3)",
        [groupId, row.user_id, amountOwed]
      );
    }

    await client.query("COMMIT");

    const summary = await getPaymentSummary(groupId);
    const itemsTotal = itemsTotalPaise / 100;

    const io = req.app.get("io");
    if (io) {
      io.to(`group:${groupId}`).emit("group:updated", { groupId });
      io.to(`community:${group.community_id}`).emit("community:groups-updated", {
        communityId: group.community_id,
      });
    }

    res.json({
      status: "locked",
      payments: summary.payments,
      grandTotal: summary.grandTotal,
      targetReached: itemsTotal >= Number(group.target_amount),
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error locking group order:", error.message);
    res.status(500).json({ error: "Database error while locking group order." });
  } finally {
    client.release();
  }
});

// GET /groups/:id/payments — community members view everyone's payment status
router.get("/groups/:id/payments", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId < 1) {
    return res.status(404).json({ error: "Group order not found." });
  }

  try {
    const groupResult = await pool.query(
      "SELECT id, community_id, status FROM group_orders WHERE id = $1",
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

    if (group.status === "open") {
      return res.status(400).json({
        error: "Payments are created when the leader locks the order",
      });
    }

    const summary = await getPaymentSummary(groupId);
    res.json(summary);
  } catch (error) {
    console.error("Error fetching payments:", error.message);
    res.status(500).json({ error: "Database error while fetching payments." });
  }
});

// POST /groups/:id/payments/:userId/mark-paid — leader marks a member's payment as paid or unpaid
router.post("/groups/:id/payments/:userId/mark-paid", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  const targetUserId = Number(req.params.userId);
  if (
    !Number.isInteger(groupId) ||
    groupId < 1 ||
    !Number.isInteger(targetUserId) ||
    targetUserId < 1
  ) {
    return res.status(404).json({ error: "Payment record not found." });
  }

  let paid = true;
  if (req.body.paid !== undefined) {
    if (typeof req.body.paid !== "boolean") {
      return res.status(400).json({ error: "paid must be true or false." });
    }
    paid = req.body.paid;
  }

  try {
    const groupResult = await pool.query(
      "SELECT id, leader_id FROM group_orders WHERE id = $1",
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({ error: "Group order not found." });
    }

    if (groupResult.rows[0].leader_id !== req.user.id) {
      return res.status(403).json({
        error: "Only the group leader can update payment status.",
      });
    }

    const updateResult = await pool.query(
      `UPDATE payments
      SET paid = $1, paid_at = CASE WHEN $1 THEN NOW() ELSE NULL END
      WHERE group_order_id = $2 AND user_id = $3
      RETURNING id, group_order_id, user_id, amount_owed, paid, paid_at`,
      [paid, groupId, targetUserId]
    );

    if (updateResult.rows.length === 0) {
      return res.status(404).json({ error: "Payment record not found for this user." });
    }

    const updatedPayment = {
      ...updateResult.rows[0],
      amount_owed: Number(updateResult.rows[0].amount_owed),
    };

    const summary = await getPaymentSummary(groupId);

    const io = req.app.get("io");
    if (io) {
      io.to(`group:${groupId}`).emit("group:updated", { groupId });
    }

    res.json({
      payment: updatedPayment,
      totalCollected: summary.totalCollected,
      totalPending: summary.totalPending,
      grandTotal: summary.grandTotal,
    });
  } catch (error) {
    console.error("Error updating payment:", error.message);
    res.status(500).json({ error: "Database error while updating payment." });
  }
});

// POST /groups/:id/status — leader advances order status: locked -> ordered -> delivered
router.post("/groups/:id/status", requireAuth, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId < 1) {
    return res.status(404).json({ error: "Group order not found." });
  }

  const nextStatus =
    typeof req.body.status === "string" ? req.body.status.trim() : "";

  const allowedTransitions = {
    locked: "ordered",
    ordered: "delivered",
  };

  try {
    const groupResult = await pool.query(
      "SELECT id, leader_id, status FROM group_orders WHERE id = $1",
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({ error: "Group order not found." });
    }

    const group = groupResult.rows[0];
    if (group.leader_id !== req.user.id) {
      return res.status(403).json({ error: "Only the group leader can update status." });
    }

    if (allowedTransitions[group.status] !== nextStatus) {
      return res.status(400).json({
        error: `Cannot move status from '${group.status}' to '${nextStatus}'. Allowed moves: locked -> ordered -> delivered.`,
      });
    }

    const updateResult = await pool.query(
      `UPDATE group_orders
      SET status = $1
      WHERE id = $2
      RETURNING id, community_id, title, store, target_amount, delivery_fee, pickup_point, deadline, status, leader_id, created_at`,
      [nextStatus, groupId]
    );

    const updated = updateResult.rows[0];

    const io = req.app.get("io");
    if (io) {
      io.to(`group:${groupId}`).emit("group:updated", { groupId });
      io.to(`community:${updated.community_id}`).emit("community:groups-updated", {
        communityId: updated.community_id,
      });
    }

    res.json({
      ...updated,
      target_amount: Number(updated.target_amount),
      delivery_fee: Number(updated.delivery_fee),
    });
  } catch (error) {
    console.error("Error updating group order status:", error.message);
    res.status(500).json({ error: "Database error while updating status." });
  }
});

module.exports = router;
