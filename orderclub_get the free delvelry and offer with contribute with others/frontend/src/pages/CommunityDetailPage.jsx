import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";
import { createSocket } from "../socket";
import { formatRupees } from "../utils/formatMoney";
import Avatar from "../components/Avatar";
import StatusBadge from "../components/StatusBadge";
import ProgressBar from "../components/ProgressBar";
import LoadingSkeleton from "../components/LoadingSkeleton";

// Shows one community's details, members, group order cards, and a form to create a group order
export default function CommunityDetailPage() {
  const { id } = useParams();
  const { token } = useAuth();

  const [community, setCommunity] = useState(null);
  const [groups, setGroups] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [isLive, setIsLive] = useState(false);

  // New group order form state
  const [title, setTitle] = useState("");
  const [store, setStore] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [pickupPoint, setPickupPoint] = useState("");
  const [deadline, setDeadline] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(
    async (filter = statusFilter, silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setError("");
      try {
        const groupPath =
          filter === "open"
            ? `/communities/${id}/groups?status=open`
            : `/communities/${id}/groups`;

        const [commData, groupsData] = await Promise.all([
          apiRequest(`/communities/${id}`),
          apiRequest(groupPath),
        ]);
        setCommunity(commData);
        setGroups(groupsData);
      } catch (err) {
        setError(err.message);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [id, statusFilter]
  );

  useEffect(() => {
    loadData(statusFilter);
  }, [loadData, statusFilter]);

  // Connect to Socket.IO, join this community's room, and refresh when groups update
  useEffect(() => {
    if (!token) return;
    const socket = createSocket(token);
    let hasConnectedOnce = false;

    function handleConnect() {
      setIsLive(true);
      socket.emit("community:join", { communityId: Number(id) });
      if (hasConnectedOnce) {
        loadData(statusFilter, true);
      }
      hasConnectedOnce = true;
    }

    function handleDisconnect() {
      setIsLive(false);
    }

    function handleGroupsUpdated() {
      loadData(statusFilter, true);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("community:groups-updated", handleGroupsUpdated);

    return () => {
      socket.emit("community:leave", { communityId: Number(id) });
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("community:groups-updated", handleGroupsUpdated);
      socket.disconnect();
    };
  }, [id, token, loadData, statusFilter]);

  async function handleCopyCode() {
    if (!community?.join_code) return;
    try {
      await navigator.clipboard.writeText(community.join_code);
      setCopied(true);
    } catch {
      setFormError("Could not copy automatically. Please copy the code manually.");
    }
  }

  async function handleCreateGroup(event) {
    event.preventDefault();
    setFormError("");

    const parsedTarget = Number(targetAmount);
    const parsedFee = deliveryFee === "" ? 0 : Number(deliveryFee);

    if (!title.trim()) {
      setFormError("Group order title is required.");
      return;
    }
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
      setFormError("Target amount must be greater than 0.");
      return;
    }
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      setFormError("Delivery fee must be 0 or more.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/communities/${id}/groups`, {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          store: store.trim(),
          target_amount: parsedTarget,
          delivery_fee: parsedFee,
          pickup_point: pickupPoint.trim(),
          deadline: deadline ? new Date(deadline).toISOString() : undefined,
        }),
      });
      setTitle("");
      setStore("");
      setTargetAmount("");
      setDeliveryFee("0");
      setPickupPoint("");
      setDeadline("");
      await loadData(statusFilter);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="stack">
        <Link to="/communities" className="back-link">
          ← Back to Communities
        </Link>
        <LoadingSkeleton label="Loading community..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="stack">
        <Link to="/communities" className="back-link">
          ← Back to Communities
        </Link>
        <p className="error-box">{error}</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="row-between">
        <Link to="/communities" className="back-link">
          ← Back to Communities
        </Link>
        <span className={`live-indicator ${isLive ? "is-live" : "is-reconnecting"}`}>
          <span className="live-dot" />
          {isLive ? "Live" : "Reconnecting"}
        </span>
      </div>

      <section className="card card-periwinkle">
        <div className="row-left">
          <Avatar name={community.name} size="lg" />
          <div>
            <h1>{community.name}</h1>
            {community.description && <p className="muted-text">{community.description}</p>}
          </div>
        </div>

        <div className="code-banner">
          <span>
            Join code: <code className="join-code">{community.join_code}</code>
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyCode}>
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>

        <h2>Members ({community.members.length})</h2>
        <ul className="plain-list">
          {community.members.map((m) => (
            <li key={m.id} className="row-item list-row">
              <div className="row-left">
                <Avatar name={m.name} size="sm" />
                <span>{m.name}</span>
              </div>
              <span className="badge badge-surface">{m.role}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="row-between section-head">
          <h2>Group Orders</h2>
          <div className="segmented-control" role="group" aria-label="Filter group orders">
            <button
              type="button"
              className={`seg-btn ${statusFilter === "all" ? "active" : ""}`}
              onClick={() => setStatusFilter("all")}
            >
              All
            </button>
            <button
              type="button"
              className={`seg-btn ${statusFilter === "open" ? "active" : ""}`}
              onClick={() => setStatusFilter("open")}
            >
              Open only
            </button>
          </div>
        </div>

        {groups.length === 0 ? (
          <div className="empty-state">
            <p className="empty-title">No group orders yet</p>
            <p className="muted-text">Start the first one below and share it with your hostel!</p>
          </div>
        ) : (
          <div className="stack">
            {groups.map((g) => (
              <Link key={g.id} to={`/groups/${g.id}`} className="shipment-card">
                <div className="row-between">
                  <div>
                    <strong className="item-title">{g.title}</strong>
                    {g.store && <p className="small-meta">{g.store}</p>}
                  </div>
                  <StatusBadge status={g.status} />
                </div>

                <div className="shipment-progress">
                  <div className="row-between small-meta">
                    <span>
                      <strong>₹{formatRupees(g.total)}</strong> of ₹{formatRupees(g.target_amount)}
                    </span>
                    <span>
                      {g.targetReached
                        ? "Free delivery unlocked!"
                        : `₹${formatRupees(g.remaining)} left`}
                    </span>
                  </div>
                  <ProgressBar total={g.total} target={g.target_amount} />
                </div>

                <div className="row-between small-meta">
                  <span>Leader: {g.leader_name}</span>
                  <span>{g.member_count} participating</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Start a Group Order</h2>
        <form onSubmit={handleCreateGroup} className="stack">
          <div className="field">
            <label htmlFor="grp-title">Title</label>
            <input
              id="grp-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Midnight Blinkit Run"
            />
          </div>

          <div className="field">
            <label htmlFor="grp-store">Store</label>
            <input
              id="grp-store"
              type="text"
              value={store}
              onChange={(e) => setStore(e.target.value)}
              placeholder="e.g. Blinkit or Zomato"
            />
          </div>

          <div className="two-col-inputs">
            <div className="field">
              <label htmlFor="grp-target">Target (₹)</label>
              <input
                id="grp-target"
                type="number"
                step="any"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="1000"
              />
            </div>

            <div className="field">
              <label htmlFor="grp-fee">Delivery Fee (₹)</label>
              <input
                id="grp-fee"
                type="number"
                step="any"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="grp-pickup">Pickup Point</label>
            <input
              id="grp-pickup"
              type="text"
              value={pickupPoint}
              onChange={(e) => setPickupPoint(e.target.value)}
              placeholder="e.g. Hostel Main Gate"
            />
          </div>

          <div className="field">
            <label htmlFor="grp-deadline">Deadline (optional)</label>
            <input
              id="grp-deadline"
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>

          {formError && <p className="error-box">{formError}</p>}

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? "Creating..." : "Start a group order"}
          </button>
        </form>
      </section>
    </div>
  );
}
