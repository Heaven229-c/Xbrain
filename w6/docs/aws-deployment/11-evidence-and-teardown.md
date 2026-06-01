# 11. W5 Evidence Pack and Teardown

Final phase for Week 5.

Collect evidence throughout deployment. Do not wait until the final presentation, and do not tear down any resource until the evidence is captured and backed up.

Primary evidence file:

```text
w6/docs/W5_evidence.md
```

## 1. Evidence folder structure

Use this structure if you store screenshots in the repo or a shared drive:

```text
w6/docs/evidence/
  01-network/
  02-rds/
  03-ssm-parameters/
  04-rds-schema-check/
  05-vpc-endpoints-mh2/
  06-backend/
  07-frontend/
  08-api-gateway-bedrock-dlq/
  09-multivpc-efs-backup/
  10-final-checks/
```

## 2. Carry-forward evidence

Capture:

```text
CloudFront frontend URL
One real application workflow
Backend /health response
ALB target healthy
ECS task in private app subnet
RDS private database
Architecture diagram matching AWS console
One prior trainer feedback item and the W5 fix
```

## 3. RDS-first evidence

Capture:

```text
VPC 10.0.0.0/16
6 subnets across 2 AZ
Private data route table without IGW/NAT default route
DB subnet group uses private data subnets only
RDS public access = No
RDS SG 3306 only from API/ECS SG
RDS Available
Automated backup >= 7 days
Encryption enabled
eatease_app can connect
npm run rds:check success
SHOW TABLES output
DB_DRIVER=rds
No MONGODB_URL
```

## 4. W5 must-have evidence

MH1 Multi-VPC:

```text
App VPC CIDR
Data VPC CIDR
VPC peering active
Routes both ways
Connectivity test
VPC Flow Logs enabled
Sample ACCEPT/REJECT log line
```

MH2 Boundary security:

```text
Chosen path: Network Firewall, or Hardened SG + NACL
Written rationale
No 22/3389 from 0.0.0.0/0
RDS 3306 only from API/ECS SG
EFS 2049 only from API/ECS SG
Negative test output
Firewall alert logs if using Network Firewall
```

MH3 File storage and backup:

```text
EFS encrypted
EFS mount targets in private app subnets
EFS mounted by ECS
File write/read from /mnt/eatease-shared
AWS Backup vault
Backup plan schedule and retention
Resource selection includes EFS, RDS, EBS
Recovery point
Restore job completed
Readable restored data
```

MH4 API Gateway:

```text
API Gateway REST API POST /chat
Lambda proxy integration
API key required
Usage plan rate and burst
curl without key -> HTTP 403
curl with key -> HTTP 200
Frontend chat through CloudFront -> API Gateway
```

MH5 Scaling pattern:

```text
Lambda async invocation config
On-failure destination or DLQ = SQS
Forced failure command
CloudWatch log showing ForcedW5DlqError
SQS DLQ message body/error
```

## 5. Minimum final check

Before Friday demo:

```text
[ ] W5_evidence.md has no empty mandatory section.
[ ] Every screenshot hides secrets and API keys.
[ ] Architecture diagram matches deployed resources.
[ ] Frontend uses VITE_CHAT_API_URL for production build.
[ ] Backend task definition has DB_DRIVER=rds.
[ ] Backend task definition has no MONGODB_URL.
[ ] API Gateway 403 and 200 commands are ready.
[ ] Restore test screenshot shows readable data.
[ ] DLQ screenshot shows the failed invocation record.
```

## 6. Rollback

Backend:

```text
Keep previous ECR image tag.
Rollback ECS service to previous task definition revision.
```

Frontend:

```text
Use S3 versioning to restore old objects.
Create CloudFront invalidation.
```

Database:

```text
Create RDS snapshot before schema/data changes.
Restore snapshot to new DB if needed.
Point RDS_HOST to restored endpoint only after validation.
```

## 7. Teardown order after evidence is safe

Delete or stop in this order:

```text
1. Back up W5_evidence.md and screenshots.
2. ECS service desired count = 0.
3. ALB and target groups.
4. NAT Gateway if created.
5. API Gateway stage/API/key/usage plan if no longer needed.
6. Lambda function and SQS DLQ after DLQ evidence is saved.
7. RDS snapshot if needed, then delete RDS.
8. Restored RDS test instance.
9. EFS after backup and restore evidence.
10. AWS Backup plan/vault only after confirming what must be retained.
11. VPC endpoints.
12. VPC peering.
13. CloudFront disable, then delete after disabled.
14. S3 buckets after evidence backup.
15. CloudWatch logs if allowed by team policy.
16. SSM parameters if no longer needed.
17. VPC/subnets/route tables/security groups.
```

High-cost resources to check:

```text
NAT Gateway
RDS
Restored RDS test instance
ALB
ECS running tasks
EFS
Bedrock provisioned throughput if accidentally enabled
```
