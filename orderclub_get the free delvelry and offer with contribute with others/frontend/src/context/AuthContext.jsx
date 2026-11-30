import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest } from "../api";

const AuthContext = createContext(null);

// Reads saved user from localStorage so login survives a page refresh
function getSavedUser() {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(getSavedUser);

  // Refreshes user profile (including homePlace) from GET /me
  const refreshMe = useCallback(async () => {
    const activeToken = localStorage.getItem("token");
    if (!activeToken) return null;
    try {
      const me = await apiRequest("/me");
      localStorage.setItem("user", JSON.stringify(me));
      setUser(me);
      return me;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (token) {
      refreshMe();
    }
  }, [token, refreshMe]);

  // Saves token and user to both React state and localStorage, then fetches homePlace
  async function login(newToken, newUser) {
    localStorage.setItem("token", newToken);
    localStorage.setItem("user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    await refreshMe();
  }

  // Clears saved auth data when logging out
  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isLoggedIn: Boolean(token && user),
        login,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
