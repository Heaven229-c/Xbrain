# 07. Frontend: S3 Private Bucket, CloudFront OAC, WAF

Phase: 7.

Goal: serve the frontend from a private S3 bucket through CloudFront and WAF.

Do this after:

```text
Phase 6 backend ALB is healthy
GET /health works through ALB
```

Important order note:

```text
Phase 7 first deploys the frontend with backend API URL.
Phase 8 creates API Gateway chatbot.
After Phase 8, rebuild frontend with VITE_CHAT_API_URL and upload again.
```

Do not block Phase 7 waiting for API Gateway. The chatbot URL is added after Phase 8.

## 1. Where to run commands

AWS Console:

```text
Create S3 bucket
Create CloudFront distribution
Attach WAF
Apply bucket policy
```

Shell commands for build/upload can run from:

```text
Local machine with Node.js, npm, AWS CLI, and source code
or the same temporary EC2 builder used in Phase 6
```

The build/upload machine does not need access to private RDS.

## 2. Create frontend bucket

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
Default encryption: SSE-S3
Object ownership: Bucket owner enforced
Static website hosting: OFF
```

Static website hosting stays OFF because CloudFront OAC reads the private bucket.

## 3. Create CloudFront distribution

AWS Console:

```text
CloudFront -> Create distribution
```

Use:

```text
Origin: S3 bucket
Origin access: Origin Access Control (OAC)
Viewer protocol policy: Redirect HTTP to HTTPS
Allowed methods: GET, HEAD, OPTIONS
Default root object: index.html
```

After distribution creation, CloudFront provides an S3 bucket policy. Apply it to the frontend bucket.

## 3.1 Add backend ALB origin to CloudFront

This avoids browser mixed-content errors. The frontend is served over HTTPS by CloudFront, so API calls should also go through HTTPS.

Preferred W5 path without a custom domain:

```text
Browser
  -> https://<cloudfront-domain>/api/*
  -> CloudFront ALB origin
  -> http://<alb-dns-name>/api/*
```

Add a second CloudFront origin:

```text
Origin domain: <alb-dns-name>
Protocol to origin: HTTP only for workshop, or HTTPS only if ALB has ACM
HTTP port: 80
HTTPS port: 443 if configured
```

Add cache behavior:

```text
Path pattern: /api/*
Origin: ALB origin
Allowed methods: GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE
Cache policy: CachingDisabled
Origin request: forward headers/cookies/query strings required by the app
Viewer protocol policy: Redirect HTTP to HTTPS
```

If Socket.IO is used, add another behavior:

```text
Path pattern: /socket.io/*
Origin: ALB origin
Allowed methods: GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE
Cache policy: CachingDisabled
Viewer protocol policy: Redirect HTTP to HTTPS
```

Alternative path:

```text
Use direct HTTPS ALB/custom API domain with ACM certificate.
```

Do not use `http://<alb-dns-name>` as the frontend API URL in final W5 evidence if the frontend is loaded over HTTPS.

## 4. SPA fallback

CloudFront custom error responses:

```text
403 -> /index.html -> 200
404 -> /index.html -> 200
```

This is required for React/Vite routes.

## 5. Attach WAF

Create Web ACL:

```text
Name: eatease-prod-web-acl
Scope: CloudFront
```

Add only these W5 baseline rules:

```text
AWS Managed Core rule set
Known bad inputs
SQLi rule set
Rate-based rule, e.g. 1000 requests per 5 minutes per IP
```

Attach the Web ACL to CloudFront.

## 6. Initial frontend environment

Create:

```text
Source Code/EatEaseRestaurant_System/client/.env.production
```

Initial Phase 7 values:

```env
VITE_API_URL=https://<cloudfront-domain>
VITE_SERVER_URL=https://<cloudfront-domain>
```

Do not set `VITE_CHAT_API_URL` yet unless Phase 8 API Gateway already exists.

If using direct HTTPS ALB/custom API domain instead of CloudFront ALB origin:

```env
VITE_API_URL=https://<api-domain>
VITE_SERVER_URL=https://<api-domain>
```

## 7. Build and upload

Run on local machine or EC2 builder:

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

## 8. Update backend CORS after CloudFront exists

After CloudFront has a domain, create a new ECS task definition revision in Phase 6 settings with:

```text
FRONTEND_URL=https://<cloudfront-domain>
CLIENT_URL=https://<cloudfront-domain>
ALLOWED_ORIGINS=https://<cloudfront-domain>
```

Then update ECS service to use the new task definition revision.

Do not use:

```text
ALLOWED_ORIGINS=*
```

## 9. Phase 8 rebuild for chatbot

After Phase 8 creates API Gateway, update `client/.env.production`:

```env
VITE_API_URL=https://<cloudfront-domain>
VITE_SERVER_URL=https://<cloudfront-domain>
VITE_CHAT_API_URL=https://<api-id>.execute-api.ap-southeast-1.amazonaws.com/prod/chat
VITE_CHAT_API_KEY=<api-gateway-api-key>
```

Then rebuild and upload again:

```bash
npm run build
aws s3 sync dist s3://eatease-prod-frontend-<account-id>-ap-southeast-1 --delete
aws cloudfront create-invalidation --distribution-id <distribution-id> --paths "/*"
```

## 10. Evidence

Capture:

```text
S3 Block Public Access enabled
Bucket policy allows only CloudFront OAC
CloudFront distribution deployed
CloudFront ALB origin for /api/*
SPA fallback configured
WAF attached
Frontend loads through CloudFront
Frontend calls backend successfully
Backend CORS uses CloudFront domain
S3 bucket remains private with OAC only
```

After Phase 8, also capture:

```text
Frontend AI chat calls API Gateway successfully
```
