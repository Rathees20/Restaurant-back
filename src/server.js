import http from 'node:http'
import { Server } from 'socket.io'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { configureSockets } from './sockets/events.js'

const app = createApp()
const httpServer = http.createServer(app)
const io = new Server(httpServer, {
  cors: { origin: env.frontendUrl, credentials: true },
})

configureSockets(io)
app.set('io', io)

httpServer.listen(env.port, () => {
  console.log(`Server listening on port ${env.port}`)
})
