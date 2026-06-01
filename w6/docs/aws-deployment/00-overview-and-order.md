# 00. W5 Production Deployment Order

Đây là source of truth cho thứ tự triển khai Week 5. Các file `01` đến `09` là hướng dẫn chi tiết theo từng phase. File `11` dùng để gom evidence và teardown sau khi đã chụp đủ bằng chứng.

Không chuyển sang phase sau nếu gate của phase hiện tại chưa xong.

## 1. Production decisions

```text
Database: RDS MySQL only
MongoDB: not used
Secret store: SSM Parameter Store SecureString
Backend runtime: ECS Fargate in private app subnets
AWS service access: VPC endpoints
Third-party egress: NAT Gateway only if needed
MH2 security:
  No NAT -> Hardened SG + NACL
  NAT used by private workloads -> AWS Network Firewall
AI chat: API Gateway -> Lambda -> Amazon Bedrock
Serverless scaling evidence: Lambda async failure -> SQS DLQ
```

## 2. Target architecture

```text
Users
  -> CloudFront + WAF
  -> S3 private frontend bucket with OAC
  -> ALB in public subnets
  -> ECS Fargate backend in private app subnets
  -> RDS MySQL in private data subnets
  -> VPC endpoints for AWS service access

W5 additions:
  App VPC <-> Data VPC peering
  VPC Flow Logs on both VPCs
  Hardened boundary security
  EFS shared file system mounted by ECS
  AWS Backup for EFS + RDS + EBS
  API Gateway REST API POST /chat
  Lambda async failure destination to SQS DLQ
```

## 3. Service placement

Inside App VPC:

```text
Public subnets:
  ALB
  optional NAT Gateway

Private app subnets:
  ECS Fargate backend
  EFS mount targets
  Interface VPC endpoint ENIs

Private data subnets:
  RDS MySQL
```

Outside App VPC, regional managed services:

```text
API Gateway
Lambda
Amazon Bedrock
SQS
CloudWatch
ECR
SSM Parameter Store
KMS
AWS Backup
```

Data VPC:

```text
Private verifier/data tier for W5 multi-VPC evidence
Non-overlapping CIDR 10.1.0.0/16
Peered with App VPC
Flow Logs enabled
```

## 4. Naming

Use one region:

```text
ap-southeast-1
```

Resource names:

| Resource | Name |
|---|---|
| App VPC | `eatease-prod-app-vpc` |
| Data VPC | `eatease-prod-data-vpc` |
| Public route table | `eatease-prod-public-rt` |
| Private app route table | `eatease-prod-private-app-rt` |
| Private data route table | `eatease-prod-private-data-rt` |
| ALB SG | `eatease-prod-alb-sg` |
| API/ECS SG | `eatease-prod-api-sg` |
| RDS SG | `eatease-prod-rds-sg` |
| EFS SG | `eatease-prod-efs-sg` |
| VPC endpoint SG | `eatease-prod-vpce-sg` |
| RDS subnet group | `eatease-prod-rds-subnet-group` |
| RDS instance | `eatease-prod-mysql` |
| DB name | `eatease_prod` |
| DB app user | `eatease_app` |
| ECR repo | `eatease-prod-api` |
| ECS cluster | `eatease-prod-cluster` |
| ECS service | `eatease-prod-api-svc` |
| EFS file system | `eatease-prod-shared-efs` |
| Chat API | `eatease-prod-chat-api` |
| Chat Lambda | `eatease-prod-chat-handler` |
| Chat DLQ | `eatease-prod-chat-dlq` |
| Backup vault | `eatease-prod-backup-vault` |

## 5. Required tags

Apply to every billable resource:

```text
Application=EatEase
Environment=prod
Owner=<teamlead-email>
CostCenter=G7
ManagedBy=manual-w5
```

## 6. Phase-based deployment order

### Phase 1. Network foundation

Reference:

```text
01-network-vpc-subnets.md
```

Do:

```text
Create App VPC
Create 2 AZ / 6 subnets
Create Internet Gateway
Create route tables
Create ALB SG, API SG, RDS SG
Add safe NACL deny rule if choosing MH2 Path B
```

Gate:

```text
VPC CIDR 10.0.0.0/16 exists
6 subnets exist across 2 AZ
Private data route table has no internet route
RDS SG allows 3306 only from API SG
No public SSH/RDP
```

### Phase 2. RDS foundation

Reference:

```text
02-rds-only-mysql.md
```

Do:

```text
Create DB subnet group from private data subnets
Create RDS MySQL with public access = No
Create eatease_app DB user
Test SELECT DATABASE()
```

Gate:

```text
RDS status = Available
RDS endpoint copied
eatease_app can connect
No public 3306 rule
Automated backup >= 7 days
Encryption enabled
```

### Phase 3. SSM parameters and local env

Reference:

```text
03-secrets-and-env.md
```

Do:

```text
Create SSM String parameters for non-sensitive config
Create SSM SecureString parameters for password/JWT
Prepare local .env for DB_DRIVER=rds
Prepare IAM policy for ECS execution role
```

Gate:

