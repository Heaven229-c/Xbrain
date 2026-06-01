# 08. W5 Chatbot: API Gateway, Lambda, Bedrock, DLQ

Phase: 8.

Goal: satisfy W5 MH4 and MH5 with the existing AI chat path:

```text
Frontend CloudFront
  -> API Gateway REST API POST /chat
  -> Lambda eatease-prod-chat-handler
  -> Amazon Bedrock
```

Scaling evidence:

```text
Lambda async forced failure -> SQS DLQ
```

Placement:

```text
API Gateway: outside App VPC
Lambda chatbot: outside App VPC
Amazon Bedrock: outside App VPC
SQS DLQ: outside App VPC
```

Do not create a Bedrock VPC endpoint for this design. Do not attach the chatbot Lambda to the App VPC unless it must access private RDS, which it currently does not.

## 1. Where to run commands

AWS Console:

```text
Enable Bedrock model access
Create SQS DLQ
Create Lambda role/function/config
Create API Gateway REST API
Create usage plan and API key
```

Shell commands for Lambda packaging can run from:

```text
Local machine
or the same temporary EC2 builder used in Phase 6
```

The packaging machine does not need access to private RDS.

## 2. Source code already exists

Lambda handler:

```text
Source Code/EatEaseRestaurant_System/server/lambda/chat-handler.mjs
```

Lambda package config:

```text
Source Code/EatEaseRestaurant_System/server/lambda/package.json
```

Frontend already supports:

```text
VITE_CHAT_API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat
VITE_CHAT_API_KEY=<api-gateway-api-key>
```

If `VITE_CHAT_API_URL` is set, frontend chat calls API Gateway. If it is not set, local development falls back to backend `/api/chat/message`.

## 3. Enable Bedrock model access

AWS Console:

```text
Amazon Bedrock -> Model access
```

Choose one available model in the workshop account and record:

```text
MODEL_ID=<bedrock-model-id>
MODEL_PROVIDER=titan|anthropic
```

Examples:

```text
MODEL_PROVIDER=titan
MODEL_PROVIDER=anthropic
```

Use only one model for W5 evidence.

## 4. Create SQS DLQ

AWS Console:

```text
SQS -> Create queue
```

Use:

```text
Type: Standard
Name: eatease-prod-chat-dlq
Encryption: SSE-SQS
```

Copy the queue ARN:

```text
arn:aws:sqs:ap-southeast-1:<account-id>:eatease-prod-chat-dlq
```

## 5. Create Lambda IAM role

Create role:

```text
Name: eatease-prod-chat-lambda-role
Trusted entity: Lambda
```

Attach managed policy:

```text
AWSLambdaBasicExecutionRole
```

Add inline policy:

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

Do not attach VPC, RDS, ECS, or broad admin permissions to this Lambda role.

## 6. Package Lambda

Install Lambda dependencies:

```bash
cd "Source Code/EatEaseRestaurant_System/server/lambda"
npm install
```

If running on Windows/PowerShell:

```powershell
npm run build:zip
```

If running on Linux/EC2 builder:

```bash
if ! command -v zip >/dev/null 2>&1; then
  sudo yum install -y zip || (sudo apt-get update && sudo apt-get install -y zip)
fi

zip -r eatease-chat-lambda.zip chat-handler.mjs package.json package-lock.json node_modules
```

Expected output in both cases:

```text
eatease-chat-lambda.zip
```

Do not include the whole server project in the Lambda zip.

## 7. Create Lambda function

AWS Console:

```text
Lambda -> Create function -> Author from scratch
```

Use:

```text
Function name: eatease-prod-chat-handler
Runtime: Node.js 22.x
Architecture: arm64
Timeout: 30 seconds
Memory: 512 MB
Role: eatease-prod-chat-lambda-role
VPC: None
```

Upload:

```text
eatease-chat-lambda.zip
```

Environment variables:

```text
MODEL_ID=<bedrock-model-id>
MODEL_PROVIDER=titan
CORS_ALLOW_ORIGIN=https://<cloudfront-domain>
MAX_TOKENS=700
TEMPERATURE=0.4
```

Use `MODEL_PROVIDER=anthropic` only if the selected model needs Anthropic-style payload.

## 8. Configure async failure destination

AWS Console:

```text
Lambda -> eatease-prod-chat-handler -> Configuration -> Asynchronous invocation
```

Use:

```text
Maximum retry attempts: 0 or 1 for demo
On failure destination: SQS eatease-prod-chat-dlq
```

Important: DLQ/on-failure destination receives a record only when the Lambda is invoked asynchronously and actually fails. The handler supports `__force_error__` for W5 evidence.

## 9. Create API Gateway REST API

Use REST API for clear API key + usage plan evidence.

AWS Console:

```text
API Gateway -> REST API -> Build
```

Use:

```text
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

For W5, API key is enough to prove API layer auth and throttling. For a real public customer endpoint, add Cognito or Lambda Authorizer later.

## 10. Test API Gateway 403 and 200

Run from local machine or EC2 builder.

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
JSON success=true
data.reply exists
```

## 11. Test async failure and DLQ

Run:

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
CloudWatch Logs show ForcedW5DlqError
SQS DLQ receives failed invocation record
```

## 12. Rebuild frontend with chatbot URL

Update:

```text
Source Code/EatEaseRestaurant_System/client/.env.production
```

Use:

```env
VITE_API_URL=https://<cloudfront-domain>
VITE_SERVER_URL=https://<cloudfront-domain>
VITE_CHAT_API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat
VITE_CHAT_API_KEY=<api-key>
```

Then rebuild/upload through Phase 7 commands:

```bash
cd "Source Code/EatEaseRestaurant_System/client"
npm run build
aws s3 sync dist s3://eatease-prod-frontend-<account-id>-ap-southeast-1 --delete
aws cloudfront create-invalidation --distribution-id <distribution-id> --paths "/*"
```

## 13. Evidence checklist

Capture:

```text
Bedrock model access enabled
Lambda function config and environment
Lambda VPC setting = None
Lambda IAM role has Bedrock invoke permission
SQS DLQ exists
Lambda async failure destination points to SQS DLQ
API Gateway REST API POST /chat
API key required = true
Usage plan rate/burst
curl without x-api-key returns 403
curl with x-api-key returns 200
CloudWatch Lambda log for success
CloudWatch Lambda log for ForcedW5DlqError
SQS DLQ message
Frontend .env.production without showing API key value
Frontend chat works through CloudFront
```

## Official references

- API Gateway usage plans and API keys: https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html
- Lambda async failure destinations and DLQ: https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-retain-records.html
- Bedrock inference API: https://docs.aws.amazon.com/bedrock/latest/userguide/inference-api.html
