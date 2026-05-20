# 07. W5 EFS, Multi-VPC, Backup and Restore

This file covers W5 storage and restore evidence.

## 1. Data VPC

Create second VPC:

```text
Name: eatease-prod-data-vpc
CIDR: 10.1.0.0/16
```

Create private EFS subnets:

```text
eatease-prod-data-private-a: 10.1.11.0/24 in ap-southeast-1a
eatease-prod-data-private-b: 10.1.12.0/24 in ap-southeast-1b
```

## 2. VPC peering

Create:

```text
Name: eatease-prod-app-to-data-peering
Requester: eatease-prod-app-vpc
Accepter: eatease-prod-data-vpc
```

Routes:

```text
App private app route table:
  10.1.0.0/16 -> peering connection

Data VPC private route table:
  10.0.0.0/16 -> peering connection
```

Enable VPC Flow Logs on both VPCs:

```text
/aws/vpc/eatease-prod-app-flowlogs
/aws/vpc/eatease-prod-data-flowlogs
```

## 3. EFS

Create:

```text
Name: eatease-prod-shared-efs
VPC: eatease-prod-data-vpc
Mount targets:
  data-private-a
  data-private-b
Encryption: Enabled
```

EFS SG:

```text
Inbound NFS 2049 from eatease-prod-api-sg
```

## 4. ECS mount

In ECS task definition:

```text
Volume name: eatease-shared
EFS file system: eatease-prod-shared-efs
Container mount path: /mnt/eatease-shared
Read only: false
```

Validate from ECS exec or one-off task:

```bash
echo "w5-efs-test" > /mnt/eatease-shared/w5-test.txt
cat /mnt/eatease-shared/w5-test.txt
```

## 5. AWS Backup

Create backup vault:

```text
Name: eatease-prod-backup-vault
```

Backup plan:

```text
Schedule: daily
Retention: 7 days minimum
Resources: RDS, EFS
```

## 6. RDS restore test

Create recovery point or manual snapshot.

Restore to:

```text
eatease-prod-mysql-restore-test
```

Run SQL against restored DB:

```sql
SELECT COUNT(*) FROM products;
SELECT id, name, price FROM products LIMIT 5;
```

Do not only show "Restore job completed". Show real restored data.

## 7. EFS restore test

Restore EFS recovery point to test filesystem/location.

Validate:

```bash
cat /mnt/restored/w5-test.txt
```

## 8. Evidence

Capture:

```text
Two VPCs with non-overlapping CIDR
VPC peering active
Routes both ways
Flow Logs query
EFS mount targets
ECS mount write/read
AWS Backup plan
RDS restore job completed
SQL query from restored DB
EFS restored file content
```
