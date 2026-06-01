# 06. Backend Deployment: ECR, ECS Fargate, ALB

Phase: 6.

Do this after:

```text
RDS exists
SSM parameters exist
VPC endpoints exist or NAT Gateway is intentionally configured
```

`npm run rds:check` is phase 4. If you have bastion/VPN/SSM access to RDS, run it before this phase. If not, create ECS first, then run `rds:check` as an ECS one-off task using this task definition.

## 1. Dockerfile

`server/Dockerfile` is already present in the repo. Verify it matches:

```dockerfile
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
EXPOSE 8080

CMD ["npm", "start"]
```

`server/.dockerignore` is also present. Verify it includes:

```text
node_modules
npm-debug.log
.env
.git
coverage
```

## 2. Create ECR repository

AWS Console:

```text
ECR -> Repositories -> Create repository
```

Use:

```text
Name: eatease-prod-api
Image scan on push: Enabled
```

## 3. Build and push

```bash
cd "Source Code/EatEaseRestaurant_System/server"

aws ecr get-login-password --region ap-southeast-1 \
  | docker login --username AWS --password-stdin <account-id>.dkr.ecr.ap-southeast-1.amazonaws.com

docker build -t eatease-prod-api:latest .
docker tag eatease-prod-api:latest <account-id>.dkr.ecr.ap-southeast-1.amazonaws.com/eatease-prod-api:latest
docker push <account-id>.dkr.ecr.ap-southeast-1.amazonaws.com/eatease-prod-api:latest
```

## 4. Create CloudWatch log group

```text
CloudWatch -> Log groups -> Create
Name: /ecs/eatease-prod-api
Retention: 14 days for workshop, 30-90 days production
```

## 5. Create ECS IAM roles

Create or confirm:

```text
eatease-prod-ecs-execution-role
eatease-prod-ecs-task-role
```

Execution role needs:

```text
ECR pull permissions
CloudWatch Logs write permissions
ssm:GetParameter
ssm:GetParameters
kms:Decrypt
```

Scope SSM access to:

```text
arn:aws:ssm:ap-southeast-1:<account-id>:parameter/eatease/prod/*
```

If using customer managed KMS for SecureString, scope `kms:Decrypt` to that key.

Task role is for application runtime permissions. Keep it minimal. Do not put broad admin permissions on it.

## 6. Create ECS cluster

```text
ECS -> Clusters -> Create cluster
Name: eatease-prod-cluster
Infrastructure: AWS Fargate
```

## 7. Create task definition

```text
Name: eatease-prod-api-task
Launch type: Fargate
CPU: 0.5 vCPU for workshop
Memory: 1 GB for workshop
Task execution role: eatease-prod-ecs-execution-role
Task role: eatease-prod-ecs-task-role
```

Container:

```text
Name: api
Image: <account-id>.dkr.ecr.ap-southeast-1.amazonaws.com/eatease-prod-api:latest
Container port: 8080
Log group: /ecs/eatease-prod-api
```

Plain environment variables:

```text
NODE_ENV=production
PORT=8080
DB_DRIVER=rds
RDS_SSL=true
RDS_SQL_LOGGING=false
FRONTEND_URL=https://<frontend-domain>
CLIENT_URL=https://<frontend-domain>
ALLOWED_ORIGINS=https://<frontend-domain>
```

SSM Parameter Store values injected into container:

```text
RDS_HOST -> /eatease/prod/rds/host
RDS_PORT -> /eatease/prod/rds/port
RDS_DB_NAME -> /eatease/prod/rds/db-name
RDS_USERNAME -> /eatease/prod/rds/username
RDS_PASSWORD -> /eatease/prod/rds/password
SECRET_KEY_ACCESS_TOKEN -> /eatease/prod/jwt/access
SECRET_KEY_REFRESH_TOKEN -> /eatease/prod/jwt/refresh
```

Do not add:

```text
MONGODB_URL
```

AWS Console note:

```text
In ECS task definition, use the Secrets section for SSM SecureString/String parameters.
Even non-sensitive values like RDS_HOST can be injected from SSM to keep environment consistent.
```

## 8. Create ALB target group

```text
EC2 -> Target Groups -> Create target group
Target type: IP
Name: eatease-prod-api-tg
Protocol: HTTP
Port: 8080
VPC: eatease-prod-app-vpc
Health check path: /health
Success codes: 200
```

The backend also keeps `/` for a simple JSON smoke test.

## 9. Create ALB

```text
EC2 -> Load Balancers -> Create Application Load Balancer
Name: eatease-prod-alb
Scheme: Internet-facing
Subnets:
  eatease-prod-public-a
  eatease-prod-public-b
Security group:
  eatease-prod-alb-sg
Listener:
  HTTP 80 -> target group
```

For production, add HTTPS 443 with ACM certificate and redirect 80 -> 443.

Set ALB idle timeout to 300 seconds for Socket.IO:

```text
EC2 -> Load Balancers -> Attributes -> Idle timeout = 300
```

## 10. Create ECS service

```text
Cluster: eatease-prod-cluster
Service name: eatease-prod-api-svc
Launch type: Fargate
Task definition: eatease-prod-api-task
Desired tasks: 1 for workshop, 2 for production
```

Networking:

```text
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-api-sg
Public IP:
  Disabled
```

Load balancer:

```text
ALB: eatease-prod-alb
Target group: eatease-prod-api-tg
Container: api:8080
```

## 11. Optional: run rds:check as ECS one-off task

If schema was not created earlier, run a one-off ECS task using the same task definition command override:

```text
Command override:
npm run rds:check
```

Run it in:

```text
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-api-sg
Public IP:
  Disabled
```

Expected:

```text
RDS connection OK
Tables created
```

After it succeeds, deploy/start the normal ECS service.

## 12. Private subnet outbound, production choice

ECS private tasks need to pull ECR image, read SSM parameters, write CloudWatch logs, and sometimes call external APIs.

Production default for AWS service traffic:

```text
Use VPC endpoints from 05-vpc-endpoints-private-access.md
```

Use NAT Gateway only when the backend must call public third-party APIs:

```text
Stripe
Google/Facebook OAuth
Cloudinary
External email API/SMTP
External AI API outside AWS
```

If NAT Gateway is used, create it in a public subnet and route only private app subnet outbound traffic through AWS Network Firewall before NAT. Keep RDS private data subnets without internet route.

## 13. Evidence

Capture:

```text
ECR image pushed
ECS task in private app subnet
Public IP disabled
ALB target healthy
CloudWatch log: server started
GET ALB DNS / returns JSON
GET ALB DNS /health returns status=ok
Task env DB_DRIVER=rds
Task reads config from SSM Parameter Store
No MONGODB_URL
```
