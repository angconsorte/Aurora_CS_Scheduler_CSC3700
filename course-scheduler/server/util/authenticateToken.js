// server/util/authenticateToken.js
// Verifies the JWT in "Authorization: Bearer <token>" and puts its payload on req.user.
const jwt = require('jsonwebtoken')

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization
  const token = authHeader && authHeader.split(' ')[1]
  if (!token)
    return res.status(401).json({ error: 'No token provided' })
  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, user) => {
    if (err)
      return res.status(403).json({ error: 'Invalid or expired token' })
    req.user = user   // { id, name, iat, exp }
    next()
  })
}

module.exports = authenticateToken
