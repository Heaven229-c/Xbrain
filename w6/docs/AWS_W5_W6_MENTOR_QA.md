# AWS W5/W6 Mentor Q&A

> For the current W5 delivery, use the W5 questions and the shared production/RDS answers only. The W6 sections are preparation for the next week, not part of the W5 deployment checklist.

Scope:

```text
W5: review enough to defend Bedrock/API Gateway/Lambda/DLQ, EFS, multi-VPC, backup/restore.
W6: main focus: cost control, monitoring, logs, alarms, self-healing security, evidence, operations.
Architecture assumption: RDS-only, ECS private subnets, SSM Parameter Store, VPC endpoints, CloudFront/S3 frontend.
```

How to answer mentor:

```text
1. State the design decision.
2. Explain why it is production-style.
3. Mention the tradeoff.
4. Show the evidence you captured.
```

## 1. Knowledge Checklist

### W5 knowledge you must know

```text
API Gateway -> Lambda -> Bedrock flow
Lambda sync vs async invocation and when DLQ works
SQS DLQ purpose and evidence
Bedrock is a regional managed service, not inside your VPC subnet
Lambda IAM least privilege for bedrock:InvokeModel and sqs:SendMessage
EFS mount targets, NFS 2049 security group, encryption
VPC peering requirements: non-overlapping CIDR, routes both ways, no transitive routing
AWS Backup vault, plan, recovery point, restore test
Restore evidence must show real restored data, not only "completed"
```

### W6 knowledge you must know

```text
Cost allocation tags and why they must be activated in Billing
AWS Budgets alerting vs automated cost guard remediation
Cost guard design with EventBridge, SNS, Lambda, IAM least privilege
Which resources are high-cost: NAT Gateway, RDS, ALB, ECS tasks, EFS, VPC endpoints, Bedrock usage
CloudWatch dashboard vs alarm vs Logs Insights query
Alarm state: OK, ALARM, INSUFFICIENT_DATA
Custom metrics and why they prove app-level health better than infra-only metrics
CloudTrail as audit source for security changes
EventBridge rule for detecting security group changes
Self-healing security guard: detect, revoke, log, prove
Preventive vs detective vs corrective controls
IAM least privilege for automation Lambda
Runbook/evidence discipline: what changed, who changed it, when, and how it was fixed
```

## 2. W5 Mentor Questions

### Q1. Bedrock nam o dau trong architecture?

Expected answer:

```text
Bedrock is a regional managed service outside my App VPC. It is not placed in a public/private subnet. In my design, API Gateway calls Lambda, and Lambda invokes Bedrock Runtime. If Lambda is not attached to the VPC, it reaches Bedrock through the AWS regional endpoint. If Lambda is attached to VPC and private access is required, I need a Bedrock Runtime VPC endpoint if the region/account supports it, or NAT Gateway.
```

### Q2. Tai sao dung API Gateway truoc Lambda chatbot?

Expected answer:

```text
API Gateway gives a managed HTTPS endpoint, route control, throttling, CORS, auth/API key option, access logs, and integration with Lambda. It separates public API exposure from the Lambda runtime.
```

### Q3. DLQ co bat loi cua API Gateway -> Lambda sync call khong?

Expected answer:

```text
Not automatically. API Gateway invokes Lambda synchronously, so failures normally return 4xx/5xx to the caller. Lambda DLQ is for async invocation failures, or I must explicitly send failed events to SQS in code. For W5 evidence, I should demo an async failure or explicit SQS failure path, not claim API Gateway sync errors automatically go to DLQ.
```

### Q4. Lambda chatbot can IAM permission gi?

Expected answer:

```text
CloudWatch Logs write permission, bedrock:InvokeModel for the selected model, and sqs:SendMessage to the specific DLQ if used. It should not have AdministratorAccess or broad account permissions.
```

### Q5. Neu Bedrock model access chua duoc approve thi lam sao?

Expected answer:

```text
Record model access status, request access or choose an enabled model/region. For evidence, show the access status honestly. Do not hardcode a fake successful Bedrock response and call it production evidence.
```

### Q6. Tai sao dung EFS trong W5?

Expected answer:

```text
EFS provides a shared POSIX file system that multiple compute tasks can mount. It is useful for shared files or evidence of networked storage. It is not a replacement for S3 object storage or RDS transactional data.
```

### Q7. EFS security can chung minh gi?

