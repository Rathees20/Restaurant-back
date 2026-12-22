import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { env } from './config/env.js'
import { errorHandler } from './middleware/errorHandler.js'
import authRoutes from './routes/auth.routes.js'
import categoryRoutes from './routes/category.routes.js'
import menuRoutes from './routes/menu.routes.js'
import tableRoutes from './routes/table.routes.js'
import orderRoutes from './routes/order.routes.js'
import billRoutes from './routes/bill.routes.js'
import reportRoutes from './routes/report.routes.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({ origin: env.frontendUrl, credentials: true }))
  app.use(express.json({ limit: '100kb' }))

  app.get('/', (_req, res) => {
    res.json({
      name: 'QR Restaurant API',
      version: '1.0.0',
      health: '/health',
      api: '/api/v1',
    })
  })
  app.get('/health', (_req, res) => res.json({ status: 'ok' }))
  app.use('/api/v1/auth', authRoutes)
  app.use('/api/v1/categories', categoryRoutes)
  app.use('/api/v1/menu', menuRoutes)
  app.use('/api/v1/tables', tableRoutes)
  app.use('/api/v1/orders', orderRoutes)
  app.use('/api/v1/bills', billRoutes)
  app.use('/api/v1/reports', reportRoutes)
  app.use('/api/v1', (_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
    })
  })
  app.use(errorHandler)
  return app
}
