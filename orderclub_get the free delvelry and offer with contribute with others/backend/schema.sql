CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY,
  member TEXT NOT NULL,
  name TEXT NOT NULL,
  price NUMERIC NOT NULL,
  quantity INTEGER NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS communities (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  join_code TEXT UNIQUE NOT NULL,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS community_members (
  community_id INTEGER REFERENCES communities(id),
  user_id INTEGER REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (community_id, user_id)
);

CREATE TABLE IF NOT EXISTS group_orders (
  id SERIAL PRIMARY KEY,
  community_id INTEGER REFERENCES communities(id),
  title TEXT NOT NULL,
  store TEXT,
  target_amount NUMERIC NOT NULL,
  delivery_fee NUMERIC DEFAULT 0,
  pickup_point TEXT,
  deadline TIMESTAMP,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'locked', 'ordered', 'delivered')),
  leader_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id SERIAL PRIMARY KEY,
  group_order_id INTEGER REFERENCES group_orders(id),
  user_id INTEGER REFERENCES users(id),
  name TEXT NOT NULL,
  price NUMERIC NOT NULL,
  quantity INTEGER NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  group_order_id INTEGER REFERENCES group_orders(id),
  user_id INTEGER REFERENCES users(id),
  amount_owed NUMERIC NOT NULL,
  paid BOOLEAN DEFAULT FALSE,
  paid_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (group_order_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  group_order_id INTEGER REFERENCES group_orders(id),
  user_id INTEGER REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS home_community_id INTEGER REFERENCES communities(id);
ALTER TABLE communities ADD COLUMN IF NOT EXISTS name_normalized TEXT;

WITH normalized AS (
  SELECT
    id,
    LOWER(REGEXP_REPLACE(TRIM(name), '[^a-zA-Z0-9]', '', 'g')) AS base_norm,
    ROW_NUMBER() OVER (
      PARTITION BY LOWER(REGEXP_REPLACE(TRIM(name), '[^a-zA-Z0-9]', '', 'g'))
      ORDER BY id ASC
    ) AS rn
  FROM communities
)
UPDATE communities c
SET name_normalized = CASE
  WHEN n.rn = 1 AND n.base_norm <> '' THEN n.base_norm
  ELSE n.base_norm || c.id::text
END
FROM normalized n
WHERE c.id = n.id AND (c.name_normalized IS NULL OR c.name_normalized = '');

CREATE UNIQUE INDEX IF NOT EXISTS idx_communities_name_normalized ON communities(name_normalized);

UPDATE users u
SET home_community_id = sub.community_id
FROM (
  SELECT DISTINCT ON (user_id) user_id, community_id
  FROM community_members
  ORDER BY user_id, joined_at ASC
) sub
WHERE u.id = sub.user_id AND u.home_community_id IS NULL;
