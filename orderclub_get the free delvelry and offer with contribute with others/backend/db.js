const { Pool } = require("pg");
require("dotenv").config();

const connectionString = process.env.DATABASE_URL || "";
const isLocal =
  connectionString.includes("localhost") || connectionString.includes("127.0.0.1");

// Create a shared connection pool using DATABASE_URL; enable SSL for Supabase/remote hosts
const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

module.exports = pool;
