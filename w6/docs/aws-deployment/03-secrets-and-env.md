# 03. SSM Parameter Store and Local Environment

Phase: 3.

This step prepares configuration and secrets before ECS exists. Do not create or edit ECS task definition here. ECS mapping is done later in `06-backend-ecs-alb.md`.

Do this after RDS exists and you have the RDS endpoint, database name, app username, and app user password.

You are using **AWS Systems Manager Parameter Store** instead of Secrets Manager. That is acceptable for W5 if you use `SecureString` for sensitive values and restrict IAM access.

## 1. What belongs in SSM?

Use two parameter types:

```text
String       -> non-sensitive config
SecureString -> passwords, JWT secrets, API keys
```

Do not store secrets as plain `String`.

## 2. RDS-only parameters

Create these parameters:

| Env var | SSM parameter | Type |
|---|---|---|
| `RDS_HOST` | `/eatease/prod/rds/host` | `String` |
| `RDS_PORT` | `/eatease/prod/rds/port` | `String` |
| `RDS_DB_NAME` | `/eatease/prod/rds/db-name` | `String` |
| `RDS_USERNAME` | `/eatease/prod/rds/username` | `String` |
| `RDS_PASSWORD` | `/eatease/prod/rds/password` | `SecureString` |
| `SECRET_KEY_ACCESS_TOKEN` | `/eatease/prod/jwt/access` | `SecureString` |
| `SECRET_KEY_REFRESH_TOKEN` | `/eatease/prod/jwt/refresh` | `SecureString` |
| `ALLOWED_ORIGINS` | `/eatease/prod/app/allowed-origins` | `String` |

Do not create:

```text
/eatease/prod/mongodb/url
MONGODB_URL
```

## 3. Optional feature parameters

Only create these when the feature is actually used:

| Env var | SSM parameter | Type |
|---|---|---|
| `STRIPE_SECRET_KEY` | `/eatease/prod/stripe/secret-key` | `SecureString` |
| `STRIPE_WEBHOOK_SECRET` | `/eatease/prod/stripe/webhook-secret` | `SecureString` |
| `GEMINI_API_KEY` | `/eatease/prod/gemini/api-key` | `SecureString` |
| `EMAIL_USER` | `/eatease/prod/email/user` | `String` |
| `EMAIL_PASS` | `/eatease/prod/email/password` | `SecureString` |
| `CLOUDINARY_CLOUD_NAME` | `/eatease/prod/cloudinary/cloud-name` | `String` |
| `CLOUDINARY_API_KEY` | `/eatease/prod/cloudinary/api-key` | `SecureString` |
| `CLOUDINARY_API_SECRET` | `/eatease/prod/cloudinary/api-secret` | `SecureString` |

For W5 Bedrock chatbot, prefer Bedrock IAM permission instead of `GEMINI_API_KEY`.

## 4. Create parameters in AWS Console

AWS Console:

```text
Systems Manager -> Parameter Store -> Create parameter
```

Example for RDS password:

```text
Name: /eatease/prod/rds/password
Tier: Standard
Type: SecureString
KMS key source: My current account
KMS key: aws/ssm for workshop, customer managed KMS for stronger production evidence
Value: <generated-app-user-password>
```

Example for RDS host:

```text
Name: /eatease/prod/rds/host
Tier: Standard
Type: String
Value: <rds-endpoint>
```

Tags:

```text
Application=EatEase
Environment=prod
Owner=<teamlead-email>
CostCenter=G7
ManagedBy=manual-w5
```

## 5. Create parameters with AWS CLI, optional

```bash
aws ssm put-parameter \
  --name /eatease/prod/rds/host \
  --type String \
  --value "<rds-endpoint>" \
  --overwrite
```

```bash
aws ssm put-parameter \
  --name /eatease/prod/rds/password \
  --type SecureString \
  --value "<generated-app-user-password>" \
  --overwrite
```

Do not paste the CLI command with real secrets into reports.

## 6. Generate JWT secrets

Generate two different values:

```powershell
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Store them:

```text
/eatease/prod/jwt/access
/eatease/prod/jwt/refresh
```

Type:

```text
SecureString
```

## 7. Local `.env` for RDS-only development

This file is only for your local machine:

```text
Source Code/EatEaseRestaurant_System/server/.env
```

Minimum:

```env
NODE_ENV=development
PORT=8080
FRONTEND_URL=http://localhost:5173
CLIENT_URL=http://localhost:5173
ALLOWED_ORIGINS=http://localhost:5173

DB_DRIVER=rds
RDS_HOST=<rds-endpoint>
RDS_PORT=3306
RDS_DB_NAME=eatease_prod
RDS_USERNAME=eatease_app
RDS_PASSWORD=<generated-app-user-password>
RDS_SSL=true
RDS_SQL_LOGGING=false
RDS_POOL_MIN=0
RDS_POOL_MAX=10
RDS_POOL_ACQUIRE_MS=30000
RDS_POOL_IDLE_MS=10000

SECRET_KEY_ACCESS_TOKEN=<random-access-secret>
SECRET_KEY_REFRESH_TOKEN=<random-refresh-secret>
```

Do not set:

```env
DB_DRIVER=mongo
MONGODB_URL=...
```

## 8. IAM policy needed later by ECS

Do not attach this to ECS yet if the role does not exist. Keep it ready for file 05.

ECS execution role will need:

```text
ssm:GetParameters
ssm:GetParameter
kms:Decrypt
```

Scoped to:

```text
arn:aws:ssm:ap-southeast-1:<account-id>:parameter/eatease/prod/*
```

If using a customer managed KMS key for SecureString, scope `kms:Decrypt` to that key. If using `aws/ssm`, AWS-managed key permissions are handled differently, but the ECS execution role still needs access to read the parameters.

Example inline policy for later:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ssm:GetParameter",
        "ssm:GetParameters"
      ],
      "Resource": "arn:aws:ssm:ap-southeast-1:<account-id>:parameter/eatease/prod/*"
    },
    {
      "Effect": "Allow",
      "Action": "kms:Decrypt",
      "Resource": "*"
    }
  ]
}
```

For production, replace `kms:Decrypt Resource: "*"` with a customer managed KMS key ARN.

## 9. What happens in file 05?

In `06-backend-ecs-alb.md`, when creating ECS task definition:

```text
Plain env vars are typed directly:
  NODE_ENV
  PORT
  DB_DRIVER
  RDS_SSL
  RDS_SQL_LOGGING
  FRONTEND_URL
  CLIENT_URL
  ALLOWED_ORIGINS

Sensitive and environment-specific values come from SSM:
  RDS_HOST
  RDS_PORT
  RDS_DB_NAME
  RDS_USERNAME
  RDS_PASSWORD
  SECRET_KEY_ACCESS_TOKEN
  SECRET_KEY_REFRESH_TOKEN
```

## 10. Evidence

Capture:

```text
SSM parameter names under /eatease/prod/*
SecureString type for passwords/JWT
Values hidden
Tags on parameters
No MONGODB_URL parameter
Prepared IAM policy scope to /eatease/prod/*
```
