// auth-server/util/seed.js
// Run from auth-server/:  node util/seed.js
// Replaces the users table with three students whose passwords are bcrypt hashes.
// Deleting users also deletes their completions (ON DELETE CASCADE).
require('dotenv').config()
const bcrypt = require('bcrypt')
const pool   = require('./database')

async function seed() {
  const hash = async pw => bcrypt.hash(pw, 10)
  await pool.query('DELETE FROM users')
  // Restart ids at 1 so the students are 1, 2, 3
  await pool.query('ALTER TABLE users AUTO_INCREMENT = 1')
  await pool.query(
    'INSERT INTO users (username, password_hash) VALUES ?',
    [[
      ['student1', await hash('password123')],
      ['student2', await hash('password123')],
      ['student3', await hash('password123')]
    ]]
  )
  console.log('Users seeded.')
  process.exit(0)
}

seed().catch(err => {
  console.error('Seed failed:', err.message)
  process.exit(1)
})
