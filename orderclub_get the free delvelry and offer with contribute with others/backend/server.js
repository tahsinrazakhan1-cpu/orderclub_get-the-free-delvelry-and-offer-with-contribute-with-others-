require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("./db");
const requireAuth = require("./middleware/auth");
const communitiesRouter = require("./routes/communities");
const groupsRouter = require("./routes/groups");
const paymentsRouter = require("./routes/payments");
const placesRouter = require("./routes/places");
const setupSocket = require("./socket");

const app = express();
const server = http.createServer(app);
const PORT = 3000;

// Attach Socket.IO to the HTTP server and make io accessible to routes
const io = setupSocket(server);
app.set("io", io);

// Target order value in rupees (change this number to update the goal)
const TARGET_AMOUNT = 1000;

// Allow requests from browser frontends and parse incoming JSON bodies
app.use(cors());
app.use(express.json());

// Converts a database row so price is returned as a JavaScript number (pg returns NUMERIC as a string)
function formatItem(row) {
  return {
    id: row.id,
    member: row.member,
    name: row.name,
    price: Number(row.price),
    quantity: row.quantity,
  };
}

// Health-check route to confirm the API server is alive
app.get("/", (req, res) => {
  res.send("Group Order API is running");
});

// Registers a new user after validating inputs and hashing their password
app.post("/signup", async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const email =
    typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!name) {
    return res.status(400).json({ error: "Name is required." });
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }

  if (password.length < 6) {
    return res.status(400).json({
      error: "Password must be at least 6 characters long.",
    });
  }

  try {
    const existing = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
      [name, email, passwordHash]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("Error during signup:", error.message);
    res.status(500).json({ error: "Database error during signup." });
  }
});

// Checks email and password, and returns a 7-day JWT token on success
app.post("/login", async (req, res) => {
  const email =
    typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!email || !password) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  try {
    const result = await pool.query(
      "SELECT id, name, email, password_hash FROM users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Error during login:", error.message);
    res.status(500).json({ error: "Database error during login." });
  }
});

// Protected route that returns the currently logged-in user's details and homePlace
app.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.home_community_id, c.name AS home_name, cm.role AS home_role
      FROM users u
      LEFT JOIN communities c ON c.id = u.home_community_id
      LEFT JOIN community_members cm ON cm.community_id = u.home_community_id AND cm.user_id = u.id
      WHERE u.id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    const row = result.rows[0];
    res.json({
      id: row.id,
      name: row.name,
      email: row.email,
      homePlace: row.home_community_id
        ? { id: row.home_community_id, name: row.home_name, role: row.home_role }
        : null,
    });
  } catch (error) {
    console.error("Error fetching current user:", error.message);
    res.status(500).json({ error: "Database error while fetching user." });
  }
});

// Mount community, group order, payment, and place/feed routes
app.use("/communities", communitiesRouter);
app.use("/", groupsRouter);
app.use("/", paymentsRouter);
app.use("/", placesRouter);

// Returns all items stored in the database, ordered by id
app.get("/items", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, member, name, price, quantity FROM items ORDER BY id ASC"
    );
    const items = result.rows.map(formatItem);
    res.json(items);
  } catch (error) {
    console.error("Error fetching items:", error.message);
    res.status(500).json({ error: "Database error while fetching items." });
  }
});

// Validates input, inserts a new item into PostgreSQL, and returns it
app.post("/items", async (req, res) => {
  const rawMember = req.body.member;
  const rawName = req.body.name;
  const member = typeof rawMember === "string" ? rawMember.trim() : "";
  const name = typeof rawName === "string" ? rawName.trim() : "";
  const price = Number(req.body.price);
  const quantity = Number(req.body.quantity);

  if (!member || !name) {
    return res.status(400).json({
      error: "Both member and name are required and cannot be empty.",
    });
  }

  if (!Number.isFinite(price) || price <= 0) {
    return res.status(400).json({
      error: "Price must be a number greater than 0.",
    });
  }

  if (!Number.isFinite(quantity) || quantity < 1) {
    return res.status(400).json({
      error: "Quantity must be a number of at least 1.",
    });
  }

  try {
    const result = await pool.query(
      "INSERT INTO items (member, name, price, quantity) VALUES ($1, $2, $3, $4) RETURNING id, member, name, price, quantity",
      [member, name, price, quantity]
    );
    res.status(201).json(formatItem(result.rows[0]));
  } catch (error) {
    console.error("Error adding item:", error.message);
    res.status(500).json({ error: "Database error while adding item." });
  }
});

// Deletes an item by id from PostgreSQL, or returns 404 if not found
app.delete("/items/:id", async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return res.status(404).json({
      error: `Item with id ${req.params.id} not found.`,
    });
  }

  try {
    const result = await pool.query(
      "DELETE FROM items WHERE id = $1 RETURNING id, member, name, price, quantity",
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: `Item with id ${req.params.id} not found.`,
      });
    }

    res.json({
      message: "Item removed successfully.",
      item: formatItem(result.rows[0]),
    });
  } catch (error) {
    console.error("Error deleting item:", error.message);
    res.status(500).json({ error: "Database error while deleting item." });
  }
});

// Computes combined total, target status, and per-member subtotals using SQL
app.get("/summary", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT member, SUM(price * quantity) AS subtotal FROM items GROUP BY member ORDER BY member ASC"
    );

    let total = 0;
    const memberSubtotals = {};

    result.rows.forEach((row) => {
      const subtotal = Number(row.subtotal);
      memberSubtotals[row.member] = subtotal;
      total += subtotal;
    });

    const remaining = Math.max(TARGET_AMOUNT - total, 0);
    const targetReached = total >= TARGET_AMOUNT;

    res.json({
      total: total,
      target: TARGET_AMOUNT,
      remaining: remaining,
      targetReached: targetReached,
      memberSubtotals: memberSubtotals,
    });
  } catch (error) {
    console.error("Error calculating summary:", error.message);
    res.status(500).json({ error: "Database error while calculating summary." });
  }
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
