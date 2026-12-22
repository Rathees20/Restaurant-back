import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError } from '../utils/error.js'

const router = Router()
const createTableSchema = z.object({ tableNumber: z.coerce.number().int().positive() }).strict()
const createTableValidation = validate(createTableSchema)
const savedTableSchema = z.object({
  id: z.number().int().positive().optional(),
  number: z.coerce.number().int().positive(),
  tableNumber: z.coerce.number().int().positive().optional(),
  active: z.boolean(),
  status: z.enum(['free', 'occupied']).optional(),
}).strict().refine(
  ({ number, tableNumber }) => tableNumber === undefined || tableNumber === number,
  { message: 'Table numbers must match', path: ['tableNumber'] },
)
const saveTableListSchema = z.array(savedTableSchema).superRefine((tables, context) => {
  const numbers = new Set()
  tables.forEach(({ number }, index) => {
    if (numbers.has(number)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Table numbers must be unique',
        path: [index, 'number'],
      })
    }
    numbers.add(number)
  })
})
const saveTablesValidation = validate(
  z.union([
    createTableSchema,
    saveTableListSchema,
  ]),
)
const createTableHandler = async (req, res, next) => {
  try {
    const table = await prisma.restaurantTable.create({
      data: req.validatedBody,
    })
    res.status(201).json(table)
  } catch (error) {
    next(error)
  }
}
const saveTablesHandler = async (req, res, next) => {
  if (!Array.isArray(req.validatedBody)) {
    return createTableHandler(req, res, next)
  }

  try {
    const tables = await prisma.$transaction(async (tx) => {
      for (const { number, active } of req.validatedBody) {
        await tx.restaurantTable.upsert({
          where: { tableNumber: number },
          create: { tableNumber: number, active },
          update: { active },
        })
      }
      return tx.restaurantTable.findMany({
        orderBy: { tableNumber: 'asc' },
      })
    })
    res.json(tables.map((table) => ({ ...table, number: table.tableNumber })))
  } catch (error) {
    next(error)
  }
}
const tableWriteMiddleware = [authenticate, authorize('admin')]

router.get('/', async (_req, res, next) => {
  try {
    const tables = await prisma.restaurantTable.findMany({
      orderBy: { tableNumber: 'asc' },
    })
    res.json(tables.map((table) => ({ ...table, number: table.tableNumber })))
  } catch (error) {
    next(error)
  }
})

router.get('/:number', async (req, res, next) => {
  try {
    const table = await prisma.restaurantTable.findUnique({
      where: { tableNumber: Number(req.params.number) },
    })
    if (!table) throw new AppError(404, 'TABLE_NOT_FOUND', 'The table does not exist')
    res.json({
      tableNumber: table.tableNumber,
      number: table.tableNumber,
      active: table.active,
      status: table.status,
    })
  } catch (error) {
    next(error)
  }
})

router.post('/', ...tableWriteMiddleware, createTableValidation, createTableHandler)
router.put('/', ...tableWriteMiddleware, saveTablesValidation, saveTablesHandler)

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  async (req, res, next) => {
    try {
      await prisma.restaurantTable.delete({ where: { id: Number(req.params.id) } })
      res.status(204).send()
    } catch (error) {
      next(error)
    }
  },
)

export default router
