import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Redirects to /login if not logged in, or to /choose-place if homePlace is not set
export default function ProtectedRoute({ children, requireHomePlace = true }) {
  const { isLoggedIn, user } = useAuth();

  if (!isLoggedIn) {
    return <Navigate to="/login" replace />;
  }

  if (requireHomePlace && !user?.homePlace) {
    return <Navigate to="/choose-place" replace />;
  }

  return children;
}