Expected answer:

```text
Encryption enabled, mount targets in private subnets, security group allows NFS 2049 only from the ECS/API security group, and access is validated by write/read test from ECS.
```

### Q8. VPC peering can dieu kien gi?

Expected answer:

```text
CIDR ranges cannot overlap, routes must be added on both VPC route tables, security groups/NACLs must allow traffic, and VPC peering is not transitive. If DNS is needed across peering, DNS resolution settings may also be required.
```

### Q9. Backup restore evidence nhu the nao moi dung?

Expected answer:

```text
I must show a restore job plus real data validation. For RDS, run SQL such as SELECT COUNT(*) and SELECT sample rows from the restored DB. For EFS, read a known restored file. "Restore job completed" alone is not enough.
```

## 3. W6 Mentor Questions: Cost Governance

### Q10. Cost allocation tag la gi va vi sao phai activate?

Expected answer:

```text
Cost allocation tags let AWS split cost by Application, Environment, Owner, CostCenter, etc. Tags on resources are not enough for billing reports; user-defined cost allocation tags must be activated in Billing before they appear in Cost Explorer and cost reports.
```

### Q11. Budget co tu dong tat resource khong?

Expected answer:

```text
Not by default. AWS Budgets mainly alerts. To automate action, I need Budget Actions where supported or Budget -> SNS -> Lambda cost guard. My cost guard can stop tagged test resources, but it must use narrow IAM and safe filters.
```

### Q12. Tai sao W6 can cost guard thay vi chi tao Budget?

Expected answer:

```text
Budget gives visibility and alerts, but cost guard proves operational automation. It can detect resources that violate policy, such as Environment=dev or keep=false, then stop them and log the action.
```

### Q13. Cost guard nen stop resource nao?

Expected answer:

```text
For demo, stop only safe test resources, such as EC2 with keep=false or Environment=dev. Be careful with RDS production data. For RDS, safer action is alert first, stop only explicitly tagged non-production DBs, or require manual approval.
```

### Q14. IAM policy cua cost guard nen thiet ke the nao?

Expected answer:

```text
Least privilege: describe resources, read tags, stop only allowed resource types, write logs, and maybe publish SNS. Avoid AdministratorAccess. If possible, restrict by tag condition such as Environment=dev or ManagedBy=manual-w5.
```

### Q15. High-cost AWS resources trong project nay la gi?

Expected answer:

```text
NAT Gateway hourly/data processing, RDS instance/storage/backup, ALB hourly/LCU, ECS running tasks, EFS storage/throughput, VPC interface endpoints hourly/data, CloudWatch logs/metrics, Bedrock token usage, and CloudFront traffic.
```

### Q16. VPC endpoints co luon re hon NAT Gateway khong?

Expected answer:

```text
No. VPC endpoints are production-style for private AWS service traffic, but interface endpoints also have hourly and data costs per AZ. NAT can be simpler for many external APIs. The correct answer is a tradeoff: use endpoints for AWS private traffic and NAT only for third-party egress when needed.
```

### Q17. Neu chi tao tag tren resource thi Cost Explorer co hien ngay khong?

Expected answer:

```text
Not immediately. Cost allocation tags must be activated, and billing data can take time to appear. Evidence can include activated tags screen and resources with tags, then Cost Explorer after data is available.
```

### Q18. Ban se teardown resource nao truoc de tranh mat tien?

Expected answer:

```text
Set ECS desired count to 0, delete ALB/target groups, delete NAT Gateway if created, snapshot then delete RDS if no longer needed, delete EFS after backup evidence, delete VPC endpoints, disable/delete CloudFront after distribution is disabled, then clean S3/logs/SSM/VPC.
```

## 4. W6 Mentor Questions: Monitoring and Observability

### Q19. Dashboard khac alarm nhu the nao?

Expected answer:

```text
Dashboard is for human visibility and trend review. Alarm is an automated threshold/state mechanism that can notify or trigger action. A dashboard without alarms is not enough for production operations.
```

### Q20. Logs Insights query khac metric nhu the nao?

Expected answer:

```text
Metrics are numeric time-series data for dashboards/alarms. Logs Insights queries analyze log events and help investigate root cause, such as error patterns, rejected VPC traffic, or AccessDenied events.
```

### Q21. Tai sao alarm INSUFFICIENT_DATA la evidence yeu?

Expected answer:

