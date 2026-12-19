#!/usr/bin/env bash
set -euo pipefail

: "${AWS_REGION:=us-east-1}"
: "${ECR_REGISTRY:?Set ECR_REGISTRY (e.g. 123456789012.dkr.ecr.us-east-1.amazonaws.com)}"
: "${ECR_REPOSITORY:=taskmanager-backend}"
: "${ECS_CLUSTER:=taskmanager-cluster}"
: "${ECS_SERVICE:=taskmanager-backend-service}"
: "${IMAGE_TAG:=$(git rev-parse --short HEAD 2>/dev/null || echo latest)}"

IMAGE_URI="${ECR_REGISTRY}/${ECR_REPOSITORY}:${IMAGE_TAG}"

aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "$ECR_REGISTRY"

docker build -t "$IMAGE_URI" ./backend/task-manager-api
docker push "$IMAGE_URI"

aws ecs update-service \
  --region "$AWS_REGION" \
  --cluster "$ECS_CLUSTER" \
  --service "$ECS_SERVICE" \
  --force-new-deployment
