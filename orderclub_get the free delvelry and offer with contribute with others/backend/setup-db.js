const fs = require("fs");
const path = require("path");
const pool = require("./db");

// Reads schema.sql and runs it against PostgreSQL to create the items table
async function setupDatabase() {
  try {
    const schemaPath = path.join(__dirname, "schema.sql");
    const sql = fs.readFileSync(schemaPath, "utf8");
    await pool.query(sql);
    console.log("Database table 'items' is ready.");
  } catch (error) {
    console.error("Failed to set up database:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

setupDatabase();
