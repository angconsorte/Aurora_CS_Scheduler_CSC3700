// server/tests/m3.test.js
// Final Milestone acceptance tests. Run with BOTH servers running
// (auth-server on 3001, server on 3002) and the users seeded (auth-server: node util/seed.js):
//   npm test
// Part 1 checks project structure and rubric rules in the source.
// Part 2 calls every API route against the real database, then restores
// the completions and course 7 exactly as they were before the run.
const { test, describe, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execSync } = require('node:child_process')

const SERVER = path.join(__dirname, '..')
const CLIENT = path.join(SERVER, '..')
const BASE = (process.env.API_URL || 'http://localhost:3002') + '/api'
const AUTH = process.env.AUTH_URL || 'http://localhost:3001'
const ORIGIN = 'http://localhost:5173'

const read = rel => fs.readFileSync(path.join(CLIENT, rel), 'utf8')
const exists = rel => fs.existsSync(path.join(CLIENT, rel))

async function login(userName, password = 'password123') {
    const res = await api('POST', `${AUTH}/login`, { userName, password })
    assert.equal(res.status, 200, `login ${userName}: ${JSON.stringify(res.body)}`)
    return res.body.accessToken
}

async function api(method, url, body, token) {
    const res = await fetch((url.startsWith('http') ? '' : BASE) + url, {
        method,
        headers: {
            'Content-Type': 'application/json', Origin: ORIGIN,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers }
}

const isCourseShape = c =>
    Number.isInteger(c.id) && typeof c.number === 'string' && typeof c.title === 'string' &&
    Number.isInteger(c.credits) && 'description' in c &&
    Array.isArray(c.prerequisites) && c.prerequisites.every(Number.isInteger)

// ------------------------------------------------------------------
describe('Part 1: project structure and rubric rules', () => {
    test('required server files exist', () => {
        for (const f of [
            'server/sql/schema.sql', 'server/sql/seed.sql',
            'server/routes/courses.js', 'server/routes/completions.js',
            'server/util/database.js', 'server/util/courseData.js', 'server/util/validateCourse.js',
            'server/server.js', 'server/requests.http', 'server/.env.example', 'server/package.json',
            'server/util/authenticateToken.js', 'server/sql/migration.sql',
            'auth-server/server.js', 'auth-server/util/database.js', 'auth-server/util/seed.js',
            'auth-server/.env.example', 'auth-server/package.json',
            'src/pages/LoginPage.jsx', 'src/pages/RegisterPage.jsx', 'src/components/RequireAuth.jsx',
        ]) assert.ok(exists(f), `missing ${f}`)
    })

    test('JSON Server db/ folder is removed', () => {
        assert.ok(!exists('db'), 'db/ folder should be deleted')
    })

    test('.env files and node_modules are git-ignored and not tracked', () => {
        const tracked = execSync('git ls-files', { cwd: CLIENT }).toString().split('\n')
        for (const f of ['.env', 'server/.env', 'auth-server/.env', 'auth-server/node_modules']) {
            assert.ok(!tracked.includes(f), `${f} is committed`)
            execSync(`git check-ignore -q ${f}`, { cwd: CLIENT }) // throws if not ignored
        }
        assert.ok(!tracked.some(f => f.includes('node_modules/')), 'node_modules is committed')
    })

    test('.env.example files have every required key and the new ports', () => {
        const keys = ['PORT', 'DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'CLIENT_ORIGIN', 'ACCESS_TOKEN_SECRET']
        for (const f of ['server/.env.example', 'auth-server/.env.example']) {
            const example = read(f)
            for (const key of keys) assert.match(example, new RegExp(`^${key}=`, 'm'), `${f} missing ${key}`)
        }
        assert.match(read('server/.env.example'), /^PORT=3002$/m)
        assert.match(read('auth-server/.env.example'), /^PORT=3001$/m)
        const client = read('.env.example')
        assert.match(client, /^VITE_API_BASE_URL=http:\/\/localhost:3002$/m)
        assert.match(client, /^VITE_AUTH_URL=http:\/\/localhost:3001$/m)
    })

    test('migration.sql adds password_hash VARCHAR(60) to users', () => {
        assert.match(read('server/sql/migration.sql'),
            /ALTER TABLE users ADD COLUMN password_hash VARCHAR\(60\) NOT NULL/)
    })

    test('auth-server hashes with bcrypt before INSERT and signs { id, name } for 1h', () => {
        const s = read('auth-server/server.js')
        assert.match(s, /app\.post\('\/register'/)
        assert.match(s, /app\.post\('\/login'/)
        assert.match(s, /bcrypt\.hash\(password, 10\)[\s\S]*INSERT INTO users/)
        assert.match(s, /bcrypt\.compare\(/)
        assert.match(s, /jwt\.sign\(\s*\{ id: user\.id, name: user\.username \}/)
        assert.match(s, /expiresIn: '1h'/)
        assert.match(read('auth-server/util/seed.js'), /bcrypt\.hash\(pw, 10\)/)
    })

    test('schema.sql defines the four tables with ON DELETE CASCADE foreign keys', () => {
        const sql = read('server/sql/schema.sql')
        for (const t of ['users', 'courses', 'prerequisites', 'completions']) {
            assert.match(sql, new RegExp(`CREATE TABLE ${t}`), `missing table ${t}`)
        }
        assert.equal((sql.match(/ON DELETE CASCADE/g) || []).length, 4)
    })

    test('server.js: CORS restricted to CLIENT_ORIGIN, express.json, routers under /api, no routes', () => {
        const s = read('server/server.js')
        assert.match(s, /cors\(\{\s*origin:\s*process\.env\.CLIENT_ORIGIN\s*\}\)/)
        assert.match(s, /express\.json\(\)/)
        assert.equal((s.match(/app\.use\('\/api',\s*\w+\)/g) || []).length, 2, 'both routers mounted under /api')
        assert.doesNotMatch(s, /app\.(get|post|put|delete)\(/, 'routes must not be defined in server.js')
    })

    test('routes use express.Router, the shared pool, the given helpers, and validateCourse', () => {
        const courses = read('server/routes/courses.js')
        const completions = read('server/routes/completions.js')
        for (const src of [courses, completions]) {
            assert.match(src, /express\.Router\(\)/)
            assert.match(src, /require\('\.\.\/util\/database'\)/)
            assert.doesNotMatch(src, /createPool|createConnection/, 'routes must not create connections')
        }
        assert.match(courses, /getCoursesWithPrereqs/)
        assert.match(courses, /require\('\.\.\/util\/validateCourse'\)/)
        assert.equal((courses.match(/validateCourse\(req\.body\)/g) || []).length, 2, 'POST and PUT share validateCourse')
        assert.match(completions, /replaceCompletions\(pool, userId,/)
    })

    test('completions.js: no USER_ID, both routes use authenticateToken and req.user.id', () => {
        const src = read('server/routes/completions.js')
        assert.doesNotMatch(src, /USER_ID/)
        assert.match(src, /router\.get\('\/completions', authenticateToken,/)
        assert.match(src, /router\.put\('\/completions', authenticateToken,/)
        assert.equal((src.match(/req\.user\.id/g) || []).length, 2)
        assert.match(src, /WHERE user_id = \?/)
    })

    test('courses.js: GET open, POST/PUT/DELETE use authenticateToken', () => {
        const src = read('server/routes/courses.js')
        assert.match(src, /router\.get\('\/courses', async/)
        assert.match(src, /router\.get\('\/courses\/:id', async/)
        assert.match(src, /router\.post\('\/courses', authenticateToken,/)
        assert.match(src, /router\.put\('\/courses\/:id', authenticateToken,/)
        assert.match(src, /router\.delete\('\/courses\/:id', authenticateToken,/)
    })

    test('no SQL is built by concatenating values (template literals or +)', () => {
        for (const f of ['server/routes/courses.js', 'server/routes/completions.js', 'auth-server/server.js']) {
            const src = read(f)
            const queries = src.match(/pool\.(query|execute)\(([\s\S]*?)\)/g) || []
            for (const q of queries) {
                assert.doesNotMatch(q, /`[^`]*\$\{/, `template literal in SQL in ${f}: ${q}`)
                assert.doesNotMatch(q, /['"]\s*\+\s*\w/, `string concatenation in SQL in ${f}: ${q}`)
            }
        }
    })

    test('React: token in localStorage, Bearer header, RequireAuth on /, no JSON Server port', () => {
        const files = execSync('git ls-files src; git ls-files -o --exclude-standard src', { cwd: CLIENT })
            .toString().split('\n').filter(f => /\.(jsx?|tsx?)$/.test(f))
        const all = files.map(f => read(f)).join('\n')
        assert.match(all, /localStorage\.(getItem|setItem|removeItem)\(KEY|localStorage\.getItem\('accessToken'\)/)
        assert.match(all, /Bearer \$\{token\}/)
        assert.match(all, /VITE_AUTH_URL\}?\/login|\$\{AUTH_URL\}\/login/)
        assert.match(all, /\$\{AUTH_URL\}\/register/)
        assert.match(read('src/App.jsx'), /<RequireAuth>\s*<HomePage \/>\s*<\/RequireAuth>/)
        assert.match(read('src/components/RequireAuth.jsx'), /<Navigate to="\/login" replace \/>/)
        assert.match(read('src/hooks/useFetch.js'), /authHeader\(\)/)
        assert.match(read('src/pages/HomePage.jsx'), /authHeader\(\)/)
        assert.doesNotMatch(all, /3333/)
        assert.match(read('src/hooks/useFetch.js'), /import\.meta\.env\.VITE_API_BASE_URL/)
        const home = read('src/pages/HomePage.jsx')
        assert.match(home, /useFetch\('\/api\/courses'\)/)
        assert.match(home, /useFetch\('\/api\/completions'\)/)
        assert.match(home, /method: 'PUT'/)
    })

    test('About page shows version 3.0.0', () => {
        assert.equal(JSON.parse(read('package.json')).version, '3.0.0')
        assert.match(read('src/pages/AboutPage.jsx'), /version/)
    })

    test('requests.http covers the 10 required auth test cases', () => {
        const http = read('server/requests.http')
        const has = (re, msg) => assert.match(http, re, msg)
        has(/^POST \{\{authUrl\}\}\/register$/m, 'register')
        has(/^POST \{\{authUrl\}\}\/login$/m, 'login')
        has(/client\.global\.set\("token"/, 'login saves the token')
        // "(401)" request with no Authorization header, and a request with the token
        const noToken = (method, path) =>
            new RegExp(`^###[^\\n]*\\(401\\)\\s*\\n${method} \\{\\{baseUrl\\}\\}${path}\\n(?!Authorization)(Content-Type[^\\n]*\\n)?(?!Authorization)`, 'm')
        const withToken = (method, path) =>
            new RegExp(`^${method} \\{\\{baseUrl\\}\\}${path}\\n(Content-Type[^\\n]*\\n)?Authorization: Bearer \\{\\{token\\}\\}`, 'm')
        for (const [m, p] of [['GET', '/completions'], ['PUT', '/completions'], ['POST', '/courses'],
            ['DELETE', '/courses/\\{\\{newCourseId\\}\\}']]) {
            has(noToken(m, p), `${m} ${p} without a token (401)`)
            has(withToken(m, p), `${m} ${p} with a token`)
        }
    })

    test('README explains how to run all three servers', () => {
        const readme = fs.readFileSync(path.join(CLIENT, '..', 'README.md'), 'utf8')
        for (const s of ['.env.example', 'schema.sql', 'seed.sql', 'migration.sql', 'seed.js',
            'auth-server', 'node server.js', 'ACCESS_TOKEN_SECRET', 'npm install', 'npm run dev', '3001', '3002']) {
            assert.ok(readme.includes(s), `README missing "${s}"`)
        }
    })
})

// ------------------------------------------------------------------
describe('Part 2: live API against the database', () => {
    const pool = require('../util/database')
    let t1, t2            // tokens for student1 and student2
    let original = { c1: null, c2: null, course7: null }
    let createdId = null
    const testUser = `m3test_${Date.now()}`

    before(async () => {
        for (const url of [BASE + '/courses', AUTH + '/login']) {
            try {
                await fetch(url, { method: url.includes('login') ? 'POST' : 'GET' })
            } catch {
                throw new Error(`Not running: ${url}. Start auth-server and server first.`)
            }
        }
        t1 = await login('student1')
        t2 = await login('student2')
        original.c1 = (await api('GET', '/completions', undefined, t1)).body
        original.c2 = (await api('GET', '/completions', undefined, t2)).body
        original.course7 = (await api('GET', '/courses/7')).body
    })

    after(async () => {
        if (createdId) await api('DELETE', `/courses/${createdId}`, undefined, t1)
        const c = original.course7
        if (c) {
            await api('PUT', '/courses/7', {
                number: c.number, title: c.title, credits: c.credits,
                description: c.description, prerequisites: c.prerequisites,
            }, t1)
        }
        if (original.c1) await api('PUT', '/completions', original.c1, t1)
        if (original.c2) await api('PUT', '/completions', original.c2, t2)
        await pool.query('DELETE FROM users WHERE username = ?', [testUser])
        await pool.end()
    })

    // ---- AuthServer ----
    test('POST /register -> 201, password stored as a bcrypt hash', async () => {
        const res = await api('POST', `${AUTH}/register`, { userName: testUser, password: 'secret123' })
        assert.equal(res.status, 201, JSON.stringify(res.body))
        const [rows] = await pool.query('SELECT password_hash FROM users WHERE username = ?', [testUser])
        assert.equal(rows.length, 1)
        assert.match(rows[0].password_hash, /^\$2[aby]\$10\$.{53}$/, 'not a bcrypt hash')
        assert.notEqual(rows[0].password_hash, 'secret123')
    })

    test('POST /register -> 409 duplicate, 400 missing field', async () => {
        assert.equal((await api('POST', `${AUTH}/register`, { userName: 'student1', password: 'x' })).status, 409)
        assert.equal((await api('POST', `${AUTH}/register`, { userName: 'nobody' })).status, 400)
    })

    test('no stored password is plaintext', async () => {
        const [rows] = await pool.query('SELECT username, password_hash FROM users')
        for (const r of rows) assert.match(r.password_hash, /^\$2[aby]\$/, `${r.username} is not hashed`)
    })

    test('POST /login -> JWT with { id, name } that expires in 1h', async () => {
        const token = await login(testUser, 'secret123')
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
        assert.equal(payload.name, testUser)
        assert.ok(Number.isInteger(payload.id))
        assert.equal(payload.exp - payload.iat, 3600)
    })

    test('POST /login -> 401 wrong password / unknown user, 400 missing field', async () => {
        assert.equal((await api('POST', `${AUTH}/login`, { userName: 'student1', password: 'nope' })).status, 401)
        assert.equal((await api('POST', `${AUTH}/login`, { userName: 'ghost_user', password: 'x' })).status, 401)
        assert.equal((await api('POST', `${AUTH}/login`, { userName: 'student1' })).status, 400)
    })

    // ---- Route protection ----
    test('completions GET/PUT -> 401 without a token, 403 with a bad token', async () => {
        assert.equal((await api('GET', '/completions')).status, 401)
        assert.equal((await api('PUT', '/completions', [1])).status, 401)
        assert.equal((await api('GET', '/completions', undefined, 'bad.token.here')).status, 403)
        const forged = t1.slice(0, -2) + (t1.endsWith('AA') ? 'BB' : 'AA')
        assert.equal((await api('GET', '/completions', undefined, forged)).status, 403)
    })

    test('courses POST/PUT/DELETE -> 401 without a token; GET stays open', async () => {
        const body = { number: 'CSC4601', title: 'x', credits: 3, prerequisites: [] }
        assert.equal((await api('POST', '/courses', body)).status, 401)
        assert.equal((await api('PUT', '/courses/7', body)).status, 401)
        assert.equal((await api('DELETE', '/courses/7')).status, 401)
        assert.equal((await api('GET', '/courses')).status, 200)
        assert.equal((await api('GET', '/courses/7')).status, 200)
    })

    test('CORS allows only the React origin', async () => {
        const res = await api('GET', '/courses')
        assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN)
    })

    // ---- Per-student data ----
    test('student1 and student2 have independent completion histories', async () => {
        assert.equal((await api('PUT', '/completions', [1, 2], t1)).status, 200)
        assert.equal((await api('PUT', '/completions', [1, 3], t2)).status, 200)
        assert.deepEqual((await api('GET', '/completions', undefined, t1)).body, [1, 2])
        assert.deepEqual((await api('GET', '/completions', undefined, t2)).body, [1, 3])
        assert.equal((await api('PUT', '/completions', [], t2)).status, 200)
        assert.deepEqual((await api('GET', '/completions', undefined, t1)).body, [1, 2], 'student2 must not touch student1')
    })

    // ---- M2 behaviour, now with a token ----
    test('GET /api/courses -> 200, Section 5 shape', async () => {
        const res = await api('GET', '/courses')
        assert.equal(res.status, 200)
        assert.ok(Array.isArray(res.body) && res.body.length > 0)
        assert.ok(res.body.every(isCourseShape), 'every course must match the Section 5 shape')
        const capstone = res.body.find(c => c.number === 'CSC4990')
        assert.deepEqual([...capstone.prerequisites].sort((a, b) => a - b), [6, 7])
    })

    test('GET /api/courses/:id -> 200 one course, 404 missing, not injectable', async () => {
        const res = await api('GET', '/courses/2')
        assert.equal(res.status, 200)
        assert.equal(res.body.number, 'CSC2150')
        assert.equal((await api('GET', '/courses/999999')).status, 404)
        const inj = await api('GET', '/courses/' + encodeURIComponent('1 OR 1=1'))
        assert.notEqual(inj.status, 500)
        if (inj.status === 200) assert.equal(inj.body.id, 1)
    })

    test('POST /api/courses -> 400 when a required field is missing', async () => {
        for (const body of [
            { title: 'x', credits: 3 },
            { number: 'CSC4700', credits: 3 },
            { number: 'CSC4700', title: 'x' },
        ]) {
            const res = await api('POST', '/courses', body, t1)
            assert.equal(res.status, 400, JSON.stringify(body))
        }
    })

    test('POST /api/courses with a token -> 201 with prerequisite rows', async () => {
        const res = await api('POST', '/courses', {
            number: 'CSC4600', title: 'Cloud Computing', credits: 3,
            description: 'Test course', prerequisites: [5, 9],
        }, t1)
        assert.equal(res.status, 201, JSON.stringify(res.body))
        assert.ok(isCourseShape(res.body))
        createdId = res.body.id
        assert.deepEqual([...res.body.prerequisites].sort((a, b) => a - b), [5, 9])
    })

    test('PUT /api/courses/:id with a token -> 200 replaces prerequisites; 400; 404', async () => {
        const res = await api('PUT', '/courses/7', {
            number: 'CSC3700', title: 'Advanced Web Application Development', credits: 3,
            description: 'x', prerequisites: [3, 5],
        }, t1)
        assert.equal(res.status, 200, JSON.stringify(res.body))
        assert.deepEqual([...res.body.prerequisites].sort((a, b) => a - b), [3, 5])
        assert.equal((await api('PUT', '/courses/7', { number: 'CSC3700', title: 'x' }, t1)).status, 400)
        assert.equal((await api('PUT', '/courses/999999', { number: 'CSC9999', title: 'x', credits: 3 }, t1)).status, 404)
        // restore now so later prerequisite checks use the seed graph
        const c = original.course7
        await api('PUT', '/courses/7', {
            number: c.number, title: c.title, credits: c.credits,
            description: c.description, prerequisites: c.prerequisites,
        }, t1)
    })

    test('PUT /api/completions -> 200 saves; 400 and saves NOTHING when a prerequisite is missing', async () => {
        const ok = await api('PUT', '/completions', [1, 3, 2], t1)
        assert.equal(ok.status, 200)
        assert.deepEqual(ok.body, [1, 2, 3])
        const bad = await api('PUT', '/completions', [1, 10], t1)
        assert.equal(bad.status, 400)
        assert.ok(bad.body.error)
        assert.equal((await api('PUT', '/completions', { completed: [1] }, t1)).status, 400)
        assert.equal((await api('PUT', '/completions', [999999], t1)).status, 400)
        assert.deepEqual((await api('GET', '/completions', undefined, t1)).body, [1, 2, 3])
    })

    test('DELETE /api/courses/:id with a token -> 200; cascade removes completions; 404 missing', async () => {
        assert.equal((await api('PUT', '/completions', [1, 2, 5, 9, createdId], t1)).status, 200)
        const res = await api('DELETE', `/courses/${createdId}`, undefined, t1)
        assert.equal(res.status, 200)
        assert.equal(res.body.number, 'CSC4600')
        assert.equal((await api('GET', `/courses/${createdId}`)).status, 404)
        const after = (await api('GET', '/completions', undefined, t1)).body
        assert.ok(!after.includes(createdId), 'ON DELETE CASCADE should remove the completion')
        createdId = null
        assert.equal((await api('DELETE', '/courses/999999', undefined, t1)).status, 404)
    })
})
