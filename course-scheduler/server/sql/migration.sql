-- server/sql/migration.sql
-- Final Milestone: run ONCE on a database that already has the M2 schema.
-- Then run `node util/seed.js` from auth-server/ to create the hashed users.
ALTER TABLE users ADD COLUMN password_hash VARCHAR(60) NOT NULL AFTER username;
