import { prisma } from '../config/prisma.js'
import { AppError } from '../utils/error.js'
import { canChangeStatus } from '../utils/orderStatus.js'

export async function getMenu() {
  return prisma.category.findMany({
    orderBy: { sortOrder: 'asc' },
    include: {
      items: {
        where: { deletedAt: null },
        orderBy: { id: 'asc' },
      },
    },
  })
}

export async function placeOrder({ tableNumber, note, items }) {
  if (!items?.length || items.length > 30) {
    throw new AppError(400, 'INVALID_ITEMS', 'The order must contain 1 to 30 items')
  }

  return prisma.$transaction(async (tx) => {
    const table = await tx.restaurantTable.findUnique({
      where: { tableNumber },
    })
    if (!table) {
      throw new AppError(404, 'TABLE_NOT_FOUND', 'The table does not exist')
    }

    const ids = [...new Set(items.map((item) => item.menuItemId))]
    const menuItems = await tx.menuItem.findMany({
      where: { id: { in: ids }, available: true, deletedAt: null },
    })
    const menuById = new Map(menuItems.map((item) => [item.id, item]))

    for (const item of items) {
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        throw new AppError(400, 'INVALID_QUANTITY', 'Quantity must be between 1 and 20')
      }
      if (!menuById.has(item.menuItemId)) {
        throw new AppError(400, 'ITEM_UNAVAILABLE', 'One or more items are unavailable')
      }
    }

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const lastOrder = await tx.order.findFirst({
      where: { createdAt: { gte: today } },
      orderBy: { orderNumber: 'desc' },
      select: { orderNumber: true },
    })
    const orderNumber = (lastOrder?.orderNumber || 0) + 1

    const order = await tx.order.create({
      data: {
        orderNumber,
        tableId: table.id,
        note,
        items: {
          create: items.map((item) => {
            const menuItem = menuById.get(item.menuItemId)
            return {
              menuItemId: menuItem.id,
              itemName: menuItem.name,
              unitPrice: menuItem.price,
              quantity: item.quantity,
            }
          }),
        },
      },
      include: { items: true, table: true },
    })

    await tx.restaurantTable.update({
      where: { id: table.id },
      data: { status: 'occupied' },
    })

    await tx.orderStatusLog.create({
      data: {
        orderId: order.id,
        status: 'new',
        changedBy: null,
        reason: null,
      },
    })

    const total = order.items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity,
      0,
    )

    return {
      id: order.id,
      tableNumber: order.table.tableNumber,
      status: order.status,
      total,
      createdAt: order.createdAt,
    }
  })
}

export async function listOrders({ table, status }) {
  if (table) {
    const tableRecord = await prisma.restaurantTable.findUnique({
      where: { tableNumber: Number(table) },
    })
    if (!tableRecord) {
      throw new AppError(404, 'TABLE_NOT_FOUND', 'The table does not exist')
    }
    return prisma.order.findMany({
      where: { tableId: tableRecord.id, billed: false },
      include: { items: true, table: true },
      orderBy: { createdAt: 'desc' },
    })
  }

  return prisma.order.findMany({
    where: status ? { status } : { status: { in: ['new', 'accepted', 'preparing', 'ready'] } },
    include: { items: true, table: true },
    orderBy: { createdAt: 'desc' },
  })
}

export async function changeOrderStatus(orderId, status, reason, userId) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } })
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'The order does not exist')
    }
    if (!canChangeStatus(order.status, status)) {
      throw new AppError(409, 'INVALID_STATUS_TRANSITION', 'This status change is not allowed')
    }
    if (status === 'rejected' && !reason) {
      throw new AppError(400, 'REJECT_REASON_REQUIRED', 'A rejection reason is required')
    }

    const updated = await tx.order.update({
      where: { id: orderId },
      data: { status, note: status === 'rejected' ? order.note : order.note },
      include: { items: true, table: true },
    })
    await tx.orderStatusLog.create({
      data: { orderId, status, changedBy: userId, reason: status === 'rejected' ? reason : null },
    })
    return updated
  })
}
