import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { AppError } from '../utils/error.js'

export function authenticate(req, _res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'))
  }

  try {
    req.user = jwt.verify(header.slice(7), env.jwtSecret)
    next()
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'The token is invalid or expired'))
  }
}

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have permission'))
    }
    next()
  }
}
