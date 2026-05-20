# 03. Secrets Manager and Environment Variables

Production AWS should not use plaintext `.env` files for secrets. Use Secrets Manager for secret values and ECS task definition env vars for non-secret values.

## 1. Required RDS-only secrets

Create:

```text
/eatease/prod/rds/password
/eatease/prod/jwt/access
/eatease/prod/jwt/refresh
```

Do not create MongoDB secret for RDS-only:

```text
/eatease/prod/mongodb/url-temporary
```

## 2. Create RDS password secret

AWS Console:

```text
Secrets Manager -> Store a new secret
```

Use:

```text
Secret type: Other type of secret
Key/value:
  password = <generated-app-user-password>
Secret name: /eatease/prod/rds/password
```

## 3. Create JWT secrets

Generate:

```powershell
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Secrets:

```text
/eatease/prod/jwt/access
  key: value
  value: <access-secret>

/eatease/prod/jwt/refresh
  key: value
  value: <refresh-secret>
```

## 4. Optional feature secrets

Only create when the feature is used:

```text
/eatease/prod/stripe/secret-key
/eatease/prod/stripe/webhook-secret
/eatease/prod/gemini/api-key
/eatease/prod/email/password
/eatease/prod/cloudinary/api-secret
```

For W5 Bedrock chatbot, prefer Bedrock IAM permissions instead of Gemini API key.

## 5. Local `.env` for RDS-only

File:

```text
Source Code/EatEaseRestaurant_System/server/.env
```

Minimum:

```env
NODE_ENV=development
PORT=8080
FRONTEND_URL=http://localhost:5173
CLIENT_URL=http://localhost:5173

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

## 6. ECS task definition env

Plain environment variables:

```text
NODE_ENV=production
PORT=8080
DB_DRIVER=rds
RDS_HOST=<rds-endpoint>
RDS_PORT=3306
RDS_DB_NAME=eatease_prod
RDS_USERNAME=eatease_app
RDS_SSL=true
RDS_SQL_LOGGING=false
FRONTEND_URL=https://<frontend-domain>
CLIENT_URL=https://<frontend-domain>
```

Secrets:

```text
RDS_PASSWORD -> /eatease/prod/rds/password:password::
SECRET_KEY_ACCESS_TOKEN -> /eatease/prod/jwt/access:value::
SECRET_KEY_REFRESH_TOKEN -> /eatease/prod/jwt/refresh:value::
```

If using the AWS Console, choose the secret and JSON key in the UI.

## 7. IAM permission

`eatease-prod-ecs-execution-role` needs:

```text
secretsmanager:GetSecretValue
```

Scope it to:

```text
arn:aws:secretsmanager:ap-southeast-1:<account-id>:secret:/eatease/prod/*
```

## 8. Force deployment after secret changes

ECS injects secrets only when the task starts. After changing a secret:

```text
ECS -> Service -> Update service -> Force new deployment
```

## 9. Evidence

Capture:

```text
Secret names with values hidden
ECS task definition uses Secrets section
No plaintext RDS_PASSWORD in task definition
No MONGODB_URL in task definition
IAM role scoped to /eatease/prod/*
```
