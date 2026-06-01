# 09. W5 Multi-VPC, EFS, Backup, Restore

Phase: 9.

Muc tieu Week 5:

```text
MH1: Multi-VPC connectivity + VPC Flow Logs
MH3: Shared file storage layer + AWS Backup + restore test
```

Khuyen nghi production cho EatEase:

```text
EFS nam trong App VPC de ECS Fargate mount don gian va on dinh.
Data VPC dung cho VPC peering evidence / future data or ops tier.
```

Neu dat EFS o Data VPC va mount tu App VPC, AWS yeu cau xu ly mount target IP/DNS thu cong khi cross-VPC. Cach nay lam duoc nhung de sai trong workshop, nen chi dung khi team da test ky.

## 1. Create Data VPC for MH1

Create second VPC:

```text
Name: eatease-prod-data-vpc
CIDR: 10.1.0.0/16
```

Create private subnets:

```text
eatease-prod-data-private-a: 10.1.11.0/24 in ap-southeast-1a
eatease-prod-data-private-b: 10.1.12.0/24 in ap-southeast-1b
```

Optional but helpful for testing:

```text
Small private EC2 verifier in Data VPC
No public IP
Access via SSM Session Manager
```

## 2. VPC peering

Create:

```text
Name: eatease-prod-app-to-data-peering
Requester: eatease-prod-app-vpc
Accepter: eatease-prod-data-vpc
```

Enable DNS resolution on the peering connection if you need private DNS across VPCs:

```text
Peering connection -> Actions -> Edit DNS settings
Allow requester/accepter DNS resolution
```

Routes:

```text
App private app route table:
  10.1.0.0/16 -> peering connection

Data private route table:
  10.0.0.0/16 -> peering connection
```

Test:

```bash
curl http://<private-ip-or-health-endpoint>:8080/health
ping <private-ip>   # only if ICMP is allowed
```

Evidence:

```text
Peering active
Both route tables
Successful private connectivity test
```

## 3. Enable VPC Flow Logs

Enable on both VPCs:

```text
/aws/vpc/eatease-prod-app-flowlogs
/aws/vpc/eatease-prod-data-flowlogs
```

Destination:

```text
CloudWatch Logs
```

Sample Logs Insights query:

```sql
fields @timestamp, srcAddr, dstAddr, dstPort, action
| filter srcAddr like /^10\.0\./ or srcAddr like /^10\.1\./
| sort @timestamp desc
| limit 20
```

Evidence:

```text
Flow Logs enabled
Sample ACCEPT entries
Sample REJECT entries if available
```

## 4. Create EFS in App VPC

Create:

```text
Name: eatease-prod-shared-efs
VPC: eatease-prod-app-vpc
Mount targets:
  eatease-prod-private-app-a
  eatease-prod-private-app-b
Encryption: Enabled
Automatic backups: Enabled if option is available
```

EFS security group:

```text
Name: eatease-prod-efs-sg
Inbound:
  NFS TCP 2049 from eatease-prod-api-sg
Outbound:
  All traffic
```

Never allow:

```text
2049 from 0.0.0.0/0
```

## 5. Mount EFS to ECS task

In ECS task definition:

```text
Volume name: eatease-shared
EFS file system: eatease-prod-shared-efs
Transit encryption: ENABLED
Container mount path: /mnt/eatease-shared
Read only: false
```

Use a real application purpose:

```text
shared upload staging
shared generated reports
shared chatbot prompt/config snapshots
```

For W5 evidence, write/read:

```bash
echo "w5-efs-test $(date -Iseconds)" > /mnt/eatease-shared/w5-test.txt
cat /mnt/eatease-shared/w5-test.txt
```

This must run from ECS/private app subnet, not from a public standalone EC2.

## 6. AWS Backup vault and plan

Create backup vault:

```text
Name: eatease-prod-backup-vault
Encryption: KMS or AWS managed key
```

Create backup plan:

```text
Name: eatease-prod-w5-backup-plan
Schedule: daily
Retention: 7 days minimum
```

Resources must include at least three resource types:

```text
1. EFS: eatease-prod-shared-efs
2. RDS: eatease-prod-mysql
3. EBS: W2 application/bastion/test EBS volume
```

If the current deployment has no long-lived EC2, use the controlled W2/bastion EBS volume that you used for private validation. Tag it:

```text
Application=EatEase
Environment=prod
Backup=W5
```

Then select by tag in AWS Backup.

## 7. Mandatory restore test

Pick one recovery point and restore it. RDS restore is the clearest evidence.

Restore RDS to:

```text
eatease-prod-mysql-restore-test
```

Connect from a private path and verify:

```sql
USE eatease_prod;
SELECT COUNT(*) FROM products;
SELECT id, name, price FROM products LIMIT 5;
```

Evidence must show:

```text
Restore job status = COMPLETED
Restored RDS endpoint/name
SQL query output from restored database
Known data is readable
```

Optional stronger evidence:

```text
Restore EFS recovery point
Mount restored EFS to a private test task/instance
cat restored w5-test.txt
```

## 8. Cross-VPC EFS alternative

Only use this if you intentionally keep EFS in Data VPC.

Requirements:

```text
VPC peering or Transit Gateway
Routes both ways
NFS 2049 allowed from app-tier SG/CIDR
Use mount target IP in matching AZ or Route 53 private hosted zone
Document why EFS lives outside App VPC
```

AWS notes that EFS DNS names are not automatically resolved from another VPC; mount target IP or Route 53 private DNS is required.

## 9. Evidence checklist

Capture:

```text
Two VPCs with non-overlapping CIDR
VPC peering active
Routes both ways
Flow Logs enabled on both VPCs
Flow Logs sample
EFS encrypted and mounted in private app tier
EFS SG allows 2049 only from API/ECS SG
EFS write/read from ECS task
Backup vault
Backup plan schedule and retention
Backup resource selection includes EFS, RDS, EBS
Recovery point
Restore job completed
Readable restored data
Negative test: denied 2049/SSH/blocked NACL evidence
```

## Official reference

- EFS from another VPC: https://docs.aws.amazon.com/efs/latest/ug/mount-fs-different-vpc.html
