# 00. Overview and Deployment Order

Muc tieu: deploy EatEase len AWS theo huong production-style, nhung van lam duoc trong W5/W6.

Target architecture:

```text
Users
  -> CloudFront + WAF
  -> S3 private frontend bucket with OAC
  -> ALB in public subnets
  -> ECS Fargate backend in private app subnets
  -> RDS MySQL in private data subnets
  -> VPC endpoints for private AWS service access

W5:
  API Gateway -> Lambda -> Amazon Bedrock chatbot
  Lambda failure -> SQS DLQ
  App VPC <-> Data VPC peering
  EFS shared file system
  AWS Backup restore evidence

W6:
  Cost allocation tags
  Budget + cost guard
  CloudWatch dashboard/alarm/log query
  Self-healing security guard
```

## Naming

Use one region:

```text
ap-southeast-1
```

Resource names:

| Resource | Name |
|---|---|
| VPC | `eatease-prod-app-vpc` |
| Public route table | `eatease-prod-public-rt` |
| Private app route table | `eatease-prod-private-app-rt` |
| Private data route table | `eatease-prod-private-data-rt` |
| ALB SG | `eatease-prod-alb-sg` |
| API SG | `eatease-prod-api-sg` |
| RDS SG | `eatease-prod-rds-sg` |
| RDS subnet group | `eatease-prod-rds-subnet-group` |
| RDS instance | `eatease-prod-mysql` |
| DB name | `eatease_prod` |
| DB app user | `eatease_app` |
| ECR repo | `eatease-prod-api` |
| ECS cluster | `eatease-prod-cluster` |
| ECS service | `eatease-prod-api-svc` |
| Chat Lambda | `eatease-prod-chat-handler` |
| Chat DLQ | `eatease-prod-chat-dlq` |
| VPC endpoint SG | `eatease-prod-vpce-sg` |

## Required tags

Apply to every billable resource:

```text
Application=EatEase
Environment=prod
Owner=<teamlead-email>
CostCenter=G7
ManagedBy=manual-w5-w6
```

Then activate these in Billing -> Cost allocation tags:

```text
Application
Environment
Owner
CostCenter
```

## Correct order

Do not start with frontend. Do this:

1. Network: VPC, 2 AZ, 6 subnets, route tables.
2. Security groups: ALB, API/ECS, RDS.
3. RDS: DB subnet group, MySQL private DB, app user.
4. Secrets: RDS password, JWT secrets.
5. VPC endpoints: S3 gateway, ECR, Logs, Secrets Manager, KMS, SSM, optional Bedrock Runtime.
6. RDS schema: `npm run rds:check`.
7. Backend: ECR, ECS task, ALB.
8. Frontend: S3, CloudFront, WAF.
9. W5 add-ons: API Gateway/Lambda/Bedrock/DLQ, EFS, Backup restore.
10. W6 ops: cost, monitoring, self-healing.

## Production network position

For production, prefer:

```text
Private ECS tasks
No public IP on ECS
No public RDS
VPC endpoints for AWS service access
NAT Gateway only if the app must reach external internet services
```

NAT Gateway is acceptable for practical production when the app must call external APIs such as Stripe, Google/Facebook login, Cloudinary, or email providers. But AWS service traffic such as ECR, CloudWatch Logs, Secrets Manager, S3, KMS, and SSM should use VPC endpoints where possible.

## RDS-only rule

For this deployment:

```text
DB_DRIVER=rds
```

Do not configure:

```text
DB_DRIVER=mongo
MONGODB_URL
```

Do not run:

```bash
npm run rds:migrate:mongo
```

Only use Mongo migration if you have old MongoDB data to carry over.
