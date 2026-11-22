# Aurora CS Course Scheduler

**Authors:** Angelo Consorte and Jocelyn Sahagun — CSC3700, Fall 2026, Prof. Lash

CSC3700 semester project (Final Milestone, branch `milestone3`). A React + Vite app that shows the Aurora CS course catalog, tracks completed courses, and shows which courses are available based on prerequisites. Students log in with JWT authentication, and each student sees only their own completion history.

| Layer      | Technology                              | Runs on               |
|------------|-----------------------------------------|-----------------------|
| Front end  | React + Vite + Bootstrap                | http://localhost:5173 |
| Auth API   | Node + Express + bcrypt + jsonwebtoken  | http://localhost:3001 |
| Course API | Node + Express + mysql2 (pool)          | http://localhost:3002 |
| Database   | MySQL (team database)                   | Class MySQL server    |

The AuthServer and the Course API never talk to each other. They share one secret, `ACCESS_TOKEN_SECRET`: the AuthServer signs tokens with it, the Course API verifies them. The React app sends login/register requests to the AuthServer and course/completion requests to the Course API, with the token in the `Authorization: Bearer <token>` header.

## Requirements

- Node.js 20+ and npm
- Access to a MySQL database (host, user, password, database name)

## Running the project

You run three programs at the same time, in three terminals. All paths below are relative to the `course-scheduler/` folder.

```bash
git clone <repo-url>
cd <repo>
git checkout milestone3
cd course-scheduler
```

### 1. Generate the shared secret

Run this once and copy the output:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Create both server `.env` files

```bash
cp auth-server/.env.example auth-server/.env
cp server/.env.example server/.env
```

Fill in both files. `ACCESS_TOKEN_SECRET` must be **the same value** in both. The DB values are the same in both.

`auth-server/.env`

```
ACCESS_TOKEN_SECRET=<the secret from step 1>
PORT=3001
DB_HOST=your_db_host
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=your_db_name
CLIENT_ORIGIN=http://localhost:5173
```

`server/.env`

```
PORT=3002
DB_HOST=your_db_host
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=your_db_name
CLIENT_ORIGIN=http://localhost:5173
ACCESS_TOKEN_SECRET=<the same secret from step 1>
```

### 3. Set up the database

Run these against your database (phpMyAdmin's SQL tab, MySQL Workbench, or the `mysql` CLI):

1. `server/sql/schema.sql` — creates the `users`, `courses`, `prerequisites`, and `completions` tables *(skip if your database already has the M2 tables)*
2. `server/sql/seed.sql` — loads the 10 courses and their prerequisites *(skip if already loaded)*
3. `server/sql/migration.sql` — adds the `password_hash` column to `users`. **Run once.** (If you rerun `schema.sql`, run `migration.sql` again after it.)

With the `mysql` CLI (from `course-scheduler/server`):

```bash
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < sql/schema.sql
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < sql/seed.sql
mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < sql/migration.sql
```

Then create the three test students with bcrypt-hashed passwords:

```bash
cd auth-server
npm install
node util/seed.js        # prints "Users seeded."
```

| Username   | Password      |
|------------|---------------|
| `student1` | `password123` |
| `student2` | `password123` |
| `student3` | `password123` |

`seed.js` replaces every row in `users` (and, through `ON DELETE CASCADE`, every completion), so all three students start with no completed courses.

### 4. Start the AuthServer (terminal 1)

```bash
cd course-scheduler/auth-server
npm install
node server.js
```

Listens on http://localhost:3001.

### 5. Start the Course API (terminal 2)

```bash
cd course-scheduler/server
npm install
npm run dev
```

Listens on http://localhost:3002. Check it with http://localhost:3002/api/courses (open, no token needed).

### 6. Start the React app (terminal 3)

```bash
cd course-scheduler
cp .env.example .env
npm install
npm run dev
```

`.env` must contain:

```
VITE_API_BASE_URL=http://localhost:3002
VITE_AUTH_URL=http://localhost:3001
```

Restart `npm run dev` if you change `.env`. Open http://localhost:5173 — you are redirected to the login page. Log in as `student1` / `password123`.

## API

### AuthServer (port 3001)

| Method | Route       | Body                        | Success                | Errors        |
|--------|-------------|-----------------------------|------------------------|---------------|
| POST   | `/register` | `{ "userName", "password" }` | 201                    | 400, 409      |
| POST   | `/login`    | `{ "userName", "password" }` | 200 `{ accessToken }`  | 400, 401      |

The token payload is `{ id, name, iat, exp }` and expires after 1 hour.

### Course API (port 3002)

🔒 = requires `Authorization: Bearer <token>` (401 if missing, 403 if invalid or expired).

| Method | Route              | Auth | Purpose                                         | Success              | Errors   |
|--------|--------------------|------|-------------------------------------------------|----------------------|----------|
| GET    | `/api/courses`     |      | All courses, each with a `prerequisites` array  | 200                  |          |
| GET    | `/api/courses/:id` |      | One course                                      | 200                  | 404      |
| POST   | `/api/courses`     | 🔒   | Create a course and its prerequisite rows       | 201 + new course     | 400      |
| PUT    | `/api/courses/:id` | 🔒   | Update a course and replace its prerequisites   | 200 + updated course | 400, 404 |
| DELETE | `/api/courses/:id` | 🔒   | Delete a course                                 | 200 + deleted course | 404      |
| GET    | `/api/completions` | 🔒   | The logged-in student's completed course ids    | 200                  |          |
| PUT    | `/api/completions` | 🔒   | Replace the logged-in student's completed list (prereqs enforced) | 200 + saved array | 400 |

The completions routes use `req.user.id` from the token, so each student only ever reads and writes their own rows.

## Testing

### requests.http

`server/requests.http` (WebStorm HTTP Client) covers registration, login, and every protected route with and without a token. Run the **Login** request first: its response handler saves the JWT into `{{token}}`, which the protected requests use. The POST course request saves the new id into `{{newCourseId}}` for the DELETE requests.

### Automated tests

With the AuthServer and Course API running and the users seeded, from `course-scheduler/server`:

```bash
npm test
```

`tests/m3.test.js` checks the project structure and rubric rules (no SQL concatenation, bcrypt before every INSERT, protected routes), then calls every route against the database: register/login, 401/403 without a valid token, per-student completions, prerequisite enforcement, and cascade delete. It restores the data it changed when it finishes.

## Features

- Login and Register pages; JWT stored in `localStorage` under `accessToken`
- `RequireAuth` redirects to `/login` when there is no token or it has expired; an API 401/403 also logs the user out
- Navbar shows **Hi, <name>** and Logout when logged in, Login otherwise; Logout clears the token
- Each student sees only their own completion history
- Catalog and completions loaded from the Express API with the `useFetch` hook (sends the token on every request)
- Courses labeled **Completed**, **Available**, or **Locked**
- A course can only be completed once all its prerequisites are completed
- Unchecking a course also unchecks every course that depends on it
- Filter: All Courses / Completed Only / Remaining
- Progress summary: X of N completed, plus available and locked counts
- **Save** writes completions to MySQL (`PUT /api/completions`, with the token) and shows a success or error message; reloading shows the saved state
- The server rejects any completion list that breaks a prerequisite (400, nothing saved)
- React Router navbar with Home (`/`, protected), About (`/about`, version 3.0.0), Login, and Register pages
