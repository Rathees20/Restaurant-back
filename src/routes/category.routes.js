import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

router.get('/', async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
    })
    res.json(categories)
  } catch (error) {
    next(error)
  }
})

router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate(z.object({
    name: z.string().trim().min(1).max(120),
    sortOrder: z.coerce.number().int().nonnegative().optional(),
  }).strict()),
  async (req, res, next) => {
    try {
      const category = await prisma.category.create({
        data: req.validatedBody,
      })
      res.status(201).json(category)
    } catch (error) {
      next(error)
    }
  },
)

export default router
