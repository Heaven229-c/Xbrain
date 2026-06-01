# 05. VPC Endpoints for Private ECS Access

Phase: 5.

This phase creates only the VPC endpoints required for the current W5 EatEase architecture. Do not create optional endpoints unless the app actually uses that service.

Current W5 placement:

```text
Inside App VPC:
  ECS backend in private app subnets
  RDS MySQL in private data subnets
  EFS later in private app subnets

Outside App VPC:
  API Gateway
  Lambda chatbot
  Amazon Bedrock
  SQS DLQ
```

Therefore, Phase 5 endpoints are for **ECS private tasks**, not for API Gateway, Lambda, or Bedrock.

## 1. Required endpoints for W5

Create exactly these endpoints for the W5 ECS backend path:

| Endpoint | Type | Required because |
|---|---|---|
| `com.amazonaws.ap-southeast-1.s3` | Gateway | ECR image layers are stored in S3 |
| `com.amazonaws.ap-southeast-1.ecr.api` | Interface | ECS talks to ECR API |
| `com.amazonaws.ap-southeast-1.ecr.dkr` | Interface | ECS pulls Docker images |
| `com.amazonaws.ap-southeast-1.logs` | Interface | ECS writes CloudWatch Logs |
| `com.amazonaws.ap-southeast-1.ssm` | Interface | ECS reads SSM Parameter Store |
| `com.amazonaws.ap-southeast-1.kms` | Interface | ECS decrypts SSM SecureString values |

Do not create these for the current W5 path:

| Endpoint | Create only if |
|---|---|
| `bedrock-runtime` | ECS or VPC-attached Lambda calls Bedrock privately |
| `secretsmanager` | You move secrets from SSM Parameter Store to Secrets Manager |
| `ssmmessages` | You use ECS Exec or Session Manager |
| `ec2messages` | You use Session Manager for EC2 |
| `monitoring` | A workload in the VPC calls `PutMetricData` |
| `sts` | A workload in the VPC calls STS/AssumeRole |

For this W5 runbook, the chatbot is:

```text
Frontend -> API Gateway -> Lambda outside App VPC -> Bedrock
```

So `bedrock-runtime` endpoint is not needed.

## 2. NAT and MH2 decision

Choose one path before creating ECS.

Recommended W5 demo path:

```text
No NAT Gateway
ECS uses VPC endpoints for AWS services
Stripe/OAuth/Cloudinary/email flows are not demoed from private ECS
MH2 = Hardened SG + NACL
```

If private ECS must call public internet APIs:

```text
NAT Gateway is required
AWS Network Firewall is required for W5 MH2
Private app route: 0.0.0.0/0 -> Network Firewall endpoint
Firewall route: 0.0.0.0/0 -> NAT Gateway
```

Do not claim the Hardened SG + NACL path if private ECS still has outbound internet through NAT.

## 3. Create endpoint security group

AWS Console:

```text
VPC -> Security groups -> Create security group
```

Use:

```text
Name: eatease-prod-vpce-sg
Description: Interface endpoint access from ECS backend
VPC: eatease-prod-app-vpc
```

Inbound:

```text
HTTPS TCP 443 from eatease-prod-api-sg
```

Outbound:

```text
All traffic
```

Why: interface endpoints are ENIs in your private app subnets. ECS calls them over HTTPS 443.

## 4. Create S3 Gateway endpoint

AWS Console:

```text
VPC -> Endpoints -> Create endpoint
```

Use:

```text
Name: eatease-prod-s3-gateway-endpoint
Service category: AWS services
Service: com.amazonaws.ap-southeast-1.s3
Type: Gateway
VPC: eatease-prod-app-vpc
Route table: eatease-prod-private-app-rt
Policy: Full access for workshop
```

Do not attach this to the public route table.

Evidence:

```text
S3 Gateway endpoint exists
Private app route table has S3 prefix-list route
```

## 5. Create ECR API endpoint

AWS Console:

```text
VPC -> Endpoints -> Create endpoint
```

Use:

