# 09. W5 Multi-VPC, EFS, Backup, Restore

Phase: 9.

Goal:

```text
MH1: Multi-VPC connectivity + VPC Flow Logs
MH3: Shared file storage layer + AWS Backup + restore test
```

Minimal W5 design:

```text
App VPC:
  ALB
  ECS
  RDS
  EFS

Data VPC:
  Temporary private verifier EC2 for peering test
  Its root EBS volume is also used as the W5 EBS backup resource
```

EFS stays in the App VPC. Do not put EFS in the Data VPC for this workshop path; cross-VPC EFS mount adds DNS/IP complexity that is not needed for W5.

## 1. Create Data VPC

AWS Console:

```text
VPC -> Your VPCs -> Create VPC
```

Use:

```text
Name: eatease-prod-data-vpc
CIDR: 10.1.0.0/16
```

Create private subnets:

```text
eatease-prod-data-private-a: 10.1.11.0/24 in ap-southeast-1a
eatease-prod-data-private-b: 10.1.12.0/24 in ap-southeast-1b
```

Create route table:

```text
Name: eatease-prod-data-private-rt
Associate:
  eatease-prod-data-private-a
  eatease-prod-data-private-b
```

No Internet Gateway and no NAT Gateway are required for the Data VPC verifier path.

## 2. Create VPC peering

AWS Console:

```text
VPC -> Peering connections -> Create peering connection
```

Use:

```text
Name: eatease-prod-app-to-data-peering
Requester VPC: eatease-prod-app-vpc
Accepter VPC: eatease-prod-data-vpc
```

Accept the peering request.

Routes:

```text
App private app route table:
  10.1.0.0/16 -> peering connection

Data private route table:
  10.0.0.0/16 -> peering connection
```

For this W5 test, route only private app traffic to Data VPC. Do not add broad internet routes.

## 3. Create private verifier EC2 in Data VPC

Purpose:

```text
Provide a private HTTP target in Data VPC so ECS in App VPC can prove cross-VPC connectivity.
Provide an EBS volume for AWS Backup W5 evidence.
```

Create security group:

```text
Name: eatease-prod-data-verifier-sg
VPC: eatease-prod-data-vpc
Inbound:
  TCP 8080 from 10.0.0.0/16
Outbound:
  All traffic
```

Launch one small EC2:

```text
Name: eatease-prod-data-verifier
AMI: Amazon Linux 2023
Instance type: t3.micro or t4g.micro
Subnet: eatease-prod-data-private-a
Public IP: Disabled
Security group: eatease-prod-data-verifier-sg
Root EBS: gp3, default size is fine
```

User data:

```bash
#!/bin/bash
mkdir -p /opt/w5-verifier
echo "w5-data-vpc-ok $(date -Iseconds)" > /opt/w5-verifier/index.html
nohup python3 -m http.server 8080 --directory /opt/w5-verifier > /var/log/w5-verifier.log 2>&1 &
```

Tag the EC2 and its EBS volume:

```text
Application=EatEase
Environment=prod
Backup=W5
ManagedBy=manual-w5
```

## 4. Test cross-VPC connectivity

Run from an ECS one-off task in App VPC private app subnets.

Use the same backend task definition from Phase 6, with command override:

```bash
node -e "fetch('http://<data-verifier-private-ip>:8080').then(r=>r.text()).then(console.log).catch(e=>{console.error(e);process.exit(1)})"
```

Expected output in CloudWatch Logs:

```text
w5-data-vpc-ok <timestamp>
```

This proves:

```text
ECS private subnet in App VPC -> VPC peering -> private EC2 in Data VPC
```

Do not test this from your laptop; the W5 requirement is private cross-VPC traffic.

## 5. Enable VPC Flow Logs

Enable Flow Logs on both VPCs:

```text
eatease-prod-app-vpc
eatease-prod-data-vpc
```

Destination:

```text
CloudWatch Logs
```

Log groups:

```text
/aws/vpc/eatease-prod-app-flowlogs
/aws/vpc/eatease-prod-data-flowlogs
```

Sample Logs Insights query:

```sql
fields @timestamp, srcAddr, dstAddr, dstPort, action
| filter (srcAddr like /^10\.0\./ and dstAddr like /^10\.1\./)
    or (srcAddr like /^10\.1\./ and dstAddr like /^10\.0\./)
| sort @timestamp desc
| limit 20
```

