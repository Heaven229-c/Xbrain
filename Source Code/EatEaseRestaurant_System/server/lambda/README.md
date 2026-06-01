# EatEase W5 Chat Lambda

This Lambda is the production W5 chatbot surface:

```text
Frontend AI chat -> API Gateway REST API -> Lambda -> Amazon Bedrock
```

Deploy this function as `eatease-prod-chat-handler`.

## Environment

```text
MODEL_ID=<bedrock-model-id>
MODEL_PROVIDER=titan
CORS_ALLOW_ORIGIN=https://<cloudfront-domain>
MAX_TOKENS=700
TEMPERATURE=0.4
```

Use `MODEL_PROVIDER=anthropic` when `MODEL_ID` is an Anthropic Claude model.

## Package

```powershell
cd "Source Code\EatEaseRestaurant_System\server\lambda"
npm install
npm run build:zip
```

Upload `eatease-chat-lambda.zip` to Lambda.

For the W5 DLQ evidence, invoke the function asynchronously with:

```bash
aws lambda invoke \
  --function-name eatease-prod-chat-handler \
  --invocation-type Event \
  --payload "{\"body\":\"{\\\"message\\\":\\\"__force_error__\\\"}\"}" \
  response.json
```

The handler re-throws that forced error so the Lambda async failure destination or DLQ receives the failed invocation record.