```text
INSUFFICIENT_DATA means CloudWatch does not have enough datapoints to evaluate. For evidence, I should force data or adjust period/threshold so the alarm reaches OK or ALARM.
```

### Q22. Metrics quan trong cho EatEase backend la gi?

Expected answer:

```text
ALB TargetResponseTime and Target 5XX, ECS CPU/Memory, RDS CPU and DatabaseConnections, Lambda Errors/Duration for chatbot, and a custom API health latency metric from a scheduled health check.
```

### Q23. Tai sao can custom metric ApiHealthCheckLatencyMs?

Expected answer:

```text
Infrastructure metrics can be green while the app endpoint is broken. A custom health check metric proves the user-facing API responds and gives latency from a real request path.
```

### Q24. Neu ALB target unhealthy, ban debug the nao?

Expected answer:

```text
Check target group health reason, ECS task logs, container port mapping 8080, security group ALB -> API SG, health check path /, app startup, RDS connection, and whether task has required SSM parameters.
```

### Q25. Neu ECS task khong pull duoc image trong private subnet?

Expected answer:

```text
Check ECR API endpoint, ECR DKR endpoint, S3 Gateway endpoint route table, endpoint security group 443 from API SG, private DNS enabled, ECS execution role ECR permissions, and no public IP requirement.
```

### Q26. Neu app khong doc duoc SSM parameter?

Expected answer:

```text
Check SSM endpoint, KMS endpoint for SecureString, ECS execution role ssm:GetParameter/GetParameters and kms:Decrypt, parameter path, and whether the value is mapped in the ECS task definition Secrets section.
```

### Q27. Logs nao can giu lam W6 evidence?

Expected answer:

```text
ECS application logs, Lambda cost guard logs, Lambda security guard logs, chatbot Lambda logs, CloudTrail events for remediation, VPC Flow Logs rejected traffic query, and CloudWatch alarm state screenshots.
```

## 5. W6 Mentor Questions: Security and Self-Healing

### Q28. Self-healing security guard la gi?

Expected answer:

```text
A corrective automation that detects risky configuration, remediates it, and logs evidence. In this project, if any security group opens SSH TCP 22 from 0.0.0.0/0, Lambda revokes the rule and logs the action.
```

### Q29. EventBridge bat security group change bang cach nao?

Expected answer:

```text
CloudTrail records AuthorizeSecurityGroupIngress. EventBridge rule matches that event and triggers the guard Lambda. A scheduled scan can be added as fallback in case an event is missed.
```

### Q30. Tai sao can fallback scheduled scan?

Expected answer:

```text
Event-driven detection is fast, but a periodic scan increases reliability and catches drift or missed events. Production controls often use both event-driven remediation and scheduled compliance checks.
```

### Q31. Neu guard Lambda xoa nham rule hop le thi sao?

Expected answer:

```text
Use allowlists, tags, dry-run mode for testing, strict rule conditions, and log every action. For production, alert first or require approval for sensitive resources. Demo should use a test security group.
```

### Q32. Preventive, detective, corrective controls trong project nay la gi?

Expected answer:

```text
Preventive: private RDS, least privilege IAM, S3 Block Public Access, security groups, WAF.
Detective: CloudWatch alarms, CloudTrail, VPC Flow Logs, Logs Insights.
Corrective: security guard Lambda revoking bad SG rules, cost guard stopping tagged test resources.
```

### Q33. CloudTrail dung de chung minh dieu gi?

Expected answer:

```text
CloudTrail proves who/what changed AWS resources and when. For W6, it proves the bad security group rule was created and then revoked by the guard Lambda.
```

### Q34. WAF co thay the IAM/security group khong?

Expected answer:

```text
No. WAF protects HTTP/S edge traffic, such as common web attacks and rate patterns. IAM controls AWS API permissions. Security groups control network traffic. They protect different layers.
```

### Q35. SSM Parameter Store security can luu y gi?

Expected answer:

```text
Use SecureString for secrets, restrict IAM to /eatease/prod/*, use KMS for encryption, avoid plaintext screenshots, and inject parameters into ECS task definition instead of hardcoding secrets in Docker images or code.
```

## 6. Advanced Practical Scenarios

### Q36. Mentor hoi: "Tai sao khong dat RDS public de test nhanh?"

Expected answer:

