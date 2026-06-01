# W5 Evidence Pack - EatEase Restaurant

> Fill this file while deploying. Do not wait until the final presentation.

## 1. Cover

```text
Group ID:
Members:
Repo link:
Prior week evidence link:
AWS region: ap-southeast-1
Application URL:
Backend ALB/API URL:
Chat API Gateway URL:
```

## 2. MH1 - Multi-VPC Connectivity

Chosen path:

```text
Path A - VPC Peering
```

Rationale:

```text
EatEase keeps the main web/API/RDS workload in App VPC and uses Data VPC as the private data/ops tier. Peering proves controlled private routing between tiers without exposing RDS or ECS publicly.
```

Evidence to paste/link:

```text
[ ] App VPC CIDR 10.0.0.0/16 screenshot
[ ] Data VPC CIDR 10.1.0.0/16 screenshot
[ ] VPC peering active screenshot
[ ] App route table: 10.1.0.0/16 -> peering
[ ] Data route table: 10.0.0.0/16 -> peering
[ ] Connectivity test output
[ ] VPC Flow Logs enabled on both VPCs
[ ] Flow Logs sample ACCEPT entry
```

Connectivity command/result:

```bash
curl http://<private-ip-or-endpoint>:8080/health
```

Flow Logs sample:

```text
<paste sanitized log line here>
```

## 3. MH2 - Firewall / Hardened SG + NACL

Chosen path:

```text
Choose one:
- Path A - AWS Network Firewall, required if NAT Gateway is used for private workload egress.
- Path B - Hardened SG + NACL, valid only if no ECS/EC2/Lambda workload has outbound internet via NAT.
```

Rationale:

```text
<Write the exact reason for the chosen path. If Stripe/OAuth/Cloudinary/email/external AI APIs are enabled from private ECS through NAT, choose Path A.>
```

Evidence:

```text
[ ] Security groups have no 22/3389 from 0.0.0.0/0
[ ] RDS SG allows 3306 only from API/ECS SG
[ ] EFS SG allows 2049 only from API/ECS SG
[ ] Explicit NACL DENY rule screenshot
[ ] Negative test screenshot/output
```

If Path A:

```text
[ ] Network Firewall endpoints in dedicated firewall subnets
[ ] Stateful rule group
[ ] Alert Logs enabled
[ ] Route: private app subnet -> firewall endpoint -> NAT
[ ] Allowed request visible
[ ] Blocked request visible in alert logs
```

Negative test:

```bash
nc -vz <private-or-public-target> 22
```

Expected:

```text
Denied / timeout / REJECT log
```

## 4. MH3 - File Storage + Backup Plan

EFS:

```text
File system:
Mount path: /mnt/eatease-shared
Mounted by: ECS task in private app subnet
Purpose: shared uploads/reports/chatbot config evidence
```

Mount evidence:

```bash
echo "w5-efs-test $(date -Iseconds)" > /mnt/eatease-shared/w5-test.txt
cat /mnt/eatease-shared/w5-test.txt
```

Backup plan:

```text
Vault:
Plan:
Schedule: daily
Retention: >= 7 days
```

Resources covered:

```text
[ ] EFS - eatease-prod-shared-efs
[ ] RDS - eatease-prod-mysql
[ ] EBS - <volume-id>
```

Restore test:

```text
Restored resource:
Restore job ID:
Restore status: COMPLETED
Known data checked:
```

RDS restored data proof:

```sql
SELECT COUNT(*) FROM products;
SELECT id, name, price FROM products LIMIT 5;
```

Evidence:

```text
[ ] EFS mount targets screenshot
[ ] EFS SG screenshot
[ ] ECS task mount/write/read output
[ ] Backup vault screenshot
[ ] Backup plan screenshot
[ ] Recovery point screenshot
[ ] Restore job completed screenshot
[ ] Restored data query screenshot
```

## 5. MH4 - API Gateway

Architecture:

```text
Frontend AI chat -> API Gateway REST API POST /chat -> Lambda eatease-prod-chat-handler -> Bedrock
```

Config:

```text
API name:
Stage:
Route:
Lambda:
Auth method: API key for W5 demo
Usage plan rate:
Usage plan burst:
```

Unauthenticated test:

```bash
curl -i -X POST https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat \
  -H "content-type: application/json" \
  -d "{\"message\":\"Goi y mon an cho 2 nguoi\"}"
```

Expected:

```text
HTTP 403
```

Authenticated test:

```bash
curl -i -X POST https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat \
  -H "content-type: application/json" \
  -H "x-api-key: <redacted>" \
  -d "{\"message\":\"Goi y mon an cho 2 nguoi\"}"
```

Expected:

```text
HTTP 200
success=true
data.reply exists
```

Evidence:

```text
[ ] API Gateway resource tree
[ ] POST /chat Lambda proxy integration
[ ] API key required
[ ] Usage plan rate/burst
[ ] 403 curl screenshot
[ ] 200 curl screenshot
[ ] Frontend chat through CloudFront screenshot
```

## 6. MH5 - Scaling Pattern

Chosen pattern:

```text
Async Invocation + SQS DLQ
```

Function:

```text
eatease-prod-chat-handler
```

Failure test:

```bash
aws lambda invoke \
  --function-name eatease-prod-chat-handler \
  --invocation-type Event \
  --payload "{\"body\":\"{\\\"message\\\":\\\"__force_error__\\\"}\"}" \
  response.json
```

Expected:

```text
Lambda async request accepted
CloudWatch Logs show ForcedW5DlqError
SQS DLQ receives failed invocation record
```

Evidence:

```text
[ ] Lambda async config screenshot
[ ] SQS DLQ screenshot
[ ] CloudWatch error log screenshot
[ ] DLQ message body/error screenshot
```

## 7. Application Carry-Forward Verification

End-to-end app actions:

```text
[ ] Frontend loads from CloudFront
[ ] User/admin login works
[ ] RDS query/API action works
[ ] Representative restaurant workflow works: booking/table order/product/admin action
[ ] AI chat works via API Gateway
```

Screenshots:

```text
[ ] Live app UI
[ ] Backend `/health`
[ ] RDS table/query
[ ] Bedrock/Lambda response
```

Trainer feedback addressed:

```text
Prior feedback:
W5 change that addresses it:
```

## 8. Negative Security Tests

At least one per W5 addition:

```text
[ ] MH1: route/security test showing blocked unintended path
[ ] MH2: SSH/blocked domain/NACL deny test
[ ] MH3: EFS 2049 denied from non-app source
[ ] MH4: API Gateway without key returns 403
[ ] MH5: forced Lambda failure lands in DLQ
```

Paste outputs/screenshots:

```text
<links or sanitized command outputs>
```

## 9. Friday Demo Order

```text
1. Show architecture diagram matching AWS console.
2. Open CloudFront app and run one real workflow.
3. Show VPC peering and Flow Logs.
4. Show firewall/hardened SG+NACL negative test.
5. Show EFS write/read from private ECS.
6. Show AWS Backup plan and restore job with readable data.
7. Run API Gateway 403 and 200 curl tests.
8. Show Lambda async failure and SQS DLQ message.
9. State one prior feedback item and how W5 fixed it.
```
