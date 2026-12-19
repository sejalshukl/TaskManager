# Phase 6 — AWS Deployment & CI/CD Guide

## 1. Target AWS Architecture

```
Users ──▶ CloudFront (HTTPS)
            ├── /*      ──▶ S3 Private Bucket (React SPA static build)
            └── /api/*  ──▶ Application Load Balancer ──▶ ECS Fargate (Laravel PHP 8.3 API :8000)
                                                             ├── RDS MySQL 8.4 (Private Subnets)
                                                             └── SSM Parameter Store (Secrets)
```

Using CloudFront path routing (`/api/* -> ALB`) serves both the SPA and API from the same HTTPS origin (`VITE_API_BASE_URL=/api`), avoiding browser CORS preflight overhead.

## 2. Provision Infrastructure (Terraform)

All Terraform templates live in [infra/aws/terraform](../infra/aws/terraform):

```bash
cd infra/aws/terraform
cp terraform.tfvars.example terraform.tfvars   # Fill strong secrets
terraform init
terraform plan
terraform apply
```

This creates the VPC, subnets, security groups (`ALB -> ECS :8000 -> RDS :3306`), RDS MySQL 8.4 instance, ECR repository, ECS cluster, ALB + target group (`/api/health`), S3 bucket + CloudFront distribution, and SSM parameters.

## 3. Environment Variables & Secrets Management

Never commit production `.env` files. Store sensitive parameters in AWS SSM Parameter Store (`SecureString`) under `/taskmanager/prod/*` (and reference them in [task-definition.json](../infra/aws/ecs/task-definition.json)):

| Parameter | Storage Type | Used By |
| --- | --- | --- |
| `/taskmanager/prod/APP_KEY` | SSM `SecureString` | Laravel encryption & cookies |
| `/taskmanager/prod/JWT_SECRET` | SSM `SecureString` | HS256 JWT signing/verification |
| `/taskmanager/prod/DB_HOST` | SSM `String` | RDS MySQL endpoint |
| `/taskmanager/prod/DB_PASSWORD` | SSM `SecureString` | RDS MySQL password |
| `/taskmanager/prod/GEMINI_API_KEY` | SSM `SecureString` | Phase 7 Gemini priority API |

See [infra/aws/env/.env.production.example](../infra/aws/env/.env.production.example) for the complete runtime variable list.

## 4. Manual Deployment Scripts

- **Backend (ECR + ECS Fargate)**: [infra/aws/scripts/deploy-backend.sh](../infra/aws/scripts/deploy-backend.sh)
- **Database Migrations (One-off ECS Task)**:
  ```bash
  aws ecs run-task \
    --cluster taskmanager-cluster \
    --launch-type FARGATE \
    --task-definition taskmanager-backend \
    --network-configuration "awsvpcConfiguration={subnets=[subnet-xxx],securityGroups=[sg-xxx],assignPublicIp=ENABLED}" \
    --overrides '{"containerOverrides":[{"name":"laravel-api","command":["php","artisan","migrate","--force"]}]}'
  ```
- **Frontend (S3 + CloudFront)**: [infra/aws/scripts/deploy-frontend.sh](../infra/aws/scripts/deploy-frontend.sh)

## 5. GitHub Actions CI/CD

The workflow in [.github/workflows/ci-cd.yml](../.github/workflows/ci-cd.yml) runs on every push and pull request:
1. `backend-tests` runs `php artisan test` on PHP 8.3.
2. `frontend-checks` runs `npm run lint` (`oxlint`) and `npm run build`.
3. `express-service-tests` runs `npm test` on Node 22.
4. `deploy-aws` runs on merges to `main` (when `vars.AWS_DEPLOY_ENABLED == 'true'`), authenticates via GitHub OIDC (`secrets.AWS_DEPLOY_ROLE_ARN`), pushes the backend image to ECR, triggers an ECS rolling deploy, and syncs the React build to S3 + invalidates CloudFront.

> **Environment Note**: `aws`, `terraform`, and `docker` CLIs are not installed on this local workstation and no AWS account credentials were provided, so live AWS provisioning/deployment must be executed from a configured AWS CLI or GitHub Actions runner.
