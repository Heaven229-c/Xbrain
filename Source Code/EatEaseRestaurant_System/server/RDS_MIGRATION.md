# MongoDB to Amazon RDS MySQL Migration

## Current State

The running Express API still uses MongoDB through Mongoose. The RDS layer is now present in parallel under:

```text
server/rds
server/config/connectRDS.js
```

This is Phase 1 of the migration. It lets the team create an RDS schema, test RDS connectivity, and migrate low-risk reference data while keeping the existing app stable.

Phase 2 adds RDS-backed controllers for:

```text
category
subCategory
product
table
table QR
```

Phase 3 adds RDS-backed auth/user basics:

```text
auth middleware
admin middleware
optional auth middleware
register
verify email
login/logout
refresh token
user details
user points
change/verify password
admin user management
loyalty history read
```

Phase 4 adds RDS-backed voucher workflows:

```text
voucher CRUD
bulk delete
bulk status update
available voucher lookup
apply voucher
best voucher
voucher analytics backed by table_orders when present
```

Phase 5 adds RDS-backed booking workflows:

```text
create booking
list/get/update booking
cancel/confirm booking
available tables for booking
customer booking lookup
booking deposit Stripe session
booking report
booking pre-order items
```

Phase 6 completes the main RDS-backed transactional API surface:

```text
table order lifecycle
cashier payment confirmation
voucher/reward points on table orders
payment details/refund/receipt helpers
admin order list/status update compatibility routes
dashboard report aggregates
table-auth QR login and customer table linking
support chat HTTP API and socket persistence
table_orders/table_order_items/payments/loyalty_transactions/support_chats/ai_chats migration
```

They are enabled only when:

```text
DB_DRIVER=rds
```

For the W5 RDS-only deployment, use `DB_DRIVER=rds`. Keep `DB_DRIVER=mongo` only for legacy local testing or one-time migration from old MongoDB data.

In `DB_DRIVER=rds`, unsupported user flows return `501` instead of silently using MongoDB:

```text
forgot password
avatar upload
Google login
Facebook login
AI chat message endpoint
Stripe table-order webhook
Stripe payment webhook
```

## Commands

```bash
npm run rds:check
npm run rds:sync
npm run rds:migrate:mongo
```

`rds:check` authenticates to RDS and creates missing tables without destructive changes.

`rds:sync` runs Sequelize sync with `alter`. Use it for development only, not for a production change window without a backup.

`rds:migrate:mongo` migrates the currently supported collections:

```text
categories
sub_categories
products
restaurant_tables
users
customers
vouchers
bookings
booking_pre_order_items
table_orders
table_order_items
payments
loyalty_transactions
support_chats
support_chat_messages
ai_chats
ai_chat_messages
product/category/subcategory/voucher join tables
```

## Why IDs Stay As CHAR(24)

MongoDB ObjectIds are preserved as `CHAR(24)` primary keys. This reduces frontend/API breakage during the migration and keeps existing references traceable for evidence and rollback.

## Remaining Hardening

The final code paths that still need focused integration tests before an RDS production cutover are:

```text
Stripe webhook replay for booking deposit, table order, and payment webhooks
```

For W5 production, AI chat is served by API Gateway -> Lambda -> Bedrock from `server/lambda/chat-handler.mjs`. The RDS Express AI chat route can remain `501` when the frontend is configured with `VITE_CHAT_API_URL`.

The RDS controllers intentionally return `501` for webhook handlers that require external service evidence. Do not mark Stripe fully migrated until webhook idempotency, duplicate-event handling, and failed-payment paths are tested.

## W5/W6 Evidence Rules

Do not put plaintext secrets in reports or screenshots.

Use AWS Secrets Manager or SSM Parameter Store for:

```text
RDS password
JWT secrets
Stripe keys
Gemini/API keys
email/cloudinary credentials
```

For restore evidence, show real data integrity:

```text
SELECT COUNT(*) FROM products;
SELECT id, name, price FROM products LIMIT 5;
```

Do not rely only on `Restore job COMPLETED`.
