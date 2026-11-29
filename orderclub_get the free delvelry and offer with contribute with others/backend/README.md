# Community Group Order — Backend API

Simple in-memory Express API for the Community Group Ordering Platform (Piece 2).

## Prerequisites

- [Node.js](https://nodejs.org/) installed on your machine.

## How to Run

1. Open a terminal and move into the `backend` folder:
   ```bash
   cd backend
   ```

2. Install dependencies (`express` and `cors`):
   ```bash
   npm install
   ```

3. Start the server:
   ```bash
   npm start
   ```

You should see:

```text
Server running on port 3000
```

The API will be available at `http://localhost:3000`.

## Viewing Data in Supabase

1. Open your project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. **Table Editor:** Click **Table Editor** in the left sidebar to browse rows in `users`, `communities`, `community_members`, `group_orders`, `cart_items`, `payments`, `messages`, and `items`.
3. **SQL Editor:** Click **SQL Editor** in the left sidebar to run custom `SELECT` queries.

### Security Rules

- Keep `DATABASE_URL` and `JWT_SECRET` **only** in `backend/.env` (which is listed in `.gitignore`). Never put database passwords or Supabase keys in `frontend/` or committed files.
- Row Level Security (RLS) is enabled on every table in `public` with **no** public (`anon`) policies, so nobody can read your tables via Supabase's public REST API. Your Express backend connects as the database owner via `DATABASE_URL` and still has full access.
- Never return or log `password_hash` in any API route or script.
