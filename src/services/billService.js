import { prisma } from '../config/prisma.js'
import { AppError } from '../utils/error.js'
import { calculateBill } from '../utils/calculateBill.js'

export async function getRunningBill(tableNumber) {
  const table = await prisma.restaurantTable.findUnique({
    where: { tableNumber: Number(tableNumber) },
  })
  if (!table) throw new AppError(404, 'TABLE_NOT_FOUND', 'The table does not exist')

  const orders = await prisma.order.findMany({
    where: {
      tableId: table.id,
      billed: false,
      status: { notIn: ['rejected', 'cancelled'] },
    },
    include: { items: true },
  })
  if (!orders.length) {
    throw new AppError(404, 'NO_OPEN_ORDERS', 'There are no unpaid orders for this table')
  }

  const merged = new Map()
  for (const order of orders) {
    for (const item of order.items) {
      const key = item.menuItemId
      const current = merged.get(key)
      merged.set(key, {
        menuItemId: key,
        itemName: item.itemName,
        unitPrice: current ? current.unitPrice : item.unitPrice,
        quantity: (current?.quantity || 0) + item.quantity,
      })
    }
  }
  const items = [...merged.values()]
  const gstSetting = await prisma.setting.findUnique({ where: { key: 'gst_rate' } })
  const gstRate = Number(gstSetting?.value || '5') / 100

  return { table, items, bill: calculateBill(items, null, gstRate) }
}

export async function closeBill(tableNumber, { discount, paymentMethod, cashierId }) {
  return prisma.$transaction(async (tx) => {
    const table = await tx.restaurantTable.findUnique({
      where: { tableNumber: Number(tableNumber) },
    })
    if (!table) throw new AppError(404, 'TABLE_NOT_FOUND', 'The table does not exist')

    const openOrders = await tx.order.findMany({
      where: { tableId: table.id, billed: false },
    })
    if (!openOrders.length) {
      throw new AppError(404, 'NO_OPEN_ORDERS', 'There are no unpaid orders for this table')
    }

    const active = openOrders.filter(
      (order) => !['rejected', 'cancelled'].includes(order.status),
    )
    if (active.some((order) => order.status !== 'served')) {
      throw new AppError(409, 'OPEN_ORDERS_REMAIN', 'All active orders must be served')
    }

    const running = await getRunningBillWithinTransaction(tx, table.id)
    const gstSetting = await tx.setting.findUnique({ where: { key: 'gst_rate' } })
    let billValues
    try {
      billValues = calculateBill(
        running.items,
        discount,
        Number(gstSetting?.value || '5') / 100,
      )
    } catch (error) {
      throw new AppError(400, 'INVALID_DISCOUNT', 'Discount cannot exceed the subtotal')
    }

    const date = new Date().toISOString().slice(0, 10).replaceAll('-', '')
    const count = await tx.bill.count({
      where: { billNumber: { startsWith: `INV-${date}-` } },
    })
    const billNumber = `INV-${date}-${String(count + 1).padStart(6, '0')}`

    const bill = await tx.bill.create({
      data: {
        billNumber,
        tableId: table.id,
        subtotal: billValues.subtotal,
        discount: billValues.discount,
        tax: billValues.tax,
        roundOff: billValues.roundOff,
        total: billValues.total,
        paymentMethod,
        cashierId,
      },
    })

    await tx.order.updateMany({
      where: { tableId: table.id, billed: false },
      data: { billed: true, billId: bill.id },
    })
    await tx.restaurantTable.update({
      where: { id: table.id },
      data: { status: 'free' },
    })

    return bill
  })
}

async function getRunningBillWithinTransaction(tx, tableId) {
  const orders = await tx.order.findMany({
    where: {
      tableId,
      billed: false,
      status: { notIn: ['rejected', 'cancelled'] },
    },
    include: { items: true },
  })
  const merged = new Map()
  for (const order of orders) {
    for (const item of order.items) {
      const current = merged.get(item.menuItemId)
      merged.set(item.menuItemId, {
        menuItemId: item.menuItemId,
        itemName: item.itemName,
        unitPrice: current ? current.unitPrice : item.unitPrice,
        quantity: (current?.quantity || 0) + item.quantity,
      })
    }
  }
  return { items: [...merged.values()] }
}
