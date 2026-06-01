# 04. RDS Schema Check

Phase: 4.

This phase creates and verifies the MySQL schema from the application code. It happens after RDS and SSM parameters exist, but the exact place where you run the command depends on whether you can reach the private RDS instance.

Do not run Mongo migration in this RDS-only path.

## 1. Goal

Run:

```bash
npm run rds:check
```

Expected result:

```text
RDS connection OK
Tables created or already exist
No destructive schema reset
```

## 2. Choose where to run it

Use one option only.

Option A, local machine with private access:

```text
Use this if your machine reaches RDS through VPN, SSM tunnel, or bastion port forwarding.
```

Option B, temporary bastion:

```text
Use this if you have a controlled EC2 bastion in a public subnet.
Allow RDS 3306 from bastion SG temporarily.
Remove the temporary rule after validation.
```

Option C, ECS one-off task:

```text
Use this if RDS is fully private and you do not have a local/bastion path.
Finish 05-vpc-endpoints-private-access.md and 06-backend-ecs-alb.md first.
Then run npm run rds:check as an ECS one-off task in private app subnets.
```

For a production-style W5 deployment, Option C is the cleanest when you do not already have VPN/SSM access.

## 3. Local `.env` requirement

If running from local or bastion, `Source Code/EatEaseRestaurant_System/server/.env` must use:

```text
NODE_ENV=development
DB_DRIVER=rds
RDS_HOST=<private-rds-endpoint>
RDS_PORT=3306
RDS_DB_NAME=eatease_prod
RDS_USERNAME=eatease_app
RDS_PASSWORD=<app-user-password>
RDS_SSL=true
RDS_SQL_LOGGING=false
SECRET_KEY_ACCESS_TOKEN=<local-test-value>
SECRET_KEY_REFRESH_TOKEN=<local-test-value>
```

Do not use:

```text
DB_DRIVER=mongo
MONGODB_URL
```

## 4. Run from local or bastion

```bash
cd "Source Code/EatEaseRestaurant_System/server"
npm run rds:check
```

Then verify with MySQL:

```sql
USE eatease_prod;
SHOW TABLES;
SELECT COUNT(*) FROM products;
```

If `products` is empty, that is acceptable for a fresh RDS-only deployment. The important proof is that the schema exists and the application can connect.

## 5. Run as ECS one-off task

If you choose Option C, do this after file 06 creates the ECS task definition.

Run task:

```text
ECS -> Clusters -> eatease-prod-cluster -> Tasks -> Run new task
Launch type: Fargate
Task definition: eatease-prod-api-task
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-api-sg
Public IP: Disabled
Container command override:
  npm run rds:check
```

Required before this works:

```text
VPC endpoints for ECR, S3, CloudWatch Logs, SSM, and KMS exist
ECS execution role can read /eatease/prod/* parameters
RDS SG allows 3306 from API SG
```

## 6. Troubleshooting

Connection timeout:

```text
Check RDS public access = No
Check you are running from a private path that can reach RDS
Check RDS SG allows 3306 from API SG or temporary bastion SG
Check private data route table
```

Authentication failed:

```text
Check RDS_USERNAME
Check RDS_PASSWORD in SSM or local .env
Check eatease_app exists in MySQL
```

SSL error:

```text
Keep RDS_SSL=true for AWS RDS.
If local testing fails only because of certificate validation, document it and fix the Sequelize SSL config rather than disabling SSL in production.
```

## 7. Evidence

Capture:

```text
npm run rds:check success
SHOW TABLES output
DB_DRIVER=rds
RDS public access = No
No MONGODB_URL
No npm run rds:migrate:mongo
```
