// auth-server/server.js
// AuthServer: registers users and issues JWTs. Knows nothing about courses.
require('dotenv').config()
const express = require('express')
const cors    = require('cors')
const bcrypt  = require('bcrypt')
const jwt     = require('jsonwebtoken')
const pool    = require('./util/database')

const app = express()

app.use(cors({ origin: process.env.CLIENT_ORIGIN }))
app.use(express.json())

// POST /register  { userName, password } -> 201
app.post('/register', async (req, res) => {
  const { userName, password } = req.body
  if (!userName || !password)
    return res.status(400).json({ error: 'userName and password are required' })
  try {
    const hash = await bcrypt.hash(password, 10)
    await pool.query(
      'INSERT INTO users (username, password_hash) VALUES (?, ?)',
      [userName, hash]
    )
    res.status(201).json({ message: 'User created' })
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY')
      return res.status(409).json({ error: 'Username already taken' })
    res.status(500).json({ error: err.message })
  }
})

// POST /login  { userName, password } -> { accessToken }
app.post('/login', async (req, res) => {
  const { userName, password } = req.body
  if (!userName || !password)
    return res.status(400).json({ error: 'userName and password are required' })
  try {
    const [rows] = await pool.query(
      'SELECT * FROM users WHERE username = ?', [userName]
    )
    if (rows.length === 0)
      return res.status(401).json({ error: 'Unknown user' })
    const user  = rows[0]
    const match = await bcrypt.compare(password, user.password_hash)
    if (!match)
      return res.status(401).json({ error: 'Invalid password' })
    const accessToken = jwt.sign(
      { id: user.id, name: user.username },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: '1h' }
    )
    res.json({ accessToken })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Malformed JSON bodies -> JSON 400 instead of an HTML error page
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed')
    return res.status(400).json({ error: 'Invalid JSON body' })
  res.status(500).json({ error: err.message })
})

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`AuthServer running on http://localhost:${PORT}`))