Evidence:

```text
Flow Logs enabled on both VPCs
Sample ACCEPT entry for App VPC <-> Data VPC traffic
Sample REJECT entry if available from NACL/negative test
```

## 6. Create EFS in App VPC

AWS Console:

```text
EFS -> Create file system
```

Use:

```text
Name: eatease-prod-shared-efs
VPC: eatease-prod-app-vpc
Mount targets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Encryption: Enabled
```

Create EFS security group:

```text
Name: eatease-prod-efs-sg
VPC: eatease-prod-app-vpc
Inbound:
  NFS TCP 2049 from eatease-prod-api-sg
Outbound:
  All traffic
```

Never allow:

```text
2049 from 0.0.0.0/0
```

## 7. Mount EFS to ECS task

Create a new revision of the ECS task definition from Phase 6.

Add volume:

```text
Volume name: eatease-shared
Volume type: EFS
EFS file system: eatease-prod-shared-efs
Transit encryption: ENABLED
```

Container mount point:

```text
Container: api
Source volume: eatease-shared
Container path: /mnt/eatease-shared
Read only: false
```

Update ECS service to the new task definition revision.

For W5 evidence, run ECS one-off task with command override:

```bash
sh -c 'echo "w5-efs-test $(date -Iseconds)" > /mnt/eatease-shared/w5-test.txt && cat /mnt/eatease-shared/w5-test.txt'
```

Expected CloudWatch log:

```text
w5-efs-test <timestamp>
```

This must run from ECS/private app subnet, not from a public standalone EC2.

## 8. Create AWS Backup vault and plan

Create backup vault:

```text
Name: eatease-prod-backup-vault
Encryption: AWS managed key for workshop
```

Create backup plan:

```text
Name: eatease-prod-w5-backup-plan
Schedule: daily
Retention: 7 days minimum
```

Resource selection must include exactly these W5 resource types:

```text
1. EFS: eatease-prod-shared-efs
2. RDS: eatease-prod-mysql
3. EBS: root volume of eatease-prod-data-verifier
```

Select resources directly or by tag:

```text
Application=EatEase
Environment=prod
Backup=W5
```

## 9. Mandatory restore test

Use RDS restore as the primary restore evidence.

Before the backup, make sure RDS has at least one known readable row from the app or SQL. Example evidence query after restore:

```sql
USE eatease_prod;
SHOW TABLES;
SELECT COUNT(*) FROM products;
SELECT id, name, price FROM products LIMIT 5;
```

Restore RDS to:

```text
eatease-prod-mysql-restore-test
```

Connect from a private path and verify readable data.

Evidence must show:

```text
Restore job status = COMPLETED
Restored RDS endpoint/name
SQL query output from restored database
Known data is readable
```

Do not rely only on the "restore completed" screen. W5 requires readable restored data.

## 10. Negative security test

Use one simple negative test for MH2/MH3 evidence:

```text
Try TCP 2049 to EFS from a source that is not eatease-prod-api-sg
or try TCP 22 blocked by the private subnet NACL rule
```

Expected:

```text
timeout / denied / REJECT log
```

Capture:

```text
Security group or NACL rule
Failed connection output
Flow Logs REJECT entry if available
```

## 11. Evidence checklist

Capture:

```text
App VPC CIDR 10.0.0.0/16
Data VPC CIDR 10.1.0.0/16
VPC peering active
Routes both ways
Data verifier EC2 private IP
ECS one-off task output showing w5-data-vpc-ok
Flow Logs enabled on both VPCs
Flow Logs sample for 10.0.x.x <-> 10.1.x.x
EFS encrypted
EFS mount targets in private app subnets
EFS SG allows 2049 only from API/ECS SG
EFS mounted by ECS task
EFS write/read output from ECS
Backup vault
Backup plan schedule and retention
Backup resource selection includes EFS, RDS, EBS
Recovery point
Restore job completed
Readable restored RDS data
Negative security test
```

## 12. Teardown note

After evidence is saved, the temporary Data VPC verifier EC2 can be stopped or deleted. Keep its EBS/backup evidence until the presentation is complete.
