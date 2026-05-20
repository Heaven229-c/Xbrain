# 04. Backend Deployment: ECR, ECS Fargate, ALB

Do this after RDS is available and `npm run rds:check` has created tables.

## 1. Dockerfile

Create `server/Dockerfile` if missing:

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

Create `server/.dockerignore`:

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

## 5. Create ECS cluster

```text
ECS -> Clusters -> Create cluster
Name: eatease-prod-cluster
Infrastructure: AWS Fargate
```

## 6. Create task definition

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

Environment:

```text
DB_DRIVER=rds
RDS_HOST=<rds-endpoint>
RDS_DB_NAME=eatease_prod
RDS_USERNAME=eatease_app
```

Secrets:

```text
RDS_PASSWORD
SECRET_KEY_ACCESS_TOKEN
SECRET_KEY_REFRESH_TOKEN
```

Do not add:

```text
MONGODB_URL
```

## 7. Create ALB target group

```text
EC2 -> Target Groups -> Create target group
Target type: IP
Name: eatease-prod-api-tg
Protocol: HTTP
Port: 8080
VPC: eatease-prod-app-vpc
Health check path: /
Success codes: 200
```

## 8. Create ALB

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

## 9. Create ECS service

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

## 10. Private subnet outbound, production choice

ECS private tasks need to pull ECR image, read Secrets Manager, write CloudWatch logs, and sometimes call external APIs.

Production default for AWS service traffic:

```text
Use VPC endpoints from 04-vpc-endpoints-private-access.md
```

Use NAT Gateway only when the backend must call public third-party APIs:

```text
Stripe
Google/Facebook OAuth
Cloudinary
External email API/SMTP
External Gemini API
```

If NAT Gateway is used, create it in a public subnet and route only private app subnet outbound traffic through it. Keep RDS private data subnets without internet route.

## 11. Evidence

Capture:

```text
ECR image pushed
ECS task in private app subnet
Public IP disabled
ALB target healthy
CloudWatch log: server started
GET ALB DNS / returns JSON
Task env DB_DRIVER=rds
No MONGODB_URL
```
