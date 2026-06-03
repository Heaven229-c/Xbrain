# W5 Evidence Pack - EatEase Restaurant

Mentor-facing evidence for Week 5. This file only claims items that have evidence. Phase 9 work is listed as pending and must not be presented as completed.

## 1. Submission Summary

```text
Project: EatEase Restaurant
AWS account: 419022576090
AWS region: ap-southeast-1
Application URL: https://xplorers.cloud
CloudFront URL: https://d27oerrmjeibis.cloudfront.net
Backend ALB: http://eatease-prod-alb-584641180.ap-southeast-1.elb.amazonaws.com
Chat API Gateway: https://rajfcexo6f.execute-api.ap-southeast-1.amazonaws.com/prod/chat
```

| Area | Status | Notes |
|---|---|---|
| Carry-forward app | Done | Frontend is live; ECS backend is healthy; product API reads RDS data |
| MH1 Multi-VPC | Pending | Data VPC / peering / route / connectivity evidence is not completed yet |
| MH2 Firewall | Partial | Security Group restrictions are captured; final explicit NACL deny test is still pending |
| MH3 File storage + backup | Pending | EFS and AWS Backup restore evidence is not completed yet |
| MH4 API Gateway | Partial | API key and usage plan are configured; Bedrock model access/quota prevents successful model response |
| MH5 Scaling pattern | Done | Lambda async failure destination sends failed invocation records to SQS DLQ |

## 2. Architecture

```text
Users
  -> xplorers.cloud
  -> CloudFront + S3 private frontend

Application API
  -> CloudFront /api/*
  -> Public ALB
  -> ECS Fargate backend in private app subnets
  -> RDS MySQL in private data subnets

AI Chat
  -> API Gateway REST API POST /chat
  -> Lambda eatease-prod-chat-handler
  -> Amazon Bedrock

Failure handling evidence
  -> Lambda async failure destination
  -> SQS DLQ eatease-prod-chat-dlq
```

![W5 architecture](image/w5-01-architecture.png)

## 3. Carry-Forward Application Evidence

### 3.1 Live Web And RDS-Backed Product API

Evidence target:

```text
The production site loads from the custom domain and product data is returned by the backend API.
```

![Application live and product API](image/w5-02-app-live-api.png)

### 3.2 ECS Service And ALB Health

Evidence target:

```text
ECS service is running 1/1 and the ALB target group is healthy.
```

![ECS service and ALB target healthy](image/w5-03-deployment-ecs-alb.png)

## 4. MH2 Firewall / Hardened SG Evidence

Current implementation uses Security Groups to restrict the critical traffic path:

| Security boundary | Expected rule |
|---|---|
| ALB -> API | API task port `8080` only from ALB Security Group |
| API -> RDS | RDS port `3306` only from API Security Group |
| Public admin access | No public `22` or `3389` exposure |

### 4.1 API Security Group

![MH2 API security group](image/w5-08a-mh2-api-security-group.png)

### 4.2 RDS Security Group

![MH2 RDS security group](image/w5-08b-mh2-rds-security-group.png)

Remaining MH2 gap:

```text
Add one explicit NACL DENY rule and capture a negative test screenshot before claiming MH2 as fully complete.
```

## 5. MH4 API Gateway Evidence

Implemented path:

```text
Frontend chatbot
  -> API Gateway REST API /prod/chat
  -> Lambda chat handler
  -> Bedrock model invocation attempt
```

Security configuration:

```text
API key is required for POST /chat.
Usage plan is attached to the API key.
For this W5 demo, the API key is used only to prove API Gateway authorization and throttling.
Do not expose the key value in screenshots or commits.
Production hardening should move the key behind a backend proxy or authenticated authorizer instead of shipping it in frontend code.
```

### 5.1 API Resource Requires API Key

![MH4 API Gateway resource and auth](image/w5-13-mh4-api-resource-auth.png)

### 5.2 Usage Plan

![MH4 API Gateway usage plan](image/w5-14-mh4-usage-plan.png)

### 5.3 API Test

Evidence target:

```text
Unauthenticated request returns 403.
Authenticated request reaches Lambda/API Gateway path.
The API key value is redacted in the screenshot.
```

