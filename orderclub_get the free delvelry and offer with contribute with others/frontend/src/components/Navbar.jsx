import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Avatar from "./Avatar";

// Top bar showing OrderClub brand, logged-in user's name, and Logout button
export default function Navbar() {
  const { user, isLoggedIn, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/communities" className="brand">
          OrderClub
        </Link>

        {isLoggedIn && (
          <div className="nav-right">
            <div className="nav-user-pill">
              <Avatar name={user.name} size="sm" />
              <span className="nav-user">{user.name}</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
