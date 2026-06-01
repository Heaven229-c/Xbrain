# RDS MySQL Migration Layer

This folder contains the first migration phase from MongoDB/Mongoose to Amazon RDS MySQL.

The current Express controllers still use Mongoose. The RDS layer is intentionally isolated so the app can keep running while schema, backup, restore, and data migration are prepared for W5/W6.

## Environment

Copy `server/.env.example` to `.env` and provide:

```text
RDS_HOST
RDS_PORT
RDS_DB_NAME
RDS_USERNAME
RDS_PASSWORD
RDS_SSL
```

For AWS production evidence, store real values in Secrets Manager or SSM Parameter Store. Do not paste secrets into reports, screenshots, or git.

## Commands

Check the RDS connection and create missing tables:

```bash
npm run rds:check
```

Synchronize model changes during development:

```bash
npm run rds:sync
```

Migrate the supported MongoDB collections into RDS:

```bash
npm run rds:migrate:mongo
```

The migration script currently covers:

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
join tables for product/category/subcategory/voucher mappings
```

Phase 2 RDS controllers are available for:

```text
category
subCategory
product
table
table QR
```

Phase 3 RDS auth/user basics are also available for:

```text
auth/admin/optionalAuth middleware
register/login/logout/refresh token
user details and points
admin user management
```

Phase 4 RDS voucher workflows are available for voucher CRUD, checkout lookup/apply/best-voucher, and voucher analytics.

Phase 5 RDS booking workflows are available for booking CRUD, availability lookup, deposit payment session creation, reports, and booking pre-order items.

Phase 6 RDS transactional workflows are available for table order lifecycle, cashier checkout confirmation, voucher/reward points on table orders, payment details/refund/receipt helpers, admin order compatibility routes, dashboard aggregates, table-auth QR login/customer table linking, and support chat HTTP/socket persistence.

Enable them with:

```text
DB_DRIVER=rds
```

When `DB_DRIVER=rds`, `index.js` connects to RDS first. If `MONGODB_URL` is also present, it keeps a legacy MongoDB connection for workflows that have not been migrated yet.

The remaining in-process Express RDS hardening items are:

```text
Stripe webhook replay and idempotency tests
```

For W5 production, AI chat is handled outside the Express API through:

```text
frontend -> API Gateway -> Lambda -> Amazon Bedrock
```

The Express RDS AI chat route can remain disabled (`501`) as long as production frontend uses `VITE_CHAT_API_URL`. Webhook handlers that need external service evidence intentionally return `501` until they have replay-test evidence for duplicate Stripe events, failed payments, and refund paths.
