import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { getMenu } from '../services/orderService.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/error.js'

const router = Router()

const optionalString = z.preprocess(
  (value) => value === '' || value === null ? undefined : value,
  z.string().optional(),
)

const optionalBoolean = z.preprocess(
  (value) => {
    if (value === null || value === '') return undefined
    if (value === true || value === false) return value
    if (value === 'true' || value === 1) return true
    if (value === 'false' || value === 0) return false
    return value
  },
  z.boolean().optional(),
)

router.get('/', async (_req, res, next) => {
  try {
    res.json(await getMenu())
  } catch (error) {
    next(error)
  }
})

router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate(z.object({
    categoryId: z.coerce.number().int().positive(),
    name: z.string().trim().min(1).max(120),
    description: optionalString,
    price: z.coerce.number().nonnegative(),
    isVeg: optionalBoolean,
    imageUrl: z.preprocess(
      (value) => value === '' || value === null ? undefined : value,
      z.string().url().optional(),
    ),
    available: z.boolean().optional(),
  }).strict()),
  async (req, res, next) => {
    try {
      const category = await prisma.category.findUnique({
        where: { id: req.validatedBody.categoryId },
        select: { id: true },
      })
      if (!category) {
        throw new AppError(404, 'CATEGORY_NOT_FOUND', 'The menu category does not exist')
      }

      const item = await prisma.menuItem.create({
        data: {
          ...req.validatedBody,
          price: req.validatedBody.price,
        },
      })
      req.app.get('io').emit('menu:updated', item)
      res.status(201).json(item)
    } catch (error) {
      next(error)
    }
  },
)

router.patch(
  '/:id/availability',
  authenticate,
  authorize('kitchen', 'admin'),
  validate(z.object({ available: z.boolean() }).strict()),
  async (req, res, next) => {
    try {
      const item = await prisma.menuItem.update({
        where: { id: Number(req.params.id) },
        data: { available: req.validatedBody.available },
      })
      req.app.get('io').emit('menu:updated', item)
      res.json(item)
    } catch (error) {
      if (error.code === 'P2025') {
        return next(new AppError(404, 'MENU_ITEM_NOT_FOUND', 'The menu item does not exist'))
      }
      next(error)
    }
  },
)

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(z.object({
    categoryId: z.coerce.number().int().positive().optional(),
    name: z.string().trim().min(1).max(120).optional(),
    description: optionalString,
    price: z.coerce.number().nonnegative().optional(),
    isVeg: optionalBoolean,
    imageUrl: z.preprocess(
      (value) => value === '' || value === null ? undefined : value,
      z.string().url().optional(),
    ),
    available: z.boolean().optional(),
  }).strict()),
  async (req, res, next) => {
    try {
      if (req.validatedBody.categoryId !== undefined) {
        const category = await prisma.category.findUnique({
          where: { id: req.validatedBody.categoryId },
          select: { id: true },
        })
        if (!category) {
          throw new AppError(404, 'CATEGORY_NOT_FOUND', 'The menu category does not exist')
        }
      }

      const item = await prisma.menuItem.update({
        where: { id: Number(req.params.id) },
        data: req.validatedBody,
      })
      req.app.get('io').emit('menu:updated', item)
      res.json(item)
    } catch (error) {
      next(error)
    }
  },
)

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  async (req, res, next) => {
    try {
      await prisma.menuItem.update({
        where: { id: Number(req.params.id) },
        data: { deletedAt: new Date() },
      })
      req.app.get('io').emit('menu:updated', { id: Number(req.params.id), deleted: true })
      res.status(204).send()
    } catch (error) {
      next(error)
    }
  },
)

export default router
