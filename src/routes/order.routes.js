import { Router } from 'express'
import { z } from 'zod'
import rateLimit from 'express-rate-limit'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { placeOrder, listOrders, changeOrderStatus } from '../services/orderService.js'

const router = Router()

const orderLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: { code: 'RATE_LIMITED', message: 'Too many orders were submitted' },
  },
})

router.post(
  '/',
  orderLimiter,
  validate(z.object({
    tableNumber: z.number().int().positive(),
    note: z.string().max(500).optional(),
    items: z.array(z.object({
      menuItemId: z.number().int().positive(),
      quantity: z.number().int().min(1).max(20),
    })).min(1).max(30),
  }).strict()),
  async (req, res, next) => {
    try {
      const order = await placeOrder(req.validatedBody)
      req.app.get('io').to('kitchen').to('cashier').emit('order:new', order)
      res.status(201).json(order)
    } catch (error) {
      next(error)
    }
  },
)

router.get(
  '/',
  (req, res, next) => {
    if (!req.query.status) return next()
    authenticate(req, res, (authError) => {
      if (authError) return next(authError)
      authorize('kitchen', 'cashier', 'admin')(req, res, next)
    })
  },
  async (req, res, next) => {
    try {
      res.json(await listOrders({
        table: req.query.table,
        status: req.query.status,
      }))
    } catch (error) {
      next(error)
    }
  },
)

const updateOrderStatus = async (req, res, next) => {
  try {
    const order = await changeOrderStatus(
      Number(req.params.id),
      req.validatedBody.status,
      req.validatedBody.reason,
      req.user.sub,
    )
    req.app.get('io').emit('order:updated', order)
    req.app.get('io').to(`table-${order.table.tableNumber}`).emit('order:updated', order)
    res.json(order)
  } catch (error) {
    next(error)
  }
}

router.patch(
  ['/:id/status', '/:id'],
  authenticate,
  authorize('kitchen', 'admin'),
  validate(z.object({
    status: z.enum(['accepted', 'preparing', 'ready', 'served', 'rejected', 'cancelled']),
    reason: z.string().trim().min(1).max(500).optional(),
  }).strict()),
  updateOrderStatus,
)

export default router
