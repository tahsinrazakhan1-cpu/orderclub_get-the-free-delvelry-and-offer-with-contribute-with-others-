import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";
import { createSocket } from "../socket";
import { formatRupees } from "../utils/formatMoney";
import Avatar from "../components/Avatar";
import StatusBadge from "../components/StatusBadge";
import ProgressBar from "../components/ProgressBar";
import StatusStepper from "../components/StatusStepper";
import LoadingSkeleton from "../components/LoadingSkeleton";
import GroupChat from "../components/GroupChat";

// Main group order screen: mint summary card, status stepper, items, leader controls, payments, and live chat
export default function GroupDetailPage() {
  const { id } = useParams();
  const { user, token } = useAuth();

  const [group, setGroup] = useState(null);
  const [paymentData, setPaymentData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [socket, setSocket] = useState(null);
  const [isLive, setIsLive] = useState(false);

  // Add item form state
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemQty, setItemQty] = useState("1");

  const loadGroup = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setError("");
      try {
        const groupData = await apiRequest(`/groups/${id}`);
        setGroup(groupData);

        // Only fetch payments once the order has been locked
        if (groupData.status !== "open") {
          const payments = await apiRequest(`/groups/${id}/payments`);
          setPaymentData(payments);
        } else {
          setPaymentData(null);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  // Connect to Socket.IO, join this group's room, and refetch when updates arrive
  useEffect(() => {
    if (!token) return;
    const newSocket = createSocket(token);
    setSocket(newSocket);
    let hasConnectedOnce = false;

    function handleConnect() {
      setIsLive(true);
      newSocket.emit("group:join", { groupId: Number(id) });
      if (hasConnectedOnce) {
        loadGroup(true);
      }
      hasConnectedOnce = true;
    }

    function handleDisconnect() {
      setIsLive(false);
    }

    function handleGroupUpdated() {
      loadGroup(true);
    }

    newSocket.on("connect", handleConnect);
    newSocket.on("disconnect", handleDisconnect);
    newSocket.on("group:updated", handleGroupUpdated);

    return () => {
      newSocket.emit("group:leave", { groupId: Number(id) });
      newSocket.off("connect", handleConnect);
      newSocket.off("disconnect", handleDisconnect);
      newSocket.off("group:updated", handleGroupUpdated);
      newSocket.disconnect();
    };
  }, [id, token, loadGroup]);

  async function handleAddItem(event) {
    event.preventDefault();
    setActionError("");

    const price = Number(itemPrice);
    const quantity = Number(itemQty);

    if (!itemName.trim()) {
      setActionError("Item name is required.");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setActionError("Price must be greater than 0.");
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setActionError("Quantity must be a whole number of at least 1.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/groups/${id}/items`, {
        method: "POST",
        body: JSON.stringify({ name: itemName.trim(), price, quantity }),
      });
      setItemName("");
      setItemPrice("");
      setItemQty("1");
      await loadGroup();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveItem(itemId) {
    setActionError("");
    setSubmitting(true);
    try {
      await apiRequest(`/cart-items/${itemId}`, { method: "DELETE" });
      await loadGroup();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLockOrder() {
    const confirmed = window.confirm(
      "Lock this group order? After locking, nobody can add or remove items and payment shares will be calculated."
    );
    if (!confirmed) return;

    setActionError("");
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${id}/lock`, { method: "POST" });
      await loadGroup();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(nextStatus) {
    setActionError("");
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadGroup();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTogglePaid(targetUserId, nextPaid) {
    setActionError("");
    setSubmitting(true);
    try {
      await apiRequest(`/groups/${id}/payments/${targetUserId}/mark-paid`, {
        method: "POST",
        body: JSON.stringify({ paid: nextPaid }),
      });
      await loadGroup();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !group) {
    return (
      <div className="stack">
        <Link to="/communities" className="back-link">
          ← Back
        </Link>
        <LoadingSkeleton label="Loading group order..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="stack">
        <Link to="/communities" className="back-link">
          ← Back
        </Link>
        <p className="error-box">{error}</p>
      </div>
    );
  }

  const isLeader = group.leader_id === user.id;
  const subtotalEntries = Object.entries(group.memberSubtotals || {});
  const myPayment = paymentData?.payments?.find((p) => p.user_id === user.id);

  return (
    <div className="stack">
      <div className="row-between">
        <Link to={`/communities/${group.community_id}`} className="back-link">
          ← Back to Community
        </Link>
        <div className="nav-right">
          <span className={`live-indicator ${isLive ? "is-live" : "is-reconnecting"}`}>
            <span className="live-dot" />
            {isLive ? "Live" : "Reconnecting"}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadGroup()}
            disabled={loading || submitting}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Jura-inspired mint summary card with big Splitwise-style total */}
      <section className="card card-mint">
        <div className="row-between">
          <div>
            <p className="mint-eyebrow">{group.store || "Group Order"}</p>
            <h1>{group.title}</h1>
          </div>
          <StatusBadge status={group.status} />
        </div>

        <div className="money-hero">
          <span className="money-big">₹{formatRupees(group.total)}</span>
          <span className="money-target">of ₹{formatRupees(group.target_amount)}</span>
        </div>

        <ProgressBar total={group.total} target={group.target_amount} />

        <p className="mint-status-line">
          {group.targetReached
            ? "Free delivery unlocked! Target reached!"
            : `₹${formatRupees(group.remaining)} remaining to reach target`}
        </p>

        {group.delivery_fee > 0 && (
          <p className="mint-fee-note">Delivery fee: ₹{formatRupees(group.delivery_fee)}</p>
        )}

        <div className="meta-trio">
          <div>
            <span className="meta-label">Leader</span>
            <strong className="meta-value">{group.leader_name}</strong>
          </div>
          <div>
            <span className="meta-label">Pickup</span>
            <strong className="meta-value">{group.pickup_point || "TBD"}</strong>
          </div>
          <div>
            <span className="meta-label">Deadline</span>
            <strong className="meta-value">
              {group.deadline
                ? new Date(group.deadline).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "None"}
            </strong>
          </div>
        </div>
      </section>

      {/* Display-only tracking stepper */}
      <section className="card">
        <h2>Order Status</h2>
        <StatusStepper status={group.status} />
      </section>

      {actionError && <p className="error-box">{actionError}</p>}

      {isLeader && (
        <section className="card card-periwinkle">
          <h2>Leader Controls</h2>
          <div className="stack">
            {group.status === "open" && (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={handleLockOrder}
                disabled={submitting}
              >
                Lock order
              </button>
            )}

            {group.status === "locked" && (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => handleStatusChange("ordered")}
                disabled={submitting}
              >
                Mark as Ordered
              </button>
            )}

            {group.status === "ordered" && (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => handleStatusChange("delivered")}
                disabled={submitting}
              >
                Mark as Delivered
              </button>
            )}

            {group.status === "delivered" && (
              <p className="muted-text">This group order has been delivered.</p>
            )}
          </div>
        </section>
      )}

      {group.status !== "open" && paymentData && (
        <section className="card">
          <div className="row-between section-head">
            <h2>Payments</h2>
            <span className="small-meta">Grand Total: ₹{formatRupees(paymentData.grandTotal)}</span>
          </div>

          {myPayment && (
            <div className="owe-banner">
              <span>You owe</span>
              <strong>₹{formatRupees(myPayment.amount_owed)}</strong>
              <span className={`badge ${myPayment.paid ? "badge-mint" : "badge-pink"}`}>
                {myPayment.paid ? "Paid" : "Pending"}
              </span>
            </div>
          )}

          {/* Splitwise-inspired two-column summary */}
          <div className="split-summary">
            <div className="split-col">
              <span className="split-label">COLLECTED</span>
              <span className="split-pill split-pill-mint">
                ₹{formatRupees(paymentData.totalCollected)}
              </span>
            </div>
            <div className="split-divider" />
            <div className="split-col">
              <span className="split-label">PENDING</span>
              <span className="split-pill split-pill-pink">
                ₹{formatRupees(paymentData.totalPending)}
              </span>
            </div>
          </div>

          <ul className="plain-list">
            {paymentData.payments.map((p) => {
              const isMine = p.user_id === user.id;
              return (
                <li
                  key={p.user_id}
                  className={`row-item list-row ${isMine ? "my-row" : ""}`}
                >
                  <div className="row-left">
                    <Avatar name={p.name} />
                    <div>
                      <strong className="item-title">
                        {p.name}
                        {isMine ? " (You)" : ""}
                      </strong>
                      <div className="row-inline">
                        <span className="money-inline">₹{formatRupees(p.amount_owed)}</span>
                        <span className={`badge ${p.paid ? "badge-mint" : "badge-pink"}`}>
                          {p.paid ? "Paid" : "Pending"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isLeader && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={submitting}
                      onClick={() => handleTogglePaid(p.user_id, !p.paid)}
                    >
                      {p.paid ? "Mark unpaid" : "Mark paid"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Items ({group.items.length})</h2>
        {group.items.length === 0 ? (
          <div className="empty-state">
            <p className="empty-title">No items yet</p>
            <p className="muted-text">Add the first item below to kick off this order!</p>
          </div>
        ) : (
          <ul className="plain-list">
            {group.items.map((item) => {
              const canRemove =
                group.status === "open" && (item.user_id === user.id || isLeader);
              const lineTotal = item.price * item.quantity;

              return (
                <li key={item.id} className="row-item list-row">
                  <div className="row-left">
                    <Avatar name={item.member_name} />
                    <div>
                      <strong className="item-title">{item.name}</strong>
                      <p className="small-meta">
                        by {item.member_name} • {item.quantity} × ₹{formatRupees(item.price)}
                      </p>
                    </div>
                  </div>

                  <div className="row-right-amount">
                    <strong className="line-total">₹{formatRupees(lineTotal)}</strong>
                    {canRemove && (
                      <button
                        type="button"
                        className="btn btn-danger btn-xs"
                        disabled={submitting}
                        onClick={() => handleRemoveItem(item.id)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {group.status === "open" && (
        <section className="card card-add-item">
          <h2>Add to Cart</h2>
          <form onSubmit={handleAddItem} className="stack">
            <div className="field">
              <label htmlFor="item-name">Item Name</label>
              <input
                id="item-name"
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Veg Momos"
              />
            </div>

            <div className="two-col-inputs">
              <div className="field">
                <label htmlFor="item-price">Price (₹)</label>
                <input
                  id="item-price"
                  type="number"
                  step="any"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="150"
                />
              </div>

              <div className="field">
                <label htmlFor="item-qty">Quantity</label>
                <input
                  id="item-qty"
                  type="number"
                  step="1"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-full add-expense-bar" disabled={submitting}>
              {submitting ? "Adding..." : "+ Add item"}
            </button>
          </form>
        </section>
      )}

      <section className="card">
        <h2>Member Subtotals</h2>
        {subtotalEntries.length === 0 ? (
          <p className="muted-text">Subtotals will appear once members add items.</p>
        ) : (
          <div className="subtotal-chips">
            {subtotalEntries.map(([memberName, subtotal]) => (
              <div key={memberName} className="subtotal-chip">
                <span>{memberName}</span>
                <strong>₹{formatRupees(subtotal)}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      <GroupChat groupId={id} socket={socket} />
    </div>
  );
}
