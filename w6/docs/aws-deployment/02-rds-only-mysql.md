# 02. RDS-only MySQL Setup

Phase: 2.

This project path does not use MongoDB. RDS MySQL is the primary database from the beginning.

Do this only after `01-network-vpc-subnets.md` is complete, especially the private data subnets, DB subnet group target subnets, and RDS security group rule.

## 1. Generate passwords

Generate master password:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Generate app user password:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Keep them in a private password manager. Do not paste passwords into screenshots or reports.

## 2. Create DB subnet group

AWS Console:

```text
RDS -> Subnet groups -> Create DB subnet group
```

Use:

```text
Name: eatease-prod-rds-subnet-group
Description: Private data subnets for EatEase RDS
VPC: eatease-prod-app-vpc
```

Add only:

```text
eatease-prod-private-data-a
eatease-prod-private-data-b
```

Do not add public subnets.

## 3. Create RDS MySQL

AWS Console:

```text
RDS -> Databases -> Create database
```

Use:

```text
Creation method: Standard create
Engine: MySQL
Engine version: MySQL 8.x
Template: Dev/Test for workshop cost control, Production for real production
```

Settings:

```text
DB instance identifier: eatease-prod-mysql
Master username: admin
Master password: <generated-master-password>
Initial database name: eatease_prod
```

Instance:

```text
Workshop: db.t4g.micro or db.t4g.small if available
Production baseline: db.t4g.small or higher
```

Storage:

```text
Storage type: gp3
Allocated storage: 20 GiB
Storage autoscaling: Enabled
Max storage: 100 GiB for workshop
```

Availability:

```text
Production: Multi-AZ = Yes
Workshop cost-controlled demo: Single-AZ is acceptable if documented
```

Connectivity:

```text
VPC: eatease-prod-app-vpc
DB subnet group: eatease-prod-rds-subnet-group
Public access: No
VPC security group: eatease-prod-rds-sg
Port: 3306
```

Backup:

```text
Automated backups: Enabled
Retention: 7 days minimum
Copy tags to snapshots: Enabled
Deletion protection: Enabled for production; disable only before teardown
```

Encryption:

```text
Storage encrypted: Enabled
KMS key: aws/rds for workshop; customer-managed KMS for stronger production evidence
```

Tags:

```text
Application=EatEase
Environment=prod
Owner=<teamlead-email>
CostCenter=G7
ManagedBy=manual-w5
```

Wait until:

```text
Status = Available
```

## 4. Copy endpoint

RDS:

```text
Databases -> eatease-prod-mysql -> Connectivity & security
```

Copy:

```text
RDS_HOST=<rds-endpoint>
RDS_PORT=3306
```

## 5. Create app database user

Do not use master user `admin` from the backend.

Connect from one of:

```text
Temporary bastion EC2
ECS one-off task
SSM Session Manager port forwarding
```

If using temporary bastion, temporarily allow:

```text
RDS SG inbound MYSQL 3306 from bastion SG
```

Then connect:

```bash
mysql -h <RDS_HOST> -P 3306 -u admin -p
```

Create app user:

```sql
CREATE DATABASE IF NOT EXISTS eatease_prod
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'eatease_app'@'%'
  IDENTIFIED BY '<generated-app-user-password>';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON eatease_prod.*
  TO 'eatease_app'@'%';

FLUSH PRIVILEGES;
```

Test:

```bash
mysql -h <RDS_HOST> -P 3306 -u eatease_app -p eatease_prod
```

```sql
SELECT DATABASE();
SELECT NOW();
```

Remove the temporary bastion rule after use.

## 6. Create schema with app code

In RDS-only mode:

```text
Use: npm run rds:check
Do not use: npm run rds:migrate:mongo
```

Run from a host that can reach private RDS:

```bash
cd "Source Code/EatEaseRestaurant_System/server"
npm install
npm run rds:check
```

Expected:

```text
RDS connection OK
Sequelize sync completed
Tables created
```

Verify:

```sql
SHOW TABLES;
SELECT COUNT(*) FROM users;
SELECT COUNT(*) FROM products;
SELECT COUNT(*) FROM restaurant_tables;
SELECT COUNT(*) FROM table_orders;
```

For a new DB, zero rows are normal.

## 7. Seed minimum data

Minimum demo data:

```text
1 admin user
1 cashier/waiter user
2 categories
5 products
3 restaurant tables
1 optional voucher
1 booking test
1 table order test
```

Preferred path:

```text
Start backend with DB_DRIVER=rds
Use API/UI to create users/categories/products/tables
Generate QR for tables
Test booking and table order
```

Do not insert plaintext passwords through SQL. Use bcrypt hashes or API flows.

## 8. Evidence

Capture:

```text
RDS Available
Public access = No
RDS subnet group uses private data subnets
RDS SG 3306 only from API SG
Automated backups enabled
Encryption enabled
eatease_app SELECT DATABASE() success
npm run rds:check success
SHOW TABLES output
No MONGODB_URL
```
