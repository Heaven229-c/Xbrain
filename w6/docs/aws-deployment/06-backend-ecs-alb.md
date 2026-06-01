# 06. Backend Deployment: ECR, ECS Fargate, ALB

Phase: 6.

Goal: run the EatEase backend as a private ECS Fargate service behind a public ALB.

Do this after:

```text
Phase 2: RDS exists and is private
Phase 3: SSM parameters exist
Phase 4: npm run rds:check passed, or you will run it as ECS one-off task in this phase
Phase 5: required VPC endpoints exist
```

Current W5 backend path:

```text
User/browser -> ALB public subnets -> ECS private app subnets -> RDS private data subnets
```

Do not put ECS in public subnets. Do not enable public IP on ECS tasks.

## 1. Where to run commands

AWS Console steps:

```text
Create ECR repo
Create CloudWatch log group
Create IAM roles
Create ECS cluster/task/service
Create target group and ALB
```

Shell commands for Docker build/push can run from either:

```text
Option A - Local machine:
  Use this if local has repo source code, Docker, AWS CLI, and AWS credentials.

Option B - Temporary EC2 builder/bastion:
  Use this if local cannot run Docker or AWS CLI.
  The EC2 builder needs internet access to push to ECR.
  Restrict SSH to your IP only.
  Stop/delete it after build evidence is captured.
```

Do not run Docker build inside ECS. ECS only pulls the image after it is pushed to ECR.

## 2. Verify backend build files

Files already exist:

```text
Source Code/EatEaseRestaurant_System/server/Dockerfile
Source Code/EatEaseRestaurant_System/server/.dockerignore
```

Expected Dockerfile:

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

Expected `.dockerignore` includes:

```text
node_modules
npm-debug.log
.env
.git
coverage
```

Important: `.env` must not be copied into the image. ECS will inject production config from SSM and task environment variables.

## 3. Create ECR repository

AWS Console:

```text
ECR -> Repositories -> Create repository
```

Use:

```text
Name: eatease-prod-api
Image scan on push: Enabled
Encryption: AES-256 or KMS
```

Copy the repository URI:

```text
<account-id>.dkr.ecr.ap-southeast-1.amazonaws.com/eatease-prod-api
```

## 4. Build and push backend image

Run this on local machine or EC2 builder.

Linux/macOS/EC2 bash:

```bash
cd "Source Code/EatEaseRestaurant_System/server"

export AWS_REGION=ap-southeast-1
export AWS_ACCOUNT_ID=<account-id>
export IMAGE_TAG=w5-$(date +%Y%m%d-%H%M)
export ECR_REPO=$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/eatease-prod-api

aws ecr get-login-password --region $AWS_REGION \
  | docker login --username AWS --password-stdin $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com

docker build -t eatease-prod-api:$IMAGE_TAG .
docker tag eatease-prod-api:$IMAGE_TAG $ECR_REPO:$IMAGE_TAG
docker tag eatease-prod-api:$IMAGE_TAG $ECR_REPO:latest
docker push $ECR_REPO:$IMAGE_TAG
docker push $ECR_REPO:latest
```

For the ECS task definition, prefer the immutable tag:

```text
<account-id>.dkr.ecr.ap-southeast-1.amazonaws.com/eatease-prod-api:<IMAGE_TAG>
```

Use `latest` only for quick workshop testing.

## 5. Create CloudWatch log group

AWS Console:

```text
CloudWatch -> Log groups -> Create log group
```

Use:

```text
Name: /ecs/eatease-prod-api
Retention: 14 days for workshop
```

## 6. Create ECS IAM roles

Create or confirm these roles:

```text
eatease-prod-ecs-execution-role
eatease-prod-ecs-task-role
```

### Execution role

Trust policy:

```text
ecs-tasks.amazonaws.com
```

Attach AWS managed policy:

```text
AmazonECSTaskExecutionRolePolicy
```

Add inline policy for SSM and KMS:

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

For workshop with `alias/aws/ssm`, `kms:Decrypt` with `Resource: "*"` is acceptable. If using a customer managed KMS key, replace it with the key ARN.

### Task role

Keep the task role minimal for W5:

```text
No broad admin policy
No Bedrock permission
No Secrets Manager permission
```

The W5 chatbot Lambda calls Bedrock, not the ECS backend. Add runtime permissions to the task role only if the backend actually uses that AWS service.

## 7. Create target group

AWS Console:

```text
EC2 -> Target Groups -> Create target group
```

Use:

```text
Target type: IP
Name: eatease-prod-api-tg
Protocol: HTTP
Port: 8080
VPC: eatease-prod-app-vpc
Health check path: /health
Success codes: 200
```

Do not register targets manually. ECS service will register task IPs.

## 8. Create ALB

AWS Console:

```text
EC2 -> Load Balancers -> Create Application Load Balancer
```

Use:

```text
Name: eatease-prod-alb
Scheme: Internet-facing
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-public-a
  eatease-prod-public-b
Security group:
  eatease-prod-alb-sg
Listener:
  HTTP 80 -> eatease-prod-api-tg
```

