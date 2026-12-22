import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

export function configureSockets(io) {
  io.on('connection', (socket) => {
    const token = socket.handshake.auth?.token
    if (socket.handshake.auth?.role === 'customer') {
      const tableNumber = Number(socket.handshake.auth?.tableNumber)
      if (Number.isInteger(tableNumber) && tableNumber > 0) {
        socket.join(`table-${tableNumber}`)
      }
      return
    }

    try {
      const user = jwt.verify(token, env.jwtSecret)
      if (user.role === 'kitchen' || user.role === 'admin') socket.join('kitchen')
      if (user.role === 'cashier' || user.role === 'admin') socket.join('cashier')
    } catch {
      socket.disconnect(true)
    }
  })
}
