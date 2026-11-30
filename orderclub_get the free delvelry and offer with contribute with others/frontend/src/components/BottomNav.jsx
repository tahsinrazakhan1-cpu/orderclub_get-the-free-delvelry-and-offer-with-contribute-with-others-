import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Floating black pill bottom bar: Home, Communities, Logout
export default function BottomNav() {
  const { isLoggedIn, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isLoggedIn) return null;

  const onHome = location.pathname.startsWith("/home");
  const onCommunities = location.pathname.startsWith("/communities");

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      <Link to="/home" className={`bottom-nav-item ${onHome ? "active" : ""}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5 9.5V20h14V9.5" />
        </svg>
        <span>Home</span>
      </Link>

      <Link
        to="/communities"
        className={`bottom-nav-item ${onCommunities ? "active" : ""}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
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
