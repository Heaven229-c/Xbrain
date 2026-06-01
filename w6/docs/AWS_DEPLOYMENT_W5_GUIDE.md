# EatEase AWS Deployment Guide for W5

Đây là file index cho lộ trình Week 5.

Hướng chính:

```text
RDS-first
No MongoDB in production path
Private ECS
Private RDS
API Gateway -> Lambda -> Bedrock for AI chat
Evidence-first deployment
```

## 1. File bắt buộc đọc trước

```text
w6/docs/W5_project_announcement.md
w6/docs/w5.md
w6/docs/W5_evidence.md
```

Vai trò của từng file:

| File | Dùng để làm gì |
|---|---|
| `W5_project_announcement.md` | Yêu cầu gốc của trainer |
| `w5.md` | Hướng dẫn step-by-step ngắn gọn cho team |
| `W5_evidence.md` | Evidence pack phải nộp |
| `aws-deployment/00-overview-and-order.md` | Source of truth cho thứ tự triển khai |

## 2. Thứ tự triển khai W5

Làm theo đúng thứ tự:

1. [00-overview-and-order.md](aws-deployment/00-overview-and-order.md)
2. [01-network-vpc-subnets.md](aws-deployment/01-network-vpc-subnets.md)
3. [02-rds-only-mysql.md](aws-deployment/02-rds-only-mysql.md)
4. [03-secrets-and-env.md](aws-deployment/03-secrets-and-env.md)
5. [04-rds-schema-check.md](aws-deployment/04-rds-schema-check.md)
6. [05-vpc-endpoints-private-access.md](aws-deployment/05-vpc-endpoints-private-access.md)
7. [06-backend-ecs-alb.md](aws-deployment/06-backend-ecs-alb.md)
8. [07-frontend-s3-cloudfront.md](aws-deployment/07-frontend-s3-cloudfront.md)
9. [08-w5-bedrock-api-gateway-chatbot.md](aws-deployment/08-w5-bedrock-api-gateway-chatbot.md)
10. [09-w5-efs-backup-restore.md](aws-deployment/09-w5-efs-backup-restore.md)
11. [11-evidence-and-teardown.md](aws-deployment/11-evidence-and-teardown.md)

Các file ngoài danh sách trên không thuộc checklist W5 bắt buộc.

## 3. Nếu đang triển khai ngay bây giờ

Nếu RDS foundation đã xong, tiếp tục theo thứ tự:

```text
Phase 3: SSM Parameter Store
Phase 4: npm run rds:check if you can reach private RDS
Phase 5: VPC endpoints
Phase 6: ECS backend
```

Nếu chưa có đường connect tới private RDS:

```text
Finish VPC endpoints.
Deploy ECS task definition.
Run npm run rds:check as an ECS one-off task.
```

## 4. Không dùng trong W5 RDS-only path

```text
DB_DRIVER=mongo
MONGODB_URL
npm run rds:migrate:mongo
```

Chỉ dùng:

```text
DB_DRIVER=rds
npm run rds:check
```

## 5. W5 gate trước Friday

Trước khi demo, phải trả lời được toàn bộ câu hỏi này:

```text
App có chạy end-to-end qua CloudFront không?
Architecture diagram có khớp AWS console không?
Trainer feedback cũ đã được address bằng thay đổi nào?
App VPC và Data VPC có route peering hai chiều không?
VPC Flow Logs có sample ACCEPT/REJECT không?
MH2 chọn Path A hay Path B, vì sao?
EFS có mount từ private ECS task không?
AWS Backup có cover EFS, RDS, EBS không?
Restore test có readable data không?
API Gateway /chat có 403 without key và 200 with key không?
Lambda async failure có vào SQS DLQ không?
W5_evidence.md đã có link screenshot/output cho từng mục chưa?
```
