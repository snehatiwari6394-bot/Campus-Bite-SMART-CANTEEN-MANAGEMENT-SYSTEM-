# CampusBite REST API Documentation

Base URL: `/api`

## Authentication
- `POST /api/auth/student/login` — Body: `{ identifier, password }` (Accepts Enrollment Number or Mobile Number)
- `POST /api/auth/student/register` — Body: `{ enrollmentNumber, fullName, mobileNumber, email, department, semester, password }`
- `POST /api/auth/student/reset-password` — Body: `{ identifier, newPassword }`
- `POST /api/auth/staff/login` — Body: `{ identifier, password }`
- `POST /api/auth/admin/login` — Body: `{ identifier, password }`

## Menu & Inventory
- `GET /api/menu/categories`
- `POST /api/menu/categories` (Staff/Admin)
- `GET /api/menu/items`
- `POST /api/menu/items` (Staff/Admin)
- `PUT /api/menu/items/:id` (Staff/Admin)
- `DELETE /api/menu/items/:id` (Staff/Admin)
- `PATCH /api/inventory/:foodItemId` (Staff/Admin)

## Orders & Tracking
- `POST /api/orders` (Student) — Supports optional `voucherCode` and `ONLINE_DEMO` / `CASH_COUNTER` payment
- `GET /api/orders/my` (Student)
- `GET /api/orders` (Staff/Admin)
- `POST /api/orders/:id/cancel` (Student)
- `PATCH /api/orders/:id/status` (Staff/Admin) — Transitions `ORDER_PLACED -> ACCEPTED -> PREPARING -> READY_FOR_COLLECTION -> COMPLETED` (also deducts inventory & evaluates ₹1,000 voucher reward threshold)
- `POST /api/orders/check-uncollected` (Staff/Admin)

## Rewards, Penalties, Reports & Demo Seeding
- `GET /api/rewards/my` (Student)
- `GET /api/rewards/overview` (Staff/Admin)
- `GET /api/penalties/my` (Student)
- `GET /api/penalties` (Staff/Admin)
- `PATCH /api/penalties/:id` (Admin)
- `GET /api/reports/summary` (Staff/Admin)
- `GET /api/admin/users`, `POST /api/admin/users/student`, `POST /api/admin/users/staff`, `DELETE /api/admin/users/:role/:id`
- `GET /api/admin/settings`, `PUT /api/admin/settings`
- `POST /api/demo/seed-extra` — Adds extra demo students, menu items, and sample orders
