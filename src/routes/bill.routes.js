import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { getRunningBill, closeBill } from '../services/billService.js'
import { AppError } from '../utils/error.js'

const router = Router()

router.get(
  '/table/:number',
  authenticate,
  authorize('cashier', 'admin'),
  async (req, res, next) => {
    try {
      res.json(await getRunningBill(Number(req.params.number)))
    } catch (error) {
      next(error)
    }
  },
)

router.post(
  '/table/:number/close',
  authenticate,
  authorize('cashier', 'admin'),
  validate(z.object({
    paymentMethod: z.enum(['cash', 'upi', 'card']),
    discount: z.object({
      type: z.enum(['amount', 'percent']),
      value: z.number().nonnegative(),
    }).optional(),
  }).strict()),
  async (req, res, next) => {
    try {
      const bill = await closeBill(Number(req.params.number), {
        ...req.validatedBody,
        cashierId: req.user.sub,
      })
      req.app.get('io').to('cashier').emit('bill:closed', bill)
      res.status(201).json(bill)
    } catch (error) {
      next(error)
    }
  },
)

router.get(
  '/',
  authenticate,
  authorize('cashier', 'admin'),
  async (req, res, next) => {
    try {
      const from = req.query.from ? new Date(String(req.query.from)) : undefined
      const to = req.query.to ? new Date(String(req.query.to)) : undefined
      const bills = await prisma.bill.findMany({
        where: {
          paidAt: {
            ...(from && { gte: from }),
            ...(to && { lte: to }),
          },
        },
        include: { cashier: { select: { id: true, name: true } } },
        orderBy: { paidAt: 'desc' },
      })
      res.json(bills)
    } catch (error) {
      next(error)
    }
  },
)

router.get(
  '/:id/invoice',
  authenticate,
  authorize('cashier', 'admin'),
  async (req, res, next) => {
    try {
      const bill = await prisma.bill.findUnique({
        where: { id: Number(req.params.id) },
        include: { cashier: { select: { id: true, name: true } } },
      })
      if (!bill) throw new AppError(404, 'BILL_NOT_FOUND', 'The bill does not exist')
      res.json(bill)
    } catch (error) {
      next(error)
    }
  },
)

export default router