![MH4 API Gateway tests](image/w5-15-mh4-api-tests.png)

Known limitation:

```text
The AWS account currently cannot use the required Bedrock model because of account/model access or quota limitation. Therefore, the submission should not claim a successful AI model response yet.
```

## 6. MH5 Scaling Pattern Evidence

Implemented pattern:

```text
Lambda asynchronous invocation
  -> OnFailure destination
  -> SQS dead-letter queue
```

This proves that failed asynchronous workloads are captured for later inspection instead of being silently lost.

### 6.1 Lambda Async Failure Destination

![MH5 Lambda async failure destination](image/w5-16-mh5-lambda-async-destination.png)

### 6.2 SQS DLQ Failed Invocation Record

![MH5 SQS DLQ message](image/w5-17-mh5-sqs-dlq-message.png)

## 7. Negative Tests

| Requirement | Negative test evidence | Status |
|---|---|---|
| MH2 firewall | Explicit NACL deny blocks selected traffic | Pending |
| MH4 API Gateway | Request without API key returns 403 | Captured in `image/w5-15-mh4-api-tests.png` |
| MH5 async failure | Forced Lambda error appears in SQS DLQ | Captured in `image/w5-17-mh5-sqs-dlq-message.png` |

## 8. Extra Screenshots Available

These screenshots are included as appendix context. They support the main evidence above but should not be used to claim pending MH1/MH2/MH3 items as fully completed.

### 8.1 Network Layout Context

![Appendix network layout](image/w5-a1-network-layout.png)

```text
VPC/subnet layout context for the current W5 deployment.
```

### 8.2 RDS Private And Encrypted Context

![Appendix RDS private encrypted](image/w5-a2-rds-private-encrypted.png)

```text
RDS is private and encrypted. Use this as supporting context for the application data tier.
```

### 8.3 SSM Parameters Redacted

![Appendix SSM parameters redacted](image/w5-a3-ssm-parameters-redacted.png)

```text
RDS and JWT configuration values are stored in SSM Parameter Store. Secret values are hidden.
```

### 8.4 CloudFront And S3 Origin Context

![Appendix CloudFront and S3 origins](image/w5-a4-cloudfront-s3-origins.png)

```text
CloudFront frontend distribution context, including S3 frontend origin and application routing context.
```

### 8.5 VPC Endpoints Context

![Appendix VPC endpoints](image/w5-a5-vpc-endpoints.png)

```text
VPC endpoint context for private AWS service access.
```

### 8.6 Chat Lambda Configuration Context

![Appendix chat Lambda config](image/w5-a6-chat-lambda-config.png)

```text
Chat Lambda configuration context for the API Gateway -> Lambda -> Bedrock path.
```

### 8.7 Browser Chat Request Context

![Appendix chat browser network](image/w5-a7-chat-browser-network.png)

```text
Browser request reaches API Gateway /prod/chat. OPTIONS succeeds; POST reaches the backend path but the model response is limited by current Bedrock account/model access.
```

## 9. Mentor Demo Order

```text
1. Open the architecture diagram.
2. Open https://xplorers.cloud and show the live application.
3. Show product API / product list proving RDS-backed data is available.
4. Show ECS service running 1/1 and ALB target healthy.
5. Show API SG and RDS SG restrictions.
6. Show API Gateway /chat requires API key and is attached to a usage plan.
7. Show unauthenticated 403 and authenticated request reaching the backend path.
8. Explain Bedrock quota/model-access limitation clearly.
9. Show Lambda OnFailure destination and SQS DLQ failed record.
10. State that MH1 and MH3 are not claimed until Phase 9 evidence is completed.
```

## 10. Final Review Checklist

```text
[ ] No AWS access key, secret access key, RDS password, JWT secret, or API key value is visible.
[ ] Evidence only claims completed work.
[ ] Pending MH1/MH2/MH3 gaps are clearly marked.
[ ] Screenshot filenames match the files in docs/image.
[ ] The API key is redacted in API Gateway test screenshots.
[ ] Bedrock limitation is explained without claiming a successful model response.
```