```text
Because the production design keeps RDS private in data subnets. For access, use ECS one-off task, bastion/SSM tunnel, or VPN. Public RDS increases attack surface and weakens W5 production evidence.
```

### Q37. Mentor hoi: "Neu private ECS can goi Stripe/Google/Cloudinary thi sao?"

Expected answer:

```text
AWS service traffic uses VPC endpoints. Third-party public APIs require NAT Gateway, or moving that integration to an approved public/serverless component. NAT should be tagged, monitored, and included in cost teardown.
```

### Q38. Mentor hoi: "CloudWatch alarm bao OK nhung user van loi, vi sao?"

Expected answer:

```text
The alarm may monitor infra only, not user flow. Add synthetic/API health checks, app-level error metrics, frontend/API logs, and alarms for 5XX/latency. OK does not mean every business workflow works.
```

### Q39. Mentor hoi: "Backup restore completed, tai sao van chua du?"

Expected answer:

```text
Restore completion only proves AWS created a restored resource. It does not prove data integrity or app usability. I must query restored RDS data and read restored EFS files.
```

### Q40. Mentor hoi: "Lam sao biet cost guard khong pha production?"

Expected answer:

```text
It acts only on explicit tags, such as keep=false or Environment=dev, has limited IAM, logs all actions, and is tested on a disposable resource. For production resources, use alert-only or manual approval.
```

### Q41. Mentor hoi: "Neu VPC Flow Logs co REJECT thi co nghia la loi khong?"

Expected answer:

```text
Not always. Some rejects are expected internet noise or denied scans. Investigate source, destination, port, and timing. A useful query groups rejects by srcAddr, dstAddr, dstPort to find real misconfiguration.
```

### Q42. Mentor hoi: "Lam sao thiet ke evidence de khong lo secrets?"

Expected answer:

```text
Show parameter names and types, not values. Redact tokens/passwords. Use screenshots of SecureString type, IAM scope, ECS mapping names, and logs without secret values.
```

### Q43. Mentor hoi: "Neu Lambda gan VPC thi vi sao goi Bedrock fail?"

Expected answer:

```text
Lambda in VPC loses default internet access. It needs NAT Gateway for public AWS endpoints, or a Bedrock Runtime VPC endpoint if supported. If Lambda stays outside VPC, it can call Bedrock regional endpoint directly.
```

### Q44. Mentor hoi: "Tai sao W6 khong chi la viet report?"

Expected answer:

```text
W6 requires live operational evidence: activated tags, budget, cost guard action, dashboard, alarm state, logs query result, security remediation before/after, and CloudTrail record.
```

### Q45. Mentor hoi: "Ban uu tien fix su co production theo thu tu nao?"

Expected answer:

```text
Confirm blast radius, check alarms/dashboard, inspect recent deployments and CloudTrail changes, read ECS/Lambda logs, verify RDS health/connections, rollback if needed, then write post-incident notes and preventive action.
```

## 7. Evidence Checklist For Mentor

W5 evidence:

```text
API Gateway POST /chat success
Bedrock model invocation log/result
DLQ evidence for async failure or explicit SQS failure path
Two VPCs with non-overlapping CIDR
VPC peering active and routes both ways
EFS mount write/read
AWS Backup plan and restore point
RDS restore with SQL query result
EFS restore with file read result
```

W6 evidence:

```text
Required tags on billable resources
Cost allocation tags activated
Budget configured with thresholds
Cost guard stopped only tagged test resource
CloudWatch dashboard with ALB/ECS/RDS/Lambda/custom metric
Alarms in OK or ALARM state, not only INSUFFICIENT_DATA
Logs Insights saved queries with visible results
Security guard removes bad TCP 22 0.0.0.0/0 rule
CloudTrail shows AuthorizeSecurityGroupIngress and RevokeSecurityGroupIngress
Teardown/cost control checklist
```

## 8. Red-Flag Answers To Avoid

```text
"Bedrock is inside my VPC subnet."
"API Gateway Lambda errors always go to DLQ."
"Budget automatically stops all expensive resources."
"Restore completed is enough proof."
"Dashboard alone means monitoring is done."
"I gave Lambda AdministratorAccess because it was easier."
"RDS is public temporarily and that is production."
"VPC endpoint is always cheaper than NAT."
"Tags are enough; I do not need to activate cost allocation tags."
"Alarm INSUFFICIENT_DATA is acceptable final evidence."
"I pasted secret values into screenshots."
```