```text
/eatease/prod/rds/host exists
/eatease/prod/rds/password is SecureString
/eatease/prod/jwt/access is SecureString
/eatease/prod/jwt/refresh is SecureString
No /eatease/prod/mongodb/url
```

### Phase 4. RDS schema creation

Reference:

```text
04-rds-schema-check.md
```

Do one of these:

```text
Option A: Run npm run rds:check from local through VPN/SSM tunnel.
Option B: Run npm run rds:check from a temporary bastion with Node installed.
Option C: Delay schema creation until ECS one-off task exists in Phase 6.
```

Gate before production app test:

```text
npm run rds:check succeeds
SHOW TABLES works
Core tables exist
```

### Phase 5. VPC endpoints and MH2 security decision

Reference:

```text
05-vpc-endpoints-private-access.md
```

Do:

```text
Create endpoint SG
Create S3 Gateway endpoint
Create ECR API endpoint
Create ECR DKR endpoint
Create CloudWatch Logs endpoint
Create SSM endpoint
Create KMS endpoint
Choose MH2 security path:
  no NAT -> Hardened SG + NACL
  NAT for third-party APIs -> AWS Network Firewall before NAT
```

Gate:

```text
Endpoint SG allows 443 from API SG
Private DNS enabled for interface endpoints
S3 Gateway endpoint attached to private app route table
Chosen MH2 path is written in W5_evidence.md
```

### Phase 6. Backend image and ECS service

Reference:

```text
06-backend-ecs-alb.md
```

Do:

```text
Create ECR repository
Build and push Docker image
Create CloudWatch log group
Create ECS execution role and task role
Attach SSM/KMS permissions to ECS execution role
Create ECS cluster
Create task definition and map SSM parameters
Create target group
Create ALB
Create ECS service in private app subnets
Run rds:check as ECS one-off task if not done earlier
```

Gate:

```text
ECS task runs with public IP disabled
ALB target healthy
CloudWatch logs show server started
GET /health returns status=ok
Task definition has DB_DRIVER=rds
Task definition has no MONGODB_URL
```

### Phase 7. Frontend

Reference:

```text
07-frontend-s3-cloudfront.md
```

Do:

```text
Create private S3 bucket
Create CloudFront distribution with OAC
Add ALB origin and /api/* behavior, or use HTTPS API domain
Attach WAF
Build frontend with VITE_API_URL
Upload build to S3
Invalidate CloudFront
After Phase 8, rebuild with VITE_CHAT_API_URL
```

Gate:

```text
Frontend loads through CloudFront
Frontend can call backend API
S3 bucket is private, OAC only
WAF is attached
```

### Phase 8. W5 chatbot

Reference:

```text
08-w5-bedrock-api-gateway-chatbot.md
```

Do:

```text
Enable Bedrock model access
Create SQS DLQ
Create Lambda role
Create Lambda chat handler
Create API Gateway POST /chat
Create API key and usage plan
Test 403 without key
Test 200 with key
Force async Lambda failure and show DLQ message
```

Placement decision:

```text
API Gateway, Lambda, Bedrock, SQS are regional managed services.
They are not subnets inside the App VPC unless you explicitly attach Lambda to a VPC.
```

Gate:

```text
Frontend chat uses VITE_CHAT_API_URL
API Gateway requires API key
Usage plan has rate and burst limit
DLQ receives forced failure record
```

### Phase 9. W5 multi-VPC, EFS, backup/restore

Reference:

```text
09-w5-efs-backup-restore.md
```

Do:

```text
Create Data VPC
Create VPC peering
Enable VPC Flow Logs
Create private Data VPC verifier EC2 for connectivity test
Create EFS in App VPC private app tier
Mount EFS to ECS
Create AWS Backup vault and plan
Include EFS, RDS, and EBS in the plan
Perform restore test
```

Gate:

```text
VPC peering active
Routes exist both ways
Flow Logs have sample entries
ECS one-off task reaches Data VPC verifier EC2
EFS write/read works from ECS
Backup plan includes EFS, RDS, and EBS
Restore job completed
Restored RDS shows readable known data
```

### Phase 10. Evidence and teardown

Reference:

```text
11-evidence-and-teardown.md
W5_evidence.md
```

Do:

```text
Fill every W5_evidence.md section
Link screenshots or sanitized command outputs
Check architecture diagram against AWS console
Prepare Friday demo order
Prepare teardown order
```

Gate:

```text
Every W5 must-have has evidence
Friday slides link to W5_evidence.md
No resource is deleted before evidence is backed up
```

## 7. Production network position

For production:

```text
Private ECS tasks
No public IP on ECS
No public RDS
VPC endpoints for AWS service traffic
NAT Gateway only if app must call external third-party APIs
If NAT Gateway exists for ECS/EC2/Lambda egress, W5 MH2 requires AWS Network Firewall path A
```

AWS service traffic should use endpoints:

```text
ECR
S3
CloudWatch Logs
SSM Parameter Store
KMS
```

NAT Gateway is only for:

```text
Stripe
Google/Facebook OAuth
Cloudinary
External email provider
External AI API outside AWS
```

## 8. RDS-only rule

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

Only use Mongo migration if you have old MongoDB data to carry over before W5. It is not part of the W5 production path.
