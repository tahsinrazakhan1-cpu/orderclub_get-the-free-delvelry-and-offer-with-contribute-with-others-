// Read the backend API address from frontend/.env in one place
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

// Wraps fetch: adds JSON headers, attaches the JWT token if logged in, and throws readable server errors
export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem("token");

  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  // Try parsing JSON; fall back to null if the response has no JSON body
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = data?.error || data?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}
