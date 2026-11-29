const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const pool = require("./db");
const { isCommunityMember } = require("./helpers/membership");

// Tracks the last chat message timestamp per user for simple 1-msg/sec rate limiting
const lastMessageTimeByUser = new Map();

// Attaches Socket.IO to the HTTP server with JWT auth, rooms, and group chat
function setupSocket(httpServer) {
  const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      methods: ["GET", "POST"],
    },
  });

  // Reject any socket connection that does not provide a valid JWT token
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error("Authentication required."));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = {
        id: decoded.id,
        name: decoded.name,
        email: decoded.email,
      };
      next();
    } catch {
      next(new Error("Invalid or expired token."));
    }
  });

  io.on("connection", (socket) => {
    // Join a group order room only if the user belongs to that group's community
    socket.on("group:join", async ({ groupId } = {}) => {
      const parsedId = Number(groupId);
      if (!Number.isInteger(parsedId) || parsedId < 1) {
        return socket.emit("error:message", { message: "Invalid group ID." });
      }

      try {
        const groupResult = await pool.query(
          "SELECT community_id FROM group_orders WHERE id = $1",
          [parsedId]
        );
        if (groupResult.rows.length === 0) {
          return socket.emit("error:message", { message: "Group order not found." });
        }

        const isMember = await isCommunityMember(
          groupResult.rows[0].community_id,
          socket.user.id
        );
        if (!isMember) {
          return socket.emit("error:message", {
            message: "You are not allowed to join this group room.",
          });
        }

        socket.join(`group:${parsedId}`);
      } catch (error) {
        console.error("Socket group:join error:", error.message);
        socket.emit("error:message", { message: "Database error while joining group." });
      }
    });

    socket.on("group:leave", ({ groupId } = {}) => {
      const parsedId = Number(groupId);
      if (Number.isInteger(parsedId) && parsedId > 0) {
        socket.leave(`group:${parsedId}`);
      }
    });

    // Join a community room only if the user is a member of that community
    socket.on("community:join", async ({ communityId } = {}) => {
      const parsedId = Number(communityId);
      if (!Number.isInteger(parsedId) || parsedId < 1) {
        return socket.emit("error:message", { message: "Invalid community ID." });
      }

      try {
        const isMember = await isCommunityMember(parsedId, socket.user.id);
        if (!isMember) {
          return socket.emit("error:message", {
            message: "You are not allowed to join this community room.",
          });
        }

        socket.join(`community:${parsedId}`);
      } catch (error) {
        console.error("Socket community:join error:", error.message);
        socket.emit("error:message", { message: "Database error while joining community." });
      }
    });

    socket.on("community:leave", ({ communityId } = {}) => {
      const parsedId = Number(communityId);
      if (Number.isInteger(parsedId) && parsedId > 0) {
        socket.leave(`community:${parsedId}`);
      }
    });

    // Handle live chat messages (works even after the group order is locked)
    socket.on("chat:send", async ({ groupId, body } = {}) => {
      const parsedId = Number(groupId);
      if (!Number.isInteger(parsedId) || parsedId < 1) {
        return socket.emit("chat:error", { message: "Invalid group ID." });
      }

      const trimmedBody = typeof body === "string" ? body.trim() : "";
      if (!trimmedBody) {
        return socket.emit("chat:error", { message: "Message cannot be empty." });
      }
      if (trimmedBody.length > 500) {
        return socket.emit("chat:error", {
          message: "Message is too long (maximum 500 characters).",
        });
      }

      // Simple rate limit: ~1 message per second per user
      const now = Date.now();
      const lastSent = lastMessageTimeByUser.get(socket.user.id) || 0;
      if (now - lastSent < 1000) {
        return socket.emit("chat:error", {
          message: "You are sending messages too fast. Please wait a second.",
        });
      }
      lastMessageTimeByUser.set(socket.user.id, now);

      try {
        const groupResult = await pool.query(
          "SELECT community_id FROM group_orders WHERE id = $1",
          [parsedId]
        );
        if (groupResult.rows.length === 0) {
          return socket.emit("chat:error", { message: "Group order not found." });
        }

        const isMember = await isCommunityMember(
          groupResult.rows[0].community_id,
          socket.user.id
        );
        if (!isMember) {
          return socket.emit("chat:error", {
            message: "You are not a member of this community.",
          });
        }

        const insertResult = await pool.query(
          `INSERT INTO messages (group_order_id, user_id, body)
          VALUES ($1, $2, $3)
          RETURNING id, group_order_id, user_id, body, created_at`,
          [parsedId, socket.user.id, trimmedBody]
        );

        const row = insertResult.rows[0];
        io.to(`group:${parsedId}`).emit("chat:message", {
          id: row.id,
          groupId: row.group_order_id,
          userId: row.user_id,
          userName: socket.user.name,
          body: row.body,
          createdAt: row.created_at,
        });
      } catch (error) {
        console.error("Socket chat:send error:", error.message);
        socket.emit("chat:error", { message: "Database error while sending message." });
      }
    });
  });

  return io;
}

module.exports = setupSocket;
