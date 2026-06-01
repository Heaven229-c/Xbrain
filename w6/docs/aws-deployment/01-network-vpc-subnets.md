# 01. Network: VPC, 2 AZ, 6 Subnets

Phase: 1.

This is the first real AWS task. Create the full subnet layout now so RDS, ALB, and ECS fit later without rework.

Do not start RDS, VPC endpoints, ECS, or frontend deployment until the gate at the end of this file is complete.

## W5 multi-VPC note

This file creates only the **App VPC**. That is intentional.

Week 5 still requires multi-VPC evidence, but the second VPC is created later in:

```text
09-w5-efs-backup-restore.md
```

Reason:

```text
Phase 1 builds the main production network for ALB, ECS, and RDS.
Phase 9 adds the Data VPC, VPC peering, routes, Flow Logs, and connectivity tests for W5 MH1.
```

Do not claim W5 MH1 is complete after this file. MH1 is complete only when:

```text
App VPC exists
Data VPC exists
VPC peering is active
Routes exist both ways
VPC Flow Logs are enabled
Cross-VPC connectivity test succeeds
```

## 1. Target layout

```text
VPC: eatease-prod-app-vpc
CIDR: 10.0.0.0/16

AZ ap-southeast-1a:
  Public subnet A:       10.0.1.0/24
  Private app subnet A:  10.0.11.0/24
  Private data subnet A: 10.0.21.0/24

AZ ap-southeast-1b:
  Public subnet B:       10.0.2.0/24
  Private app subnet B:  10.0.12.0/24
  Private data subnet B: 10.0.22.0/24
```

Roles:

| Subnet | Purpose |
|---|---|
| Public A/B | ALB, NAT Gateway if needed |
| Private app A/B | ECS/backend |
| Private data A/B | RDS |

## 2. Create VPC

AWS Console:

```text
VPC -> Your VPCs -> Create VPC
```

Use:

```text
Resources to create: VPC only
Name tag: eatease-prod-app-vpc
IPv4 CIDR: 10.0.0.0/16
IPv6: No
Tenancy: Default
```

Evidence:

```text
VPC name and CIDR screenshot
```

## 3. Create Internet Gateway

AWS Console:

```text
VPC -> Internet gateways -> Create internet gateway
```

Use:

```text
Name: eatease-prod-igw
```

Then:

```text
Actions -> Attach to VPC -> eatease-prod-app-vpc
```

The IGW is only for public subnets. RDS will not use it.

## 4. Create subnets

AWS Console:

```text
VPC -> Subnets -> Create subnet
```

Select:

```text
VPC: eatease-prod-app-vpc
```

Create these:

| Name | AZ | CIDR |
|---|---|---|
| `eatease-prod-public-a` | `ap-southeast-1a` | `10.0.1.0/24` |
| `eatease-prod-public-b` | `ap-southeast-1b` | `10.0.2.0/24` |
| `eatease-prod-private-app-a` | `ap-southeast-1a` | `10.0.11.0/24` |
| `eatease-prod-private-app-b` | `ap-southeast-1b` | `10.0.12.0/24` |
| `eatease-prod-private-data-a` | `ap-southeast-1a` | `10.0.21.0/24` |
| `eatease-prod-private-data-b` | `ap-southeast-1b` | `10.0.22.0/24` |

Enable public IPv4 only for public subnets:

```text
Select public-a -> Actions -> Edit subnet settings -> Enable auto-assign public IPv4
Select public-b -> Actions -> Edit subnet settings -> Enable auto-assign public IPv4
```

Do not enable it for private app/data subnets.

## 5. Create route tables

Create:

```text
eatease-prod-public-rt
eatease-prod-private-app-rt
eatease-prod-private-data-rt
```

## 6. Public route table

Associate:

```text
eatease-prod-public-a
eatease-prod-public-b
```

Routes:

```text
10.0.0.0/16 -> local
0.0.0.0/0 -> eatease-prod-igw
```

## 7. Private app route table

Associate:

```text
eatease-prod-private-app-a
eatease-prod-private-app-b
```

Routes for now:

```text
10.0.0.0/16 -> local
```

Later, ECS private tasks need either:

```text
VPC endpoints: better production posture
NAT Gateway: easier, but costs more
```

## 8. Private data route table

Associate:

```text
eatease-prod-private-data-a
eatease-prod-private-data-b
```

Routes:

```text
10.0.0.0/16 -> local
```

Do not add:

```text
0.0.0.0/0 -> IGW
```

## 9. Security groups

Create `eatease-prod-alb-sg`:

```text
Inbound:
  HTTP 80 from 0.0.0.0/0
  HTTPS 443 from 0.0.0.0/0
```

Create `eatease-prod-api-sg`:

```text
Inbound:
  TCP 8080 from eatease-prod-alb-sg
```

Create `eatease-prod-rds-sg`:

```text
Inbound:
  MYSQL/Aurora TCP 3306 from eatease-prod-api-sg
```

Never allow:

```text
3306 from 0.0.0.0/0
```

## 9.1 NACL baseline for W5 MH2

If the team chooses the no-NAT Hardened SG + NACL path, add at least one explicit DENY rule and capture a negative test.

Recommended safe deny:

```text
Private app subnet NACL inbound:
  Rule 90 DENY TCP 22 from 0.0.0.0/0
  Rule 100 ALLOW required app traffic

Private data subnet NACL inbound:
  Rule 90 DENY TCP 22 from 0.0.0.0/0
  Rule 100 ALLOW MySQL 3306 only from private app CIDRs
```

Do not use NACL rules that block ephemeral return traffic for ALB/ECS/RDS health checks.

## 10. Evidence

Capture:

```text
VPC CIDR 10.0.0.0/16
6 subnets across 2 AZ
Public route table with IGW route
Private app route table without IGW route
Private data route table without IGW route
RDS SG inbound 3306 only from API SG
Explicit NACL DENY rule if using MH2 Path B
```
