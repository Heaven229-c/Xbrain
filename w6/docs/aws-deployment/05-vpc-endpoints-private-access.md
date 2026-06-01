# 05. VPC Endpoints for Production Private Access

Phase: 5.

Do this after SSM parameters are created and before creating the ECS service if your ECS tasks run privately without public IP. If you can already reach private RDS through bastion/VPN/SSM, `npm run rds:check` may happen before this. If not, create these endpoints before ECS and run `rds:check` as an ECS one-off task later.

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
| `com.amazonaws.ap-southeast-1.ssm` | Interface | ECS reads SSM Parameter Store values |
| `com.amazonaws.ap-southeast-1.kms` | Interface | Decrypt SSM SecureString/KMS-encrypted data |

Recommended for operations:

| Endpoint | Type | Why |
|---|---|---|
| `com.amazonaws.ap-southeast-1.ssmmessages` | Interface | Session Manager / ECS Exec |
| `com.amazonaws.ap-southeast-1.ec2messages` | Interface | Session Manager message channel |
| `com.amazonaws.ap-southeast-1.monitoring` | Interface | CloudWatch metrics PutMetricData |
| `com.amazonaws.ap-southeast-1.secretsmanager` | Interface | Only if you also use Secrets Manager |

Do not create the Secrets Manager endpoint for this runbook unless you intentionally move secrets from SSM Parameter Store to Secrets Manager.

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
External AI API outside AWS
Any non-AWS public API
```

Production decision:

```text
AWS service traffic -> VPC endpoints
External third-party API traffic -> NAT Gateway, or move that integration to a public/serverless component where appropriate
```

NAT Gateway can become expensive. If you use NAT, tag it and include it in teardown.

Week 5 MH2 rule:

```text
If any ECS task, EC2 instance, or Lambda reaches the internet through NAT Gateway,
use AWS Network Firewall path A and route private egress through firewall endpoints
before NAT.
```

Only use the Hardened SG + NACL path when the workload has no outbound internet path and all AWS service access goes through VPC endpoints.

## 2.1 MH2 decision for EatEase

Choose one and document it in `w6/docs/W5_evidence.md`:

```text
Locked-down W5 demo:
  No NAT Gateway
  Use Bedrock Lambda outside App VPC
  Do not demo Stripe/OAuth/Cloudinary/email flows from private ECS
  MH2 = Hardened SG + NACL

Full production feature set:
  NAT Gateway required for Stripe/OAuth/Cloudinary/email or external AI API outside AWS
  Deploy AWS Network Firewall in dedicated firewall subnets
  Private app route: 0.0.0.0/0 -> Network Firewall endpoint
  Firewall route: 0.0.0.0/0 -> NAT Gateway
  MH2 = AWS Network Firewall
```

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

## 8. Create SSM Parameter Store endpoint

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

## 10. Create SSM message endpoints for ECS Exec / Session Manager

You already created the main `ssm` endpoint in section 8. For ECS Exec or Session Manager, also create:

```text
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
Restrict SSM/KMS access by IAM role and parameter path.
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
Backend can read SSM parameters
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

If SSM parameters fail:

```text
Check ssm endpoint
Check KMS endpoint
Check ECS execution role ssm:GetParameters
Check parameter ARN/name
```

## 15. Evidence

Capture:

```text
S3 Gateway endpoint attached to private app route table
ECR API and ECR DKR endpoints
CloudWatch Logs endpoint
SSM Parameter Store endpoint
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
- Systems Manager VPC endpoints: https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-create-vpc.html
- Bedrock VPC endpoints: https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html
