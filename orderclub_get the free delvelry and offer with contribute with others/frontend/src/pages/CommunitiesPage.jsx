import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api";
import Avatar from "../components/Avatar";
import LoadingSkeleton from "../components/LoadingSkeleton";

// Lists the user's communities and provides forms to create or join a community
export default function CommunitiesPage() {
  const [communities, setCommunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create community form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [createdCommunity, setCreatedCommunity] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Join community form state
  const [joinCode, setJoinCode] = useState("");
  const [actionError, setActionError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function loadCommunities() {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/communities");
      setCommunities(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCommunities();
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    setActionError("");
    setCreatedCommunity(null);

    if (!name.trim()) {
      setActionError("Community name is required.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest("/communities", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
        }),
      });
      setCreatedCommunity(data);
      setCopiedCode(false);
      setName("");
      setDescription("");
      await loadCommunities();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoin(event) {
    event.preventDefault();
    setActionError("");

    if (!joinCode.trim()) {
      setActionError("Please enter a join code.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/communities/join", {
        method: "POST",
        body: JSON.stringify({ join_code: joinCode.trim() }),
      });
      setJoinCode("");
      await loadCommunities();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
    } catch {
      setActionError("Could not copy automatically. Please copy the code manually.");
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="section-head">
          <h1>My Communities</h1>
          <p className="muted-text">Pick a hostel or group to start ordering together.</p>
        </div>

        {loading && <LoadingSkeleton label="Loading your communities..." />}
        {error && <p className="error-box">{error}</p>}

        {!loading && !error && communities.length === 0 && (
          <div className="empty-state">
            <p className="empty-title">No communities yet</p>
            <p className="muted-text">Create one below or join your hostel with a code!</p>
          </div>
        )}

        {!loading && !error && communities.length > 0 && (
          <div className="stack">
            {communities.map((c) => (
              <Link key={c.id} to={`/communities/${c.id}`} className="list-card">
                <div className="row-item">
                  <div className="row-left">
                    <Avatar name={c.name} />
                    <div>
                      <strong className="item-title">{c.name}</strong>
                      <p className="small-meta">{c.member_count} member(s)</p>
                      {c.description && <p className="small-meta">{c.description}</p>}
                    </div>
                  </div>
                  <span className="badge badge-periwinkle">{c.role}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {actionError && <p className="error-box">{actionError}</p>}

      {createdCommunity && (
        <section className="card card-mint">
          <p className="small-label">Community created! Share this join code</p>
          <div className="row-between">
            <code className="join-code-lg">{createdCommunity.join_code}</code>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleCopyCode(createdCommunity.join_code)}
            >
              {copiedCode ? "Copied!" : "Copy"}
            </button>
          </div>
        </section>
      )}

      <section className="card">
        <h2>Create a Community</h2>
        <form onSubmit={handleCreate} className="stack">
          <div className="field">
            <label htmlFor="comm-name">Community Name</label>
            <input
              id="comm-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Hostel Block A"
            />
          </div>

          <div className="field">
            <label htmlFor="comm-desc">Description (optional)</label>
            <input
              id="comm-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Late night snacks & groceries"
            />
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? "Creating..." : "Create Community"}
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Join with a Code</h2>
        <form onSubmit={handleJoin} className="stack">
          <div className="field">
            <label htmlFor="join-code">Join Code</label>
            <input
              id="join-code"
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="e.g. A1B2C3"
            />
          </div>

          <button type="submit" className="btn btn-secondary btn-full" disabled={submitting}>
            {submitting ? "Joining..." : "Join Community"}
          </button>
        </form>
      </section>
    </div>
  );
}
