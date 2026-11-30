import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";
import { createSocket } from "../socket";
import { formatRupees } from "../utils/formatMoney";
import ProgressBar from "../components/ProgressBar";
import LoadingSkeleton from "../components/LoadingSkeleton";

const STORE_FILTERS = [
  "All",
  "Blinkit",
  "Zomato",
  "Swiggy Instamart",
  "Zepto",
  "Amazon",
  "Other",
];

// Home feed of open group orders in the user's home place
export default function HomePage() {
  const { user, token } = useAuth();
  const homePlace = user?.homePlace;

  const [feed, setFeed] = useState([]);
  const [storeFilter, setStoreFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isLive, setIsLive] = useState(false);

  // Create group order form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState("");
  const [store, setStore] = useState("Blinkit");
  const [customStore, setCustomStore] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [pickupPoint, setPickupPoint] = useState("");
  const [deadline, setDeadline] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadFeed = useCallback(
    async (filter = storeFilter, silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const path =
          filter && filter !== "All"
            ? `/feed?store=${encodeURIComponent(filter)}`
            : "/feed";
        const data = await apiRequest(path);
        setFeed(data);
      } catch (err) {
        setError(err.message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [storeFilter]
  );

  useEffect(() => {
    if (homePlace?.id) {
      loadFeed(storeFilter);
    }
  }, [homePlace?.id, storeFilter, loadFeed]);

  // Live refresh when any group in the home place is created or updated
  useEffect(() => {
    if (!token || !homePlace?.id) return;
    const socket = createSocket(token);
    let hasConnectedOnce = false;

    function handleConnect() {
      setIsLive(true);
      socket.emit("community:join", { communityId: homePlace.id });
      if (hasConnectedOnce) {
        loadFeed(storeFilter, true);
      }
      hasConnectedOnce = true;
    }

    function handleDisconnect() {
      setIsLive(false);
    }

    function handleGroupsUpdated() {
      loadFeed(storeFilter, true);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("community:groups-updated", handleGroupsUpdated);

    return () => {
      socket.emit("community:leave", { communityId: homePlace.id });
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("community:groups-updated", handleGroupsUpdated);
      socket.disconnect();
    };
  }, [token, homePlace?.id, storeFilter, loadFeed]);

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
    if (store === "Other" && customStore.trim().length > 30) {
      setFormError("Custom store name must be 30 characters or fewer.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/communities/${homePlace.id}/groups`, {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          store,
          custom_store: store === "Other" ? customStore.trim() : undefined,
          target_amount: parsedTarget,
          delivery_fee: parsedFee,
          pickup_point: pickupPoint.trim(),
          deadline: deadline ? new Date(deadline).toISOString() : undefined,
        }),
      });
      setTitle("");
      setStore("Blinkit");
      setCustomStore("");
      setTargetAmount("");
      setDeliveryFee("0");
      setPickupPoint("");
      setDeadline("");
      setShowCreateForm(false);
      await loadFeed(storeFilter);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="stack">
      <section className="card card-periwinkle">
        <div className="row-between">
          <div>
            <p className="mint-eyebrow">Home Place</p>
            <h1>{homePlace?.name}</h1>
          </div>
          <Link to="/choose-place" className="btn btn-secondary btn-sm">
            Change
          </Link>
        </div>

        <div className="row-between" style={{ marginTop: "8px" }}>
          <span className={`live-indicator ${isLive ? "is-live" : "is-reconnecting"}`}>
            <span className="live-dot" />
            {isLive ? "Live" : "Reconnecting"}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadFeed(storeFilter)}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </section>

      <button
        type="button"
        className="btn btn-primary btn-full"
        onClick={() => setShowCreateForm((prev) => !prev)}
      >
        {showCreateForm ? "Close form" : "+ Start a group order"}
      </button>

      {showCreateForm && (
        <section className="card">
          <h2>Start a Group Order in {homePlace?.name}</h2>
          <form onSubmit={handleCreateGroup} className="stack">
            <div className="field">
              <label htmlFor="home-grp-title">Title</label>
              <input
                id="home-grp-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Midnight Snacks"
              />
            </div>

            <div className="field">
              <label htmlFor="home-grp-store">Store</label>
              <select
                id="home-grp-store"
                className="select-input"
                value={store}
                onChange={(e) => setStore(e.target.value)}
              >
                <option value="Blinkit">Blinkit</option>
                <option value="Zomato">Zomato</option>
                <option value="Swiggy Instamart">Swiggy Instamart</option>
                <option value="Zepto">Zepto</option>
                <option value="Amazon">Amazon</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {store === "Other" && (
              <div className="field">
                <label htmlFor="home-grp-custom-store">Custom Store Name (max 30 chars)</label>
                <input
                  id="home-grp-custom-store"
                  type="text"
                  maxLength={30}
                  value={customStore}
                  onChange={(e) => setCustomStore(e.target.value)}
                  placeholder="e.g. BigBasket"
                />
              </div>
            )}

            <div className="two-col-inputs">
              <div className="field">
                <label htmlFor="home-grp-target">Target (₹)</label>
                <input
                  id="home-grp-target"
                  type="number"
                  step="any"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="1000"
                />
              </div>
              <div className="field">
                <label htmlFor="home-grp-fee">Delivery Fee (₹)</label>
                <input
                  id="home-grp-fee"
                  type="number"
                  step="any"
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="home-grp-pickup">Pickup Point</label>
              <input
                id="home-grp-pickup"
                type="text"
                value={pickupPoint}
                onChange={(e) => setPickupPoint(e.target.value)}
                placeholder="e.g. Main Gate"
              />
            </div>

            <div className="field">
              <label htmlFor="home-grp-deadline">Deadline (optional)</label>
              <input
                id="home-grp-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>

            {formError && <p className="error-box">{formError}</p>}

            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              {submitting ? "Creating..." : "Create Group Order"}
            </button>
          </form>
        </section>
      )}

      <div className="filter-chips" role="group" aria-label="Filter by store">
        {STORE_FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            className={`chip-btn ${storeFilter === s ? "active" : ""}`}
            onClick={() => setStoreFilter(s)}
          >
            {s}
          </button>
        ))}
      </div>

      {loading && <LoadingSkeleton label="Loading open orders..." />}
      {error && <p className="error-box">{error}</p>}

      {!loading && !error && feed.length === 0 && (
        <section className="card empty-state">
          <p className="empty-title">No orders in {homePlace?.name} yet.</p>
          <p className="muted-text">Start the first one!</p>
        </section>
      )}

      {!loading && !error && feed.length > 0 && (
        <div className="stack">
          {feed.map((order) => (
            <div key={order.id} className="card">
              <div className="row-between">
                <p className="small-meta">
                  <strong>{order.leader_name}</strong> started a{" "}
                  <strong>{order.store || "Group"}</strong> order
                </p>
                {order.closingSoon && (
                  <span className="badge badge-pink">Closing soon</span>
                )}
              </div>

              <h2 style={{ marginTop: "6px" }}>{order.title}</h2>

              <div className="row-between small-meta">
                <span>
                  <strong>₹{formatRupees(order.total)}</strong> of ₹
                  {formatRupees(order.target_amount)}
                </span>
                <span>
                  {order.targetReached
                    ? "Free delivery unlocked"
                    : `₹${formatRupees(order.remaining)} left`}
                </span>
              </div>

              <ProgressBar total={order.total} target={order.target_amount} />

              <div className="row-between" style={{ marginTop: "10px" }}>
                <span className="small-meta">{order.member_count} participating</span>
                <Link to={`/groups/${order.id}`} className="btn btn-primary btn-sm">
                  Join
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
