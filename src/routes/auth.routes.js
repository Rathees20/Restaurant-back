import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { env } from '../config/env.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/error.js'

const router = Router()

router.post(
  '/staff',
  authenticate,
  authorize('admin'),
  validate(z.object({
    name: z.string().trim().min(1).max(100),
    email: z.string().email(),
    password: z.string().min(6),
    role: z.enum(['kitchen', 'cashier']),
  }).strict()),
  async (req, res, next) => {
    try {
      const { name, email, password, role } = req.validatedBody
      const passwordHash = await bcrypt.hash(password, 12)
      const user = await prisma.user.create({
        data: { name, email, passwordHash, role },
        select: { id: true, name: true, email: true, role: true, active: true },
      })
      res.status(201).json({ user })
    } catch (error) {
      next(error)
    }
  },
)

router.post(
  '/login',
  validate(z.object({
    email: z.string().email(),
    password: z.string().min(6),
  }).strict()),
  async (req, res, next) => {
    try {
      const { email, password } = req.validatedBody
      const user = await prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          name: true,
          email: true,
          passwordHash: true,
          role: true,
          active: true,
        },
      })
      if (!user || !user.active) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')
      }
      if (!user.passwordHash || !await bcrypt.compare(password, user.passwordHash)) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')
      }
      const token = jwt.sign(
        { sub: user.id, role: user.role },
        env.jwtSecret,
        { expiresIn: env.jwtExpiresIn },
      )
      res.json({
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      })
    } catch (error) {
      next(error)
    }
  },
)

export default router
