# 04. VPC Endpoints for Production Private Access

Production goal:

```text
ECS backend runs in private app subnets
RDS runs in private data subnets
ECS has no public IP
AWS service traffic uses VPC endpoints
NAT Gateway is used only when external internet APIs are required
```

This is more production-grade than sending all private workload traffic through NAT.

## 1. Which endpoints are required?

Minimum endpoints for private ECS backend without NAT:

| Endpoint | Type | Why |
|---|---|---|
| `com.amazonaws.ap-southeast-1.s3` | Gateway | ECR image layers are stored in S3; app may also access S3 |
| `com.amazonaws.ap-southeast-1.ecr.api` | Interface | ECS talks to ECR API |
| `com.amazonaws.ap-southeast-1.ecr.dkr` | Interface | Docker pulls image from ECR |
| `com.amazonaws.ap-southeast-1.logs` | Interface | ECS sends logs to CloudWatch Logs |
| `com.amazonaws.ap-southeast-1.secretsmanager` | Interface | ECS reads RDS/JWT secrets |
| `com.amazonaws.ap-southeast-1.kms` | Interface | Decrypt Secrets Manager/KMS-encrypted data |

Recommended for operations:

| Endpoint | Type | Why |
|---|---|---|
| `com.amazonaws.ap-southeast-1.ssm` | Interface | Systems Manager APIs |
| `com.amazonaws.ap-southeast-1.ssmmessages` | Interface | Session Manager / ECS Exec |
| `com.amazonaws.ap-southeast-1.ec2messages` | Interface | Session Manager message channel |
| `com.amazonaws.ap-southeast-1.monitoring` | Interface | CloudWatch metrics PutMetricData |

Optional:

| Endpoint | Type | Why |
|---|---|---|
| `com.amazonaws.ap-southeast-1.bedrock-runtime` | Interface | Private Bedrock runtime calls if supported in your region/account |
| `com.amazonaws.ap-southeast-1.sts` | Interface | Private STS calls if workloads assume roles |

## 2. When do you still need NAT Gateway?

Use NAT Gateway if the private backend must call public internet APIs:

```text
Stripe
Google OAuth/Facebook OAuth
Cloudinary
Email provider external SMTP/API
External Gemini API
Any non-AWS public API
```

Production decision:

```text
AWS service traffic -> VPC endpoints
External third-party API traffic -> NAT Gateway, or move that integration to a public/serverless component where appropriate
```

For W6 cost cap, NAT Gateway can become expensive. If you use NAT, tag it and include it in teardown.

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

Why: interface endpoints are ENIs in your subnets. ECS calls them over HTTPS 443.

## 4. Create S3 Gateway Endpoint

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
```

Route tables:

```text
Select eatease-prod-private-app-rt
```

Optional also select:

```text
eatease-prod-private-data-rt
```

Policy:

```text
Full access for workshop
Restrict to required buckets for production
```

Production bucket restriction example:

```json
{
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::eatease-prod-*",
        "arn:aws:s3:::eatease-prod-*/*"
      ]
    }
  ]
}
```

For ECR pull, AWS may need S3 access to AWS-owned ECR layer buckets. If image pulls fail with a restricted S3 endpoint policy, temporarily use full access or include the required AWS ECR S3 resources per AWS guidance.

Evidence:

```text
S3 Gateway endpoint attached to private app route table
Route table shows prefix list route for S3
```

## 5. Create ECR API interface endpoint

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
```

## 6. Create ECR DKR interface endpoint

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
```

## 8. Create Secrets Manager endpoint

Use:

```text
Name: eatease-prod-secretsmanager-endpoint
Service: com.amazonaws.ap-southeast-1.secretsmanager
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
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
```

## 10. Create SSM endpoints for ECS Exec / Session Manager

Create three interface endpoints:

```text
Name: eatease-prod-ssm-endpoint
Service: com.amazonaws.ap-southeast-1.ssm

Name: eatease-prod-ssmmessages-endpoint
Service: com.amazonaws.ap-southeast-1.ssmmessages

Name: eatease-prod-ec2messages-endpoint
Service: com.amazonaws.ap-southeast-1.ec2messages
```

For each:

```text
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
```

## 11. Create CloudWatch monitoring endpoint

If app or Lambda in VPC publishes custom metrics with `PutMetricData`, add:

```text
Name: eatease-prod-monitoring-endpoint
Service: com.amazonaws.ap-southeast-1.monitoring
Type: Interface
Private DNS: Enabled
```

## 12. Bedrock Runtime endpoint

Check availability first:

```text
VPC -> Endpoints -> Create endpoint -> Service search:
com.amazonaws.ap-southeast-1.bedrock-runtime
```

If available:

```text
Name: eatease-prod-bedrock-runtime-endpoint
Service: com.amazonaws.ap-southeast-1.bedrock-runtime
Type: Interface
VPC: eatease-prod-app-vpc
Subnets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Security group:
  eatease-prod-vpce-sg
Private DNS: Enabled
```

If not available:

```text
Document that Bedrock Runtime VPC endpoint is unavailable in the selected region/account.
Use public Bedrock regional endpoint from Lambda, or choose a supported region.
```

Note: If your Bedrock Lambda is not attached to a VPC, it does not use your VPC endpoints. That is acceptable for W5 unless your architecture specifically requires private Bedrock access.

## 13. Endpoint policy guidance

For workshop:

```text
Use full access endpoint policy first.
```

For production:

```text
Restrict S3 endpoint to required buckets.
Restrict Secrets Manager endpoint by IAM role and secret ARN.
Restrict ECR access by repository where practical.
```

Most access control should still be enforced by IAM roles. Endpoint policies are an additional boundary.

## 14. Validation

After endpoints are created, deploy or restart ECS service.

Check:

```text
ECS task can pull ECR image
ECS task can start without public IP
CloudWatch Logs receive backend logs
Backend can read Secrets Manager
Backend can connect RDS
```

If ECS image pull fails:

```text
Check ECR API endpoint
Check ECR DKR endpoint
Check S3 Gateway endpoint route table
Check endpoint SG inbound 443 from API SG
Check private DNS enabled
```

If logs do not appear:

```text
Check logs endpoint
Check ECS execution role permissions
Check endpoint SG
```

If secrets fail:

```text
Check secretsmanager endpoint
Check KMS endpoint
Check ECS execution role secretsmanager:GetSecretValue
Check secret ARN/JSON key
```

## 15. Evidence

Capture:

```text
S3 Gateway endpoint attached to private app route table
ECR API and ECR DKR endpoints
CloudWatch Logs endpoint
Secrets Manager endpoint
KMS endpoint
SSM endpoints if using ECS Exec
Endpoint SG inbound 443 from API SG
Private DNS enabled
ECS task in private subnet with public IP disabled
ECS task pulls image and writes logs successfully
```

## 16. Official references

- ECS interface VPC endpoints: https://docs.aws.amazon.com/AmazonECS/latest/developerguide/vpc-endpoints.html
- ECR interface VPC endpoints: https://docs.aws.amazon.com/AmazonECR/latest/userguide/vpc-endpoints.html
- S3 Gateway endpoints: https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
- CloudWatch Logs VPC endpoints: https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/cloudwatch-logs-and-interface-VPC.html
- Secrets Manager VPC endpoints: https://docs.aws.amazon.com/secretsmanager/latest/userguide/vpc-endpoint-overview.html
- Bedrock VPC endpoints: https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html
