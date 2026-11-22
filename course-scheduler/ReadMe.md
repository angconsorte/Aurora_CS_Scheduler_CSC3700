# Aurora CS Course Scheduler (Final Milestone)

React + Vite front end, AuthServer (JWT), Node/Express Course API, MySQL database.

**Authors:** Angelo Consorte and Jocelyn Sahagun

See the main [README](../README.md) at the repository root for full run instructions, the API reference, and tests.

Quick start (three terminals, after filling in `auth-server/.env` and `server/.env` with the same `ACCESS_TOKEN_SECRET`, and running `server/sql/migration.sql`):

```
cd auth-server && npm install && node util/seed.js && node server.js   # :3001
cd server && npm install && npm run dev                                 # :3002
npm install && npm run dev                                              # :5173
```