```text
Name: eatease-prod-ecr-api-endpoint
Service: com.amazonaws.ap-southeast-1.ecr.api
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
Policy: Full access for workshop
```

## 6. Create ECR DKR endpoint

Use:

```text
Name: eatease-prod-ecr-dkr-endpoint
Service: com.amazonaws.ap-southeast-1.ecr.dkr
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
Policy: Full access for workshop
```

## 7. Create CloudWatch Logs endpoint

Use:

```text
Name: eatease-prod-logs-endpoint
Service: com.amazonaws.ap-southeast-1.logs
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
Policy: Full access for workshop
```

## 8. Create SSM endpoint

Use:

```text
Name: eatease-prod-ssm-endpoint
Service: com.amazonaws.ap-southeast-1.ssm
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
Policy: Full access for workshop
```

This endpoint is for Parameter Store values such as:

```text
/eatease/prod/rds/host
/eatease/prod/rds/password
/eatease/prod/jwt/access
/eatease/prod/jwt/refresh
```

## 9. Create KMS endpoint

Use:

```text
Name: eatease-prod-kms-endpoint
Service: com.amazonaws.ap-southeast-1.kms
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
Policy: Full access for workshop
```

This endpoint lets ECS decrypt `SecureString` values from SSM.

## 10. Endpoint policy guidance

For W5 workshop:

```text
Use full access endpoint policy first.
```

After the app is healthy, you can tighten policies:

```text
Restrict S3 endpoint to required buckets.
Restrict SSM access by IAM role and /eatease/prod/* path.
Restrict ECR access by repository where practical.
```

Do not over-optimize endpoint policies before ECS has successfully started. IAM role permissions remain the main access boundary.

## 11. Validation

After endpoints are created, Phase 6 ECS should be able to:

```text
Pull image from ECR
Read SSM parameters
Decrypt SecureString values through KMS
Write logs to CloudWatch Logs
Start with public IP disabled
Connect to RDS through private networking
```

If ECS image pull fails:

```text
Check ECR API endpoint
Check ECR DKR endpoint
Check S3 Gateway endpoint route table
Check endpoint SG inbound 443 from API SG
Check Private DNS is enabled
```

If logs do not appear:

```text
Check logs endpoint
Check ECS execution role permissions
Check endpoint SG
```

If SSM parameters fail:

```text
Check ssm endpoint
Check kms endpoint
Check ECS execution role has ssm:GetParameters
Check ECS execution role has kms:Decrypt
Check parameter names match exactly
```

## 12. Evidence

Capture:

```text
S3 Gateway endpoint attached to private app route table
ECR API endpoint
ECR DKR endpoint
CloudWatch Logs endpoint
SSM endpoint
KMS endpoint
Endpoint SG inbound 443 from API SG
Private DNS enabled on all interface endpoints
No NAT route if choosing Hardened SG + NACL
```

Do not include optional endpoints as W5 evidence unless they were actually required by your deployed architecture.

## 13. Gate before Phase 6

Before starting ECS deployment:

```text
[ ] eatease-prod-vpce-sg exists.
[ ] eatease-prod-vpce-sg allows 443 from eatease-prod-api-sg.
[ ] S3 Gateway endpoint is attached to eatease-prod-private-app-rt.
[ ] ECR API endpoint exists in private app subnets.
[ ] ECR DKR endpoint exists in private app subnets.
[ ] Logs endpoint exists in private app subnets.
[ ] SSM endpoint exists in private app subnets.
[ ] KMS endpoint exists in private app subnets.
[ ] Private DNS is enabled for every interface endpoint.
[ ] MH2 path is documented in W5_evidence.md.
```

## 14. Official references

- ECS interface VPC endpoints: https://docs.aws.amazon.com/AmazonECS/latest/developerguide/vpc-endpoints.html
- ECR interface VPC endpoints: https://docs.aws.amazon.com/AmazonECR/latest/userguide/vpc-endpoints.html
- S3 Gateway endpoints: https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
- CloudWatch Logs VPC endpoints: https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/cloudwatch-logs-and-interface-VPC.html
- Systems Manager VPC endpoints: https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-create-vpc.html
