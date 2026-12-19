import jwt from 'jsonwebtoken'

export function createAuthenticateJwt(jwtSecret) {
  return function authenticateJwt(req, res, next) {
    const authHeader = req.headers.authorization || ''
    const [scheme, token] = authHeader.split(' ')

    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ message: 'Unauthenticated.' })
    }

    if (!jwtSecret) {
      return res.status(500).json({ message: 'JWT secret is not configured.' })
    }

    try {
      const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] })
      const userId = Number(payload.sub)
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(401).json({ message: 'Invalid token subject.' })
      }

      req.auth = {
        userId,
        role: payload.role || 'user',
        email: payload.email || null,
      }
      return next()
    } catch (error) {
      const isExpired = error?.name === 'TokenExpiredError'
      return res.status(401).json({
        message: isExpired ? 'Token has expired.' : 'Invalid authentication token.',
      })
    }
  }
}
