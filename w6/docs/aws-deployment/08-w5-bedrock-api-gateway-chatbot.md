# 08. W5 Chatbot: API Gateway, Lambda, Bedrock, DLQ

Phase: 8.

Muc tieu Week 5:

```text
Frontend AI chat
  -> API Gateway REST API POST /chat
  -> Lambda eatease-prod-chat-handler
  -> Amazon Bedrock
  -> response

Async failure test
  -> Lambda failed invocation
  -> SQS DLQ or on-failure destination
```

Khong goi Lambda truc tiep tu frontend. Khong de frontend tiep tuc goi `/api/chat/message` trong production neu da trien khai W5 chatbot.

## 1. Source code da co san

Lambda handler nam tai:

```text
Source Code/EatEaseRestaurant_System/server/lambda/chat-handler.mjs
```

Frontend da ho tro bien moi:

```text
VITE_CHAT_API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat
VITE_CHAT_API_KEY=<api-gateway-api-key>
```

Neu `VITE_CHAT_API_URL` duoc set, AI chat se di qua API Gateway. Neu khong set, local dev van fallback ve backend `/api/chat/message`.

## 2. Enable Bedrock model access

AWS Console:

```text
Amazon Bedrock -> Model access
```

Chon model co san trong workshop account. Ghi lai:

```text
MODEL_ID=<bedrock-model-id>
MODEL_PROVIDER=titan|anthropic
```

Vi du:

```text
MODEL_PROVIDER=titan      # Amazon Titan-style payload
MODEL_PROVIDER=anthropic  # Claude-style payload
```

## 3. Tao SQS DLQ

AWS Console:

```text
SQS -> Create queue
```

Use:

```text
Type: Standard
Name: eatease-prod-chat-dlq
Encryption: SSE-SQS or KMS
```

Ghi lai queue ARN.

## 4. Tao Lambda IAM role

Role:

```text
eatease-prod-chat-lambda-role
```

Attach:

```text
AWSLambdaBasicExecutionRole
```

Inline policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "bedrock:InvokeModel",
        "bedrock:InvokeModelWithResponseStream"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": "sqs:SendMessage",
      "Resource": "arn:aws:sqs:ap-southeast-1:<account-id>:eatease-prod-chat-dlq"
    }
  ]
}
```

Production stricter: doi `Resource: "*"` thanh ARN cua Bedrock model neu model ho tro ARN scoping.

## 5. Package Lambda

Tu workspace:

```powershell
cd "Source Code\EatEaseRestaurant_System\server\lambda"
npm install
npm run build:zip
```

Upload file:

```text
eatease-chat-lambda.zip
```

Lambda setting:

```text
Function name: eatease-prod-chat-handler
Runtime: Node.js 22.x
Architecture: arm64
Timeout: 30 seconds
Memory: 512 MB
Role: eatease-prod-chat-lambda-role
```

Environment:

```text
MODEL_ID=<bedrock-model-id>
MODEL_PROVIDER=titan
CORS_ALLOW_ORIGIN=https://<cloudfront-domain>
MAX_TOKENS=700
TEMPERATURE=0.4
```

## 6. Configure async failure destination / DLQ

Lambda:

```text
Configuration -> Asynchronous invocation
Maximum retry attempts: 0 or 1 for demo
On failure destination: SQS eatease-prod-chat-dlq
```

Quan trong: DLQ/on-failure destination chi nhan record khi async invocation bi fail that su. Handler trong repo se re-throw message `__force_error__` de tao evidence.

Test:

```bash
aws lambda invoke \
  --function-name eatease-prod-chat-handler \
  --invocation-type Event \
  --payload "{\"body\":\"{\\\"message\\\":\\\"__force_error__\\\"}\"}" \
  response.json
```

Expected:

```text
Lambda async invocation accepted
CloudWatch Logs co ForcedW5DlqError
SQS DLQ co failed invocation record
```

## 7. Create API Gateway REST API

Dung REST API de co API key + usage plan ro rang cho Week 5.

AWS Console:

```text
API Gateway -> REST API -> Build
API name: eatease-prod-chat-api
Resource: /chat
Method: POST
Integration type: Lambda proxy integration
Lambda: eatease-prod-chat-handler
API key required: true
Deploy stage: prod
```

CORS:

```text
Allowed origin: https://<cloudfront-domain>
Allowed methods: POST, OPTIONS
Allowed headers: content-type,x-api-key,authorization
```

Usage plan:

```text
Name: eatease-prod-chat-usage-plan
Rate: 10 requests/second
Burst: 20
API stage: eatease-prod-chat-api / prod
API key: eatease-prod-chat-client-key
```

Note: API key duoc dung cho Week 5 evidence va throttling. Production that nen them Cognito hoac Lambda Authorizer neu endpoint phuc vu user cong khai.

## 8. Test 200 and 403

No key:

```bash
curl -i -X POST https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat \
  -H "content-type: application/json" \
  -d "{\"message\":\"Goi y mon an cho 2 nguoi\"}"
```

Expected:

```text
HTTP 403
```

With key:

```bash
curl -i -X POST https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat \
  -H "content-type: application/json" \
  -H "x-api-key: <api-key>" \
  -d "{\"message\":\"Goi y mon an cho 2 nguoi\"}"
```

Expected:

```text
HTTP 200
JSON success=true, data.reply exists
```

## 9. Frontend production env

Create:

```text
Source Code/EatEaseRestaurant_System/client/.env.production
```

Use:

```text
VITE_API_URL=https://<alb-or-api-domain>
VITE_SERVER_URL=https://<alb-or-api-domain>
VITE_CHAT_API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat
VITE_CHAT_API_KEY=<api-key>
```

Build lai frontend va upload CloudFront/S3 theo file `07-frontend-s3-cloudfront.md`.

## 10. Evidence checklist

Capture:

```text
Bedrock model access enabled
Lambda function config + environment
Lambda IAM role has Bedrock invoke permission
API Gateway REST API POST /chat
API key required = true
Usage plan rate/burst
curl without x-api-key returns 403
curl with x-api-key returns 200
CloudWatch Lambda log for success
Async forced failure command
SQS DLQ message
Frontend .env.production without showing API key value
Frontend chat works through CloudFront
```

## Official references

- API Gateway usage plans and API keys: https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html
- Lambda async failure destinations and DLQ: https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-retain-records.html
- Bedrock inference API: https://docs.aws.amazon.com/bedrock/latest/userguide/inference-api.html
