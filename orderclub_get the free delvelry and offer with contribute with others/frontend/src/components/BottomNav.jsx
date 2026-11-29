import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Floating black pill bottom bar (inspired by Jura) linking only to existing routes
export default function BottomNav() {
  const { isLoggedIn, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isLoggedIn) return null;

  const onCommunities = location.pathname.startsWith("/communities");

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      <Link
        to="/communities"
        className={`bottom-nav-item ${onCommunities ? "active" : ""}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5 9.5V20h14V9.5" />
        </svg>
        <span>Communities</span>
      </Link>

      <button type="button" className="bottom-nav-item" onClick={handleLogout}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        <span>Logout</span>
      </button>
    </nav>
  );
}
