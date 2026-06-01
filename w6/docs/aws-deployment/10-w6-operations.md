# 10. W6 Operations: Cost, Monitoring, Self-Healing

> Out of W5 scope. Do not include this file in the Week 5 deployment checklist unless a trainer explicitly asks for extra stretch work. The W5 path ends at `09-w5-efs-backup-restore.md` and `11-evidence-and-teardown.md`.

Phase: 10.

W6 is not just documentation. You must show live evidence.

Apply required tags as early as possible while creating resources, but collect W6 evidence after the core resources exist. Budgets, alarms, dashboards, and guard Lambda need real resources/logs/metrics to prove they work.

## 1. Cost visibility

Ensure every billable resource has:

```text
Application=EatEase
Environment=prod
Owner=<teamlead-email>
CostCenter=G7
ManagedBy=manual-w5-w6
```

Activate tags:

```text
Billing -> Cost allocation tags
```

Activate:

```text
Application
Environment
Owner
CostCenter
```

Create budget:

```text
Name: eatease-prod-w6-budget-150
Amount: 150 USD
Alerts: 50%, 80%, 100%
```

Evidence:

```text
Tags on resources
Cost allocation tags activated
Budget screen
Cost Explorer filtered by Application=EatEase
```

## 2. Cost guard

Create Lambda:

```text
eatease-prod-cost-guard
```

Behavior:

```text
Find EC2/RDS resources with Environment=dev or missing keep=true
Stop them
Log every action
```

Trigger:

```text
EventBridge daily schedule
Budget -> SNS -> same Lambda
```

Demo:

```text
Create small test EC2 with keep=false
Invoke Lambda
Show EC2 running -> stopped
Show CloudTrail StopInstances
```

## 3. Monitoring

Create dashboard:

```text
eatease-prod-dashboard
```

Widgets:

```text
ALB TargetResponseTime
ALB HTTPCode_Target_5XX_Count
ECS CPU/Memory
RDS CPUUtilization
RDS DatabaseConnections
Lambda Errors/Duration for chat handler
Custom metric: EatEase/Operations ApiHealthCheckLatencyMs
```

If app custom metric is not ready, create a small scheduled Lambda that calls:

```text
GET https://<api-domain>/
```

Then publishes latency with `PutMetricData`.

Create alarms:

```text
eatease-prod-api-5xx-alarm
  ALB 5XX > 5 in 5 minutes

eatease-prod-rds-connections-high
  DatabaseConnections > expected baseline

eatease-prod-chat-lambda-errors
  Lambda Errors >= 1
```

Make sure alarms are `OK` or `ALARM`, not `INSUFFICIENT_DATA`.

## 4. Logs Insights saved queries

API errors:

```sql
fields @timestamp, @message
| filter @message like /error|Error|ERROR|500/
| stats count(*) as errors by bin(5m)
| sort @timestamp desc
```

VPC rejected traffic:

```sql
filter action="REJECT"
| stats count(*) as rejects by srcAddr, dstAddr, dstPort
| sort rejects desc
| limit 20
```

CloudTrail AccessDenied:

```sql
filter errorCode="AccessDenied"
| stats count(*) as denied by userIdentity.arn, eventName
| sort denied desc
| limit 20
```

## 5. Self-healing security guard

Recommended guard:

```text
If any security group opens TCP 22 from 0.0.0.0/0, Lambda revokes it.
```

Lambda:

```text
eatease-prod-sg-guard
```

Trigger:

```text
EventBridge rule on CloudTrail AuthorizeSecurityGroupIngress
Fallback daily schedule
```

Demo:

```text
1. Add bad rule TCP 22 from 0.0.0.0/0 to test SG.
2. Lambda detects and revokes it.
3. Show bad rule before and fixed SG after.
4. Show CloudTrail RevokeSecurityGroupIngress.
```

Supporting preventive control:

```text
S3 account-level Block Public Access enabled
```

or:

```text
KMS customer managed key used by RDS/S3/EFS
```

## 6. Evidence

Capture:

```text
Cost allocation tags activated
Budget configured
Cost guard stopped test resource
Dashboard with custom metric
Alarm OK/ALARM
Saved Logs Insights query with results
Security guard before/after
CloudTrail remediation event
```
