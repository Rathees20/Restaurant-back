# QR Restaurant Backend — Node.js + PostgreSQL

REST API and Socket.IO backend for the QR restaurant ordering system.

## Requirements

- Node.js 20+
- PostgreSQL 14+

## Setup

```bash
npm install
cp .env.example .env
# Edit DATABASE_URL and JWT_SECRET
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
npm run dev
```

The API runs at `http://localhost:5000/api/v1`.
Health check: `GET http://localhost:5000/health`.

## Seed login

- Email: `admin@restaurant.local`
- Password: `Admin@123`

Change the seed password before deployment.

## Key endpoints

- `GET /api/v1/menu`
- `GET /api/v1/categories`
- `POST /api/v1/categories` (admin only; create a category before adding menu items)
- `GET /api/v1/tables`
- `POST /api/v1/tables` (admin only; create one table with `{ "tableNumber": 10 }`; numeric strings from form inputs are accepted)
- `PUT /api/v1/tables` (admin only; save a table list such as `[{ "number": 10, "active": false }]`; adds missing tables and updates only `active` on existing tables; never deletes rows or changes order status)
- Tables have a separate `active` flag for the admin page; it does not change order occupancy status.
- `GET /api/v1/tables/:number`
- `POST /api/v1/orders`
- `GET /api/v1/orders?table=5`
- `PATCH /api/v1/orders/:id` and `PATCH /api/v1/orders/:id/status` (staff status updates)
- `GET /api/v1/bills/table/:number`
- `POST /api/v1/bills/table/:number/close`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/staff` (admin only; create a kitchen or cashier account)
- `GET /api/v1/reports/sales`

For an existing database created before table activation was added, run `npx prisma db push` once to add the `active` column without changing existing table rows or order statuses.

Staff endpoints require:

```text
Authorization: Bearer <jwt>
```

### Staff login flow

1. Start the backend and database using the setup steps above. The seeded admin can log in with `admin@restaurant.local` / `Admin@123` for local development.
2. Log in at `POST /api/v1/auth/login` with `{ "email": "...", "password": "..." }`. The response contains a JWT and a user object with the user's `role`.
3. While logged in as admin, create kitchen or cashier accounts at `POST /api/v1/auth/staff`. Send the admin JWT as `Authorization: Bearer <jwt>` and a body such as `{ "name": "Kitchen Staff", "email": "kitchen@restaurant.local", "password": "Kitchen@123", "role": "kitchen" }`. The endpoint accepts only `kitchen` and `cashier`; the seeded admin account provides the admin login.
4. After login, store the token securely and send it as a Bearer token on staff-only API requests. Use the returned `user.role` to route to the admin, kitchen, or cashier screen. A role is enforced by the API too; frontend route checks alone are not authorization.
5. Customers do not log in. Keep customer menu/table/order requests on the public endpoints without an Authorization header.

Socket.IO events:

- `order:new`
- `order:updated`
- `menu:updated`
- `bill:closed`
