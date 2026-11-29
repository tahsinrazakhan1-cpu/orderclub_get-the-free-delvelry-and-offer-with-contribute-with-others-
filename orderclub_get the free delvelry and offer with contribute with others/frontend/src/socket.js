import { io } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

// Creates a Socket.IO connection authenticated with the user's JWT token
export function createSocket(token) {
  return io(API_URL, {
    auth: { token },
  });
}
