const { Pool } = require("pg");
require("dotenv").config();

// Create a shared connection pool using the DATABASE_URL from .env
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

module.exports = pool;
