import { Router } from 'express'
import { prisma } from '../config/prisma.js'
import { authenticate, authorize } from '../middleware/auth.js'

const router = Router()

router.get(
  '/sales',
  authenticate,
  authorize('admin'),
  async (req, res, next) => {
    try {
      const from = req.query.from ? new Date(String(req.query.from)) : new Date('1970-01-01')
      const to = req.query.to ? new Date(String(req.query.to)) : new Date()
      const bills = await prisma.bill.findMany({
        where: { paidAt: { gte: from, lte: to } },
        select: { paidAt: true, total: true, paymentMethod: true },
      })
      const salesByDay = {}
      let sales = 0
      const paymentSplit = {}
      for (const bill of bills) {
        const day = bill.paidAt.toISOString().slice(0, 10)
        salesByDay[day] = (salesByDay[day] || 0) + Number(bill.total)
        sales += Number(bill.total)
        paymentSplit[bill.paymentMethod] =
          (paymentSplit[bill.paymentMethod] || 0) + Number(bill.total)
      }
      res.json({
        sales,
        billCount: bills.length,
        salesByDay,
        paymentSplit,
      })
    } catch (error) {
      next(error)
    }
  },
)

export default router
