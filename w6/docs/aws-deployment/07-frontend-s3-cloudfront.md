# 07. Frontend: S3 Private Bucket, CloudFront OAC, WAF

Phase: 7.

Do this after the backend ALB/API URL is known.

Do not build the final frontend environment until the backend endpoint is stable, because `VITE_API_URL` must point to the deployed backend.

## 1. Create frontend bucket

Bucket name must be globally unique:

```text
eatease-prod-frontend-<account-id>-ap-southeast-1
```

AWS Console:

```text
S3 -> Create bucket
```

Settings:

```text
Block all public access: ON
Bucket versioning: ON
Default encryption: SSE-S3 or SSE-KMS
Object ownership: Bucket owner enforced
Static website hosting: OFF
```

Static website hosting stays OFF because CloudFront OAC reads the private bucket.

## 2. Create CloudFront distribution

```text
CloudFront -> Create distribution
Origin: S3 bucket
Origin access: Origin Access Control (OAC)
Viewer protocol policy: Redirect HTTP to HTTPS
Allowed methods: GET, HEAD, OPTIONS
Default root object: index.html
```

After distribution creation, CloudFront will provide an S3 bucket policy. Apply it to the frontend bucket.

## 3. SPA fallback

CloudFront custom error responses:

```text
403 -> /index.html -> 200
404 -> /index.html -> 200
```

## 4. WAF

Create Web ACL:

```text
Name: eatease-prod-web-acl
Scope: CloudFront
```

Add:

```text
AWS Managed Core rule set
Known bad inputs
SQLi rule set
Rate-based rule, e.g. 1000 requests per 5 minutes per IP
```

Attach it to CloudFront.

## 5. Frontend environment

Create:

```text
Source Code/EatEaseRestaurant_System/client/.env.production
```

Use:

```text
VITE_API_URL=https://<api-domain-or-alb-dns>
VITE_SERVER_URL=https://<api-domain-or-alb-dns>
VITE_CHAT_API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat
VITE_CHAT_API_KEY=<api-gateway-api-key>
VITE_GOOGLE_CLIENT_ID=<optional>
VITE_FACEBOOK_APP_ID=<optional>
```

For local development, omit `VITE_CHAT_API_URL` and the frontend will call backend `/api/chat/message`. For W5 production evidence, set `VITE_CHAT_API_URL` so chatbot traffic goes through API Gateway -> Lambda.

## 6. Build and upload

```bash
cd "Source Code/EatEaseRestaurant_System/client"
npm install
npm run build
aws s3 sync dist s3://eatease-prod-frontend-<account-id>-ap-southeast-1 --delete
```

Invalidate CloudFront:

```bash
aws cloudfront create-invalidation \
  --distribution-id <distribution-id> \
  --paths "/*"
```

## 7. Backend CORS

In ECS backend env:

```text
FRONTEND_URL=https://<cloudfront-domain-or-app-domain>
CLIENT_URL=https://<cloudfront-domain-or-app-domain>
ALLOWED_ORIGINS=https://<cloudfront-domain-or-app-domain>
```

Do not use `*` when cookies/credentials are used.

## 8. Evidence

Capture:

```text
S3 Block Public Access enabled
Bucket policy allows only CloudFront OAC
CloudFront distribution deployed
WAF attached
Frontend loads through CloudFront
Frontend calls backend successfully
Frontend AI chat calls API Gateway successfully
S3 bucket remains private with OAC only
```
