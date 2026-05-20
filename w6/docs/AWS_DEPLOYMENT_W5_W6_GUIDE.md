# EatEase AWS Deployment Guide for W5/W6

Guide nay duoc tach thanh nhieu file nho de khong bo sot phan quan trong. Huong chinh: **RDS-first, khong dung MongoDB**.

Bat dau theo thu tu nay:

1. [00-overview-and-order.md](aws-deployment/00-overview-and-order.md)
2. [01-network-vpc-subnets.md](aws-deployment/01-network-vpc-subnets.md)
3. [02-rds-only-mysql.md](aws-deployment/02-rds-only-mysql.md)
4. [03-secrets-and-env.md](aws-deployment/03-secrets-and-env.md)
5. [04-vpc-endpoints-private-access.md](aws-deployment/04-vpc-endpoints-private-access.md)
6. [05-backend-ecs-alb.md](aws-deployment/05-backend-ecs-alb.md)
7. [06-frontend-s3-cloudfront.md](aws-deployment/06-frontend-s3-cloudfront.md)
8. [07-w5-bedrock-api-gateway-chatbot.md](aws-deployment/07-w5-bedrock-api-gateway-chatbot.md)
9. [08-w5-efs-backup-restore.md](aws-deployment/08-w5-efs-backup-restore.md)
10. [09-w6-operations.md](aws-deployment/09-w6-operations.md)
11. [10-evidence-and-teardown.md](aws-deployment/10-evidence-and-teardown.md)

Neu ban dang lam ngay bay gio, dung file 01 -> 02 -> 03 truoc:

```text
VPC 2 AZ / 6 subnets
-> DB subnet group
-> RDS MySQL private
-> Secrets Manager
-> VPC endpoints for private AWS service access
-> npm run rds:check
```

Khong dung trong RDS-only path:

```text
DB_DRIVER=mongo
MONGODB_URL
npm run rds:migrate:mongo
```

Dung:

```text
DB_DRIVER=rds
npm run rds:check
```
