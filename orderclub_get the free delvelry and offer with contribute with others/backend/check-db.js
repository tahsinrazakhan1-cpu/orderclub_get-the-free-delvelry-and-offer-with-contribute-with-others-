const pool = require("./db");

const TABLES = [
  "items",
  "users",
  "communities",
  "community_members",
  "group_orders",
  "cart_items",
  "payments",
  "messages",
];

// Connects to PostgreSQL/Supabase and prints each table's row count (never prints passwords or hashes)
async function checkDatabase() {
  try {
    for (const table of TABLES) {
      const result = await pool.query(`SELECT COUNT(*) AS count FROM ${table}`);
      console.log(`${table}: ${result.rows[0].count} row(s)`);
    }
    console.log("Connected to Supabase OK");
  } catch (error) {
    console.error("Database connection check failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

checkDatabase();
