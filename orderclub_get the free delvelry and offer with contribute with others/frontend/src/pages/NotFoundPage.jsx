import { Link } from "react-router-dom";

// Friendly 404 screen for unknown URLs
export default function NotFoundPage() {
  return (
    <div className="card card-periwinkle empty-state">
      <h1>404 — Page Not Found</h1>
      <p className="muted-text">
        Looks like this order took a wrong turn. Let&apos;s get you back!
      </p>
      <Link to="/communities" className="btn btn-primary">
        Back to Communities
      </Link>
    </div>
  );
}
