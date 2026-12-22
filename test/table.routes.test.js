import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { env } from '../src/config/env.js'
import { prisma } from '../src/config/prisma.js'

const tableDelegate = prisma.restaurantTable
const originalTransaction = prisma.$transaction

afterEach(() => {
  prisma.$transaction = originalTransaction
})

function adminToken() {
  return jwt.sign({ sub: 1, role: 'admin' }, env.jwtSecret)
}

test('PUT saves the submitted table list additively and returns persisted fields', async () => {
  const savedTables = [
    { id: 1, tableNumber: 1, active: true, status: 'occupied' },
  ]
  let nextId = 2

  prisma.$transaction = async (callback) => callback({
    restaurantTable: {
      upsert: async ({ where, create, update }) => {
        const existing = savedTables.find((table) => table.tableNumber === where.tableNumber)
        if (existing) {
          Object.assign(existing, update)
          return existing
        }
        const table = { id: nextId++, ...create, status: 'free' }
        savedTables.push(table)
        return table
      },
      findMany: async () => savedTables,
    },
  })

  const response = await request(createApp())
    .put('/api/v1/tables')
    .set('Authorization', `Bearer ${adminToken()}`)
    .send([
      { id: 1, number: 1, tableNumber: 1, active: false, status: 'occupied' },
      { number: 2, active: false },
    ])

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, [
    { id: 1, tableNumber: 1, active: false, status: 'occupied', number: 1 },
    { id: 2, tableNumber: 2, active: false, status: 'free', number: 2 },
  ])
})

test('PUT requires admin authorization and rejects invalid table lists', async () => {
  let transactionCalls = 0
  prisma.$transaction = async () => {
    transactionCalls += 1
  }

  const unauthorized = await request(createApp())
    .put('/api/v1/tables')
    .send([{ number: 1, active: false }])
  const invalid = await request(createApp())
    .put('/api/v1/tables')
    .set('Authorization', `Bearer ${adminToken()}`)
    .send([{ number: 0, active: false }])

  assert.equal(unauthorized.status, 401)
  assert.equal(invalid.status, 400)
  assert.equal(transactionCalls, 0)
})

test('unknown API routes return a readable JSON error', async () => {
  const response = await request(createApp()).get('/api/v1/unknown')

  assert.equal(response.status, 404)
  assert.equal(response.body.error.message, 'API endpoint not found')
})
