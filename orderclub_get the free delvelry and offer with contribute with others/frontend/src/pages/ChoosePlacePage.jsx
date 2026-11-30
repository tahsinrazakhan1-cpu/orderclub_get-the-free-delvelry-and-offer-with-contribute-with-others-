import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";

// Onboarding / place-switcher page: search and join a place, or create a new one
export default function ChoosePlacePage() {
  const { user, refreshMe } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [joinCode, setJoinCode] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createDesc, setCreateDesc] = useState("");
  const [createdInfo, setCreatedInfo] = useState(null);
  const [copied, setCopied] = useState(false);

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Debounced search against GET /places/search?q=
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setError("");
      try {
        const data = await apiRequest(`/places/search?q=${encodeURIComponent(trimmed)}`);
        setResults(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  async function handleJoinSubmit(event) {
    event.preventDefault();
    if (!selectedPlace) return;
    setError("");

    if (!joinCode.trim()) {
      setError("Please enter the join code.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/me/place", {
        method: "POST",
        body: JSON.stringify({
          communityId: selectedPlace.id,
          joinCode: joinCode.trim(),
        }),
      });
      await refreshMe();
      navigate("/home");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    setError("");

    if (!createName.trim()) {
      setError("Place name is required.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest("/me/place", {
        method: "POST",
        body: JSON.stringify({
          create: {
            name: createName.trim(),
            description: createDesc.trim(),
          },
        }),
      });
      await refreshMe();
      setCreatedInfo(data);
      setCopied(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopy() {
    if (!createdInfo?.join_code) return;
    try {
      await navigator.clipboard.writeText(createdInfo.join_code);
      setCopied(true);
    } catch {
      setError("Could not copy automatically. Please copy the code manually.");
    }
  }

  if (createdInfo) {
    return (
      <div className="stack">
        <section className="card card-mint">
          <h1>{createdInfo.homePlace.name} is ready!</h1>
          <p className="muted-text">
            Share this join code with your neighbours so they can join your place:
          </p>
          <div className="code-banner">
            <code className="join-code-lg">{createdInfo.join_code}</code>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleCopy}>
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => navigate("/home")}
          >
            Continue to Home
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="stack">
      <section className="card card-periwinkle">
        <h1>Where do you live?</h1>
        <p className="muted-text">
          Search for your hostel, PG, or apartment to see group orders near you.
        </p>
        {user?.homePlace && (
          <p className="small-meta">
            Current home place: <strong>{user.homePlace.name}</strong>
          </p>
        )}
      </section>

      {error && <p className="error-box">{error}</p>}

      <section className="card">
        <div className="field">
          <label htmlFor="place-search">Search your place</label>
          <input
            id="place-search"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedPlace(null);
            }}
            placeholder="e.g. Hostel Block A"
          />
        </div>

        {searching && <p className="muted-text">Searching...</p>}

        {!searching && query.trim().length >= 2 && results.length === 0 && (
          <p className="muted-text">No matching places found.</p>
        )}

        {results.length > 0 && (
          <div className="stack" style={{ marginTop: "12px" }}>
            {results.map((place) => (
              <button
                key={place.id}
                type="button"
                className={`list-card row-item ${
                  selectedPlace?.id === place.id ? "card-mint" : ""
                }`}
                onClick={() => {
                  setSelectedPlace(place);
                  setError("");
                }}
              >
                <div className="row-left">
                  <Avatar name={place.name} />
                  <div style={{ textAlign: "left" }}>
                    <strong className="item-title">{place.name}</strong>
                    <span className="small-meta">{place.member_count} member(s)</span>
                  </div>
                </div>
                <span className="badge badge-surface">Select</span>
              </button>
            ))}
          </div>
        )}

        {selectedPlace && (
          <form onSubmit={handleJoinSubmit} className="stack" style={{ marginTop: "16px" }}>
            <div className="field">
              <label htmlFor="place-join-code">
                Enter join code for <strong>{selectedPlace.name}</strong>
              </label>
              <input
                id="place-join-code"
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="6-character code"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              {submitting ? "Joining..." : "Join & Set Home Place"}
            </button>
          </form>
        )}
      </section>

      <section className="card">
        {!showCreate ? (
          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={() => setShowCreate(true)}
          >
            My place isn&apos;t listed, create it
          </button>
        ) : (
          <form onSubmit={handleCreateSubmit} className="stack">
            <h2>Create Your Place</h2>
            <div className="field">
              <label htmlFor="create-place-name">Place Name</label>
              <input
                id="create-place-name"
                type="text"
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="e.g. Zenith Hostel"
              />
            </div>
            <div className="field">
              <label htmlFor="create-place-desc">Description (optional)</label>
              <input
                id="create-place-desc"
                type="text"
                value={createDesc}
                onChange={(e) => setCreateDesc(e.target.value)}
                placeholder="Late night snacks & groceries"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
              {submitting ? "Creating..." : "Create Place"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
