# 06. W5 Bedrock Chatbot: API Gateway, Lambda, DLQ

This file covers the missing W5 AI chatbot layer in detail.

Required flow:

```text
Frontend Chat UI
  -> API Gateway POST /chat
  -> Lambda eatease-prod-chat-handler
  -> Amazon Bedrock model
  -> response

Failure path:
  Lambda async failure
  -> SQS DLQ
  -> CloudWatch Logs evidence
```

## 1. Enable Bedrock model access

AWS Console:

```text
Amazon Bedrock -> Model access
```

Choose a text/chat model available in your account and region, for example an Amazon Titan or Anthropic Claude model if allowed by the workshop account.

Record the model ID. Example placeholder:

```text
MODEL_ID=<bedrock-model-id>
```

If model access is not approved in the workshop account, document that and use the Bedrock console screenshot showing access status. For production evidence, use an enabled model.

## 2. Create SQS DLQ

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

Keep the queue URL and ARN.

## 3. Create Lambda IAM role

IAM role:

```text
eatease-prod-chat-lambda-role
```

Trust policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "lambda.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

Permissions:

```text
AWSLambdaBasicExecutionRole
```

Inline policy, scope resources as tightly as possible:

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

For a stricter production policy, replace `Resource: "*"` with the model ARN supported by your selected Bedrock model.

## 4. Create Lambda function

AWS Console:

```text
Lambda -> Create function
Author from scratch
```

Use:

```text
Function name: eatease-prod-chat-handler
Runtime: Node.js 22.x
Architecture: arm64 if available
Role: eatease-prod-chat-lambda-role
Timeout: 30 seconds
Memory: 512 MB
```

Environment variables:

```text
MODEL_ID=<bedrock-model-id>
APP_NAME=EatEase
```

## 5. Lambda code sample

Use this minimal Lambda handler. Adjust the request body format if your frontend sends different keys.

```js
import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION });

export const handler = async (event) => {
  try {
    const body = typeof event.body === "string" ? JSON.parse(event.body || "{}") : event.body || {};
    const message = String(body.message || "").trim();

    if (!message) {
      return json(400, { success: false, message: "message is required" });
    }

    if (message === "__force_error__") {
      throw new Error("Forced W5 DLQ test error");
    }

    const prompt = [
      "You are EatEase restaurant assistant.",
      "Answer in Vietnamese.",
      "Help customers with menu, booking, table ordering, voucher, and restaurant support.",
      `Customer message: ${message}`
    ].join("\n");

    const payload = buildModelPayload(prompt);

    const command = new InvokeModelCommand({
      modelId: process.env.MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(payload)
    });

    const response = await client.send(command);
    const raw = new TextDecoder().decode(response.body);
    const parsed = JSON.parse(raw);

    return json(200, {
      success: true,
      answer: extractText(parsed),
      modelId: process.env.MODEL_ID
    });
  } catch (error) {
    console.error("chat handler failed", error);
    return json(500, { success: false, message: error.message });
  }
};

function buildModelPayload(prompt) {
  return {
    inputText: prompt,
    textGenerationConfig: {
      maxTokenCount: 512,
      temperature: 0.4,
      topP: 0.9
    }
  };
}

function extractText(parsed) {
  return parsed.results?.[0]?.outputText
    || parsed.outputText
    || parsed.content?.[0]?.text
    || JSON.stringify(parsed);
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type,x-api-key",
      "access-control-allow-methods": "OPTIONS,POST"
    },
    body: JSON.stringify(body)
  };
}
```

Important: the payload shape differs by Bedrock model provider. The example above is Titan-style. If you choose Claude or another model, adjust `buildModelPayload` and `extractText` to that model's documented schema.

## 6. Add Lambda dependency

If editing inline does not support installing packages, create a local Lambda package:

```bash
mkdir eatease-chat-lambda
cd eatease-chat-lambda
npm init -y
npm install @aws-sdk/client-bedrock-runtime
```

Put handler code in `index.mjs`, then zip:

```bash
Compress-Archive -Path index.mjs,node_modules,package.json,package-lock.json -DestinationPath eatease-chat-lambda.zip
```

Upload ZIP to Lambda.

## 7. Configure DLQ / failure destination

For W5 evidence, configure failure retention.

Lambda:

```text
Configuration -> Asynchronous invocation
Maximum retry attempts: 0 or 1 for demo
On failure destination: SQS eatease-prod-chat-dlq
```

Note: API Gateway invokes Lambda synchronously by default. For DLQ demo, invoke Lambda asynchronously with CLI or create a separate async test route/event.

Async test:

```bash
aws lambda invoke \
  --function-name eatease-prod-chat-handler \
  --invocation-type Event \
  --payload "{\"body\":\"{\\\"message\\\":\\\"__force_error__\\\"}\"}" \
  response.json
```

Then check SQS DLQ for a failed event.

## 8. Create API Gateway

AWS Console:

```text
API Gateway -> Create API -> HTTP API
```

Use:

```text
API name: eatease-prod-chat-api
Integration: Lambda eatease-prod-chat-handler
Route: POST /chat
Stage: prod
```

Enable CORS:

```text
Allowed origins: https://<cloudfront-domain>
Allowed methods: POST, OPTIONS
Allowed headers: content-type, x-api-key
```

For stricter W5 evidence, use REST API with API key + usage plan, because HTTP API API-key support differs from REST API usage plans. If trainer expects API key and usage plan, choose REST API.

## 9. REST API option with API key

Create:

```text
API Gateway -> REST API
Resource: /chat
Method: POST
Integration: Lambda proxy integration
API key required: true
Deploy stage: prod
Usage plan:
  Rate: 10 req/sec
  Burst: 20
API key:
  eatease-prod-chat-client-key
```

Test without key:

```text
Expected: 403
```

Test with key:

```bash
curl -X POST https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat \
  -H "content-type: application/json" \
  -H "x-api-key: <api-key>" \
  -d "{\"message\":\"Goi y mon an cho 2 nguoi\"}"
```

Expected:

```text
HTTP 200 with answer
```

## 10. Frontend integration

Use API Gateway URL for chatbot only:

```text
VITE_CHAT_API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat
```

Do not replace your main backend API URL unless you intentionally route all chat through API Gateway.

## 11. Evidence checklist

Capture:

```text
Bedrock model access enabled
Lambda function config
Lambda IAM role with bedrock invoke permission
API Gateway route POST /chat
API key or auth setting
Successful POST /chat response
Unauthorized request returns 403
CloudWatch Lambda logs
Forced async failure
SQS DLQ message
```

## 12. Official references

- Bedrock model access: https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html
- Bedrock inference API: https://docs.aws.amazon.com/bedrock/latest/userguide/inference-api.html
- API Gateway Lambda proxy integration: https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html
- Lambda async failure destinations/DLQ: https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-retain-records.html
