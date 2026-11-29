const { io } = require("socket.io-client");

const BASE_URL = "http://localhost:3000";

function check(label, passed, details = "") {
  const status = passed ? "PASS" : "FAIL";
  console.log(`[${status}] ${label}${details ? " — " + details : ""}`);
  if (!passed) {
    process.exitCode = 1;
  }
}

async function request(method, path, body = null, token = null) {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const options = { method, headers };
  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, options);
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function signupAndLogin(name, email, password) {
  await request("POST", "/signup", { name, email, password });
  const loginRes = await request("POST", "/login", { email, password });
  return loginRes.data;
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = io(BASE_URL, {
      auth: token ? { token } : {},
      reconnection: false,
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", (err) => {
      socket.close();
      reject(err);
    });
  });
}

function waitForEvent(socket, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);

    function handler(payload) {
      clearTimeout(timer);
      resolve(payload);
    }

    socket.once(eventName, handler);
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTests() {
  const unique = Date.now();
  const password = "password123";

  // 1. Sign up and log in Aarav (leader), Priya, and Meera (not in the community)
  const aarav = await signupAndLogin("Aarav", `aarav.${unique}@example.com`, password);
  const priya = await signupAndLogin("Priya", `priya.${unique}@example.com`, password);
  const meera = await signupAndLogin("Meera", `meera.${unique}@example.com`, password);

  const commRes = await request(
    "POST",
    "/communities",
    { name: "Hostel Block E", description: "Realtime test" },
    aarav.token
  );
  const communityId = commRes.data?.id;
  await request(
    "POST",
    "/communities/join",
    { join_code: commRes.data?.join_code },
    priya.token
  );
  const groupRes = await request(
    "POST",
    `/communities/${communityId}/groups`,
    { title: "Live Pizza Order", store: "Dominos", target_amount: 1000, delivery_fee: 40 },
    aarav.token
  );
  const groupId = groupRes.data?.id;
  check(
    "Setup: Aarav, Priya, Meera + community + group created",
    Boolean(aarav?.token && priya?.token && meera?.token && groupId)
  );

  // 2. A socket without a token is rejected
  let rejectedWithoutToken = false;
  try {
    const badSocket = await connectSocket(null);
    badSocket.close();
  } catch {
    rejectedWithoutToken = true;
  }
  check("Socket without token is rejected", rejectedWithoutToken);

  // 3. Connect Aarav, Priya, and Meera sockets
  const aaravSocket = await connectSocket(aarav.token);
  const priyaSocket = await connectSocket(priya.token);
  const meeraSocket = await connectSocket(meera.token);

  try {
    // Meera's socket connects but cannot join the group room
    const meeraErrorPromise = waitForEvent(meeraSocket, "error:message");
    meeraSocket.emit("group:join", { groupId });
    const meeraError = await meeraErrorPromise;
    check("Meera cannot join group room", Boolean(meeraError?.message));

    // 4. Aarav and Priya join the group room
    aaravSocket.emit("group:join", { groupId });
    priyaSocket.emit("group:join", { groupId });
    await delay(150);

    // 5. When Priya adds an item over REST, Aarav's socket receives "group:updated"
    const aaravUpdatePromise = waitForEvent(aaravSocket, "group:updated");
    await request(
      "POST",
      `/groups/${groupId}/items`,
      { name: "Paneer Pizza", price: 300, quantity: 1 },
      priya.token
    );
    const aaravUpdate = await aaravUpdatePromise;
    check(
      "Aarav receives group:updated when Priya adds an item",
      aaravUpdate?.groupId === groupId
    );

    // 6. When Aarav locks the group, Priya's socket receives "group:updated"
    const priyaUpdatePromise = waitForEvent(priyaSocket, "group:updated");
    await request("POST", `/groups/${groupId}/lock`, null, aarav.token);
    const priyaUpdate = await priyaUpdatePromise;
    check(
      "Priya receives group:updated when Aarav locks the group",
      priyaUpdate?.groupId === groupId
    );

    // 7. Priya sends a chat message; Aarav & Priya receive "chat:message"; Meera receives nothing
    let meeraReceivedChat = false;
    meeraSocket.on("chat:message", () => {
      meeraReceivedChat = true;
    });

    const aaravMsgPromise = waitForEvent(aaravSocket, "chat:message");
    const priyaMsgPromise = waitForEvent(priyaSocket, "chat:message");
    priyaSocket.emit("chat:send", { groupId, body: "Hey Aarav, I will pay via UPI!" });

    const [aaravMsg, priyaMsg] = await Promise.all([aaravMsgPromise, priyaMsgPromise]);
    await delay(150);
    check(
      "Aarav and Priya receive chat:message; Meera receives nothing",
      aaravMsg?.body === "Hey Aarav, I will pay via UPI!" &&
        priyaMsg?.userName === "Priya" &&
        !meeraReceivedChat
    );

    // 8. Empty and 501-character messages are rejected
    await delay(1050);
    const emptyErrPromise = waitForEvent(priyaSocket, "chat:error");
    priyaSocket.emit("chat:send", { groupId, body: "   " });
    const emptyErr = await emptyErrPromise;

    const longErrPromise = waitForEvent(priyaSocket, "chat:error");
    priyaSocket.emit("chat:send", { groupId, body: "a".repeat(501) });
    const longErr = await longErrPromise;

    check(
      "Empty and 501-character messages are rejected",
      Boolean(emptyErr?.message && longErr?.message)
    );

    // 9. Sending messages too fast triggers the limit error
    await delay(1050);
    const firstMsgPromise = waitForEvent(priyaSocket, "chat:message");
    priyaSocket.emit("chat:send", { groupId, body: "First message" });
    await firstMsgPromise;

    const rateErrPromise = waitForEvent(priyaSocket, "chat:error");
    priyaSocket.emit("chat:send", { groupId, body: "Second too fast" });
    const rateErr = await rateErrPromise;
    check("Sending messages too fast triggers limit error", Boolean(rateErr?.message));

    // 10. GET /groups/:id/messages returns saved messages in order, and 403 for Meera
    const msgsRes = await request("GET", `/groups/${groupId}/messages`, null, aarav.token);
    const meeraMsgsRes = await request("GET", `/groups/${groupId}/messages`, null, meera.token);
    check(
      "GET /groups/:id/messages returns messages in order (200) and 403 for Meera",
      msgsRes.status === 200 &&
        msgsRes.data?.length === 2 &&
        msgsRes.data[0]?.body === "Hey Aarav, I will pay via UPI!" &&
        msgsRes.data[1]?.body === "First message" &&
        meeraMsgsRes.status === 403
    );
  } finally {
    aaravSocket.close();
    priyaSocket.close();
    meeraSocket.close();
  }
}

runTests().catch((error) => {
  console.error("Realtime test script failed:", error.message);
  process.exitCode = 1;
});
