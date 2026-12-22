import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { env } from '../src/config/env.js'

function adminToken() {
  return jwt.sign({ sub: 1, role: 'admin' }, env.jwtSecret)
}

test('PATCH /orders/:id shares auth and validation with /orders/:id/status', async () => {
  const unauthenticated = await request(createApp())
    .patch('/api/v1/orders/1')
    .send({ status: 'accepted' })
  const aliasInvalid = await request(createApp())
    .patch('/api/v1/orders/1')
    .set('Authorization', `Bearer ${adminToken()}`)
    .send({ status: 'invalid' })
  const canonicalInvalid = await request(createApp())
    .patch('/api/v1/orders/1/status')
    .set('Authorization', `Bearer ${adminToken()}`)
    .send({ status: 'invalid' })

  assert.equal(unauthenticated.status, 401)
  assert.equal(aliasInvalid.status, 400)
  assert.equal(canonicalInvalid.status, 400)
})
