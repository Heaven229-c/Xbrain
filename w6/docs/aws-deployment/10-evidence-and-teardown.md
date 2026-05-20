# 09. Evidence Pack and Teardown

## 1. Evidence folder structure

Use:

```text
w6/docs/evidence/
  01-network/
  02-rds/
  03-secrets/
  04-backend/
  05-frontend/
  06-bedrock-chatbot/
  07-efs-backup/
  08-cost/
  09-monitoring/
  10-security-guard/
```

## 2. RDS-first evidence

Capture:

```text
VPC 10.0.0.0/16
6 subnets across 2 AZ
Private data route table without IGW
DB subnet group private data subnets only
RDS public access = No
RDS SG 3306 only from API SG
RDS Available
eatease_app can connect
npm run rds:check success
SHOW TABLES output
DB_DRIVER=rds
No MONGODB_URL
```

## 3. W5 evidence

Capture:

```text
CloudFront private S3 OAC
ALB target healthy
ECS private task
RDS private DB
API Gateway POST /chat
Bedrock model access
Lambda logs
DLQ message after forced failure
VPC peering active
EFS write/read
AWS Backup restore with SQL/file proof
```

## 4. W6 evidence

Capture:

```text
Tags on resources
Cost allocation tags activated
Budget configured
Cost guard action
CloudWatch dashboard
Alarm OK/ALARM
Saved Logs Insights query
Self-healing SG guard before/after
CloudTrail remediation event
```

## 5. Rollback

Backend:

```text
Keep previous ECR image tag
Rollback ECS service to previous task definition revision
```

Frontend:

```text
S3 versioning restore old objects
CloudFront invalidation
```

Database:

```text
Create RDS snapshot before schema/data changes
Restore snapshot to new DB if needed
Point RDS_HOST to restored endpoint
```

## 6. Teardown order for W6 cost cap

Delete or stop in this order:

```text
1. ECS service desired count = 0
2. ALB and target groups
3. NAT Gateway if created
4. RDS snapshot if needed, then delete RDS
5. EFS after backup evidence
6. VPC endpoints
7. VPC peering
8. CloudFront disable, then delete after disabled
9. S3 buckets after evidence backup
10. CloudWatch logs if allowed
11. Secrets if no longer needed
12. VPC/subnets/route tables
```

High-cost resources to check:

```text
NAT Gateway
RDS
ALB
ECS running tasks
EFS
Bedrock provisioned throughput if accidentally enabled
OpenSearch if accidentally created
```