For workshop W5, HTTP 80 on ALB is acceptable if frontend API traffic goes through CloudFront HTTPS with an ALB origin. If browsers call the ALB directly, add HTTPS 443 with ACM and redirect HTTP to HTTPS.

Set ALB idle timeout for Socket.IO:

```text
EC2 -> Load Balancers -> eatease-prod-alb -> Attributes
Idle timeout: 300 seconds
```

Security group check:

```text
eatease-prod-alb-sg:
  inbound 80 from 0.0.0.0/0
  inbound 443 from 0.0.0.0/0 if HTTPS is configured

eatease-prod-api-sg:
  inbound TCP 8080 from eatease-prod-alb-sg only
```

## 9. Create ECS cluster

AWS Console:

```text
ECS -> Clusters -> Create cluster
```

Use:

```text
Name: eatease-prod-cluster
Infrastructure: AWS Fargate
```

## 10. Create ECS task definition

AWS Console:

```text
ECS -> Task definitions -> Create new task definition
```

Use:

```text
Family: eatease-prod-api-task
Launch type: AWS Fargate
CPU: 0.5 vCPU for workshop
Memory: 1 GB for workshop
Task execution role: eatease-prod-ecs-execution-role
Task role: eatease-prod-ecs-task-role
Network mode: awsvpc
```

Container:

```text
Name: api
Image: <account-id>.dkr.ecr.ap-southeast-1.amazonaws.com/eatease-prod-api:<IMAGE_TAG>
Container port: 8080
Protocol: TCP
Log driver: awslogs
Log group: /ecs/eatease-prod-api
Stream prefix: api
```

Plain environment variables:

```text
NODE_ENV=production
PORT=8080
DB_DRIVER=rds
RDS_SSL=false
RDS_SQL_LOGGING=false
FRONTEND_URL=https://<cloudfront-domain-after-phase-7>
CLIENT_URL=https://<cloudfront-domain-after-phase-7>
ALLOWED_ORIGINS=https://<cloudfront-domain-after-phase-7>
```

If CloudFront is not created yet, use a temporary value for the first health check, then create a new task definition revision after Phase 7 with the real CloudFront domain.

Do not use:

```text
ALLOWED_ORIGINS=*
MONGODB_URL
DB_DRIVER=mongo
```

Secrets from SSM Parameter Store:

| Env var | SSM parameter |
|---|---|
| `RDS_HOST` | `/eatease/prod/rds/host` |
| `RDS_PORT` | `/eatease/prod/rds/port` |
| `RDS_DB_NAME` | `/eatease/prod/rds/db-name` |
| `RDS_USERNAME` | `/eatease/prod/rds/username` |
| `RDS_PASSWORD` | `/eatease/prod/rds/password` |
| `SECRET_KEY_ACCESS_TOKEN` | `/eatease/prod/jwt/access` |
| `SECRET_KEY_REFRESH_TOKEN` | `/eatease/prod/jwt/refresh` |

In the ECS console, put these in the container **Secrets** section, not the plain environment section.

## 11. Create ECS service

AWS Console:

```text
ECS -> Clusters -> eatease-prod-cluster -> Services -> Create
```

Use:

```text
Service name: eatease-prod-api-svc
Launch type: Fargate
Task definition: eatease-prod-api-task:<revision>
Desired tasks: 1 for workshop
```

Networking:

```text
VPC: eatease-prod-app-vpc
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
Load balancer: eatease-prod-alb
Target group: eatease-prod-api-tg
Container: api
Container port: 8080
```

## 12. Optional one-off `rds:check`

Skip this section if Phase 4 already passed.

If Phase 4 was not run earlier, run a one-off ECS task using the same task definition.

AWS Console:

```text
ECS -> Clusters -> eatease-prod-cluster -> Tasks -> Run new task
```

Use:

```text
Launch type: Fargate
Task definition: eatease-prod-api-task
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-api-sg
Public IP: Disabled
Container command override:
  npm run rds:check
```

Expected CloudWatch log:

```text
RDS connection OK
RDS schema verified/created without destructive changes
```

## 13. Validate backend

Wait for:

```text
ECS task status: RUNNING
Target group health: Healthy
```

From local machine or browser:

```bash
curl http://<alb-dns-name>/health
```

Expected:

```json
{"status":"ok"}
```

Also test root:

```bash
curl http://<alb-dns-name>/
```

If target is unhealthy:

```text
Check CloudWatch logs.
Check task stopped reason.
Check eatease-prod-api-sg allows 8080 from ALB SG.
Check RDS SG allows 3306 from API SG.
Check ECS execution role can read SSM parameters.
Check Phase 5 endpoints exist with Private DNS enabled.
```

## 14. Evidence

Capture:

```text
ECR image pushed with tag
CloudWatch log group /ecs/eatease-prod-api
ECS execution role SSM/KMS policy
Task definition uses DB_DRIVER=rds
Task definition has no MONGODB_URL
Task definition injects RDS/JWT values from SSM
ECS service in private app subnets
ECS public IP disabled
ALB target healthy
GET /health returns status=ok
CloudWatch log shows backend started
```
