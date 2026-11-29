import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

// Live group chat panel: loads last 50 messages, supports loading older ones, and sends/receives live
export default function GroupChat({ groupId, socket }) {
  const { user } = useAuth();

  const [messages, setMessages] = useState([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState("");
  const [chatError, setChatError] = useState("");

  const bottomRef = useRef(null);
  const shouldScrollRef = useRef(true);

  // Load the latest 50 messages when the group page opens
  useEffect(() => {
    let cancelled = false;

    async function loadMessages() {
      setLoadingInitial(true);
      setChatError("");
      try {
        const data = await apiRequest(`/groups/${groupId}/messages`);
        if (!cancelled) {
          shouldScrollRef.current = true;
          setMessages(data);
          setHasOlder(data.length === 50);
        }
      } catch (err) {
        if (!cancelled) {
          setChatError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoadingInitial(false);
        }
      }
    }

    loadMessages();
    return () => {
      cancelled = true;
    };
  }, [groupId]);

  // Listen for live incoming chat messages and chat errors from the socket
  useEffect(() => {
    if (!socket) return;

    function handleNewMessage(msg) {
      if (String(msg.groupId) !== String(groupId)) return;
      shouldScrollRef.current = true;
      setMessages((prev) => [...prev, msg]);
    }

    function handleChatError(err) {
      setChatError(err?.message || "Could not send message.");
    }

    socket.on("chat:message", handleNewMessage);
    socket.on("chat:error", handleChatError);

    return () => {
      socket.off("chat:message", handleNewMessage);
      socket.off("chat:error", handleChatError);
    };
  }, [socket, groupId]);

  // Auto-scroll to the newest message whenever messages are loaded or received
  useEffect(() => {
    if (shouldScrollRef.current && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  async function handleLoadOlder() {
    if (messages.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    setChatError("");
    shouldScrollRef.current = false;

    try {
      const oldestId = messages[0].id;
      const older = await apiRequest(`/groups/${groupId}/messages?before=${oldestId}`);
      setMessages((prev) => [...older, ...prev]);
      setHasOlder(older.length === 50);
    } catch (err) {
      setChatError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  function handleSend(event) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !socket) return;

    setChatError("");
    socket.emit("chat:send", { groupId: Number(groupId), body: trimmed });
    setText("");
  }

  return (
    <section className="card chat-panel">
      <div className="row-between section-head">
        <h2>Group Chat</h2>
        {hasOlder && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleLoadOlder}
            disabled={loadingOlder}
          >
            {loadingOlder ? "Loading..." : "Load older messages"}
          </button>
        )}
      </div>

      {loadingInitial ? (
        <p className="muted-text">Loading chat...</p>
      ) : (
        <div className="chat-messages">
          {messages.length === 0 ? (
            <p className="muted-text center-text">
              No messages yet. Coordinate pickup or payments here!
            </p>
          ) : (
            messages.map((msg) => {
              const isMine = msg.userId === user.id;
              const timeText = msg.createdAt
                ? new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "";

              return (
                <div
                  key={msg.id}
                  className={`chat-bubble ${isMine ? "chat-mine" : "chat-other"}`}
                >
                  <div className="chat-meta">
                    <span>{isMine ? "You" : msg.userName}</span>
                    <span>{timeText}</span>
                  </div>
                  <div className="chat-body">{msg.body}</div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      )}

      {chatError && <p className="error-box">{chatError}</p>}

      <form onSubmit={handleSend} className="chat-bar">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message your group..."
          maxLength={500}
        />
        <button
          type="submit"
          className="chat-send-btn"
          disabled={!text.trim()}
          aria-label="Send message"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </form>
    </section>
  );
}
