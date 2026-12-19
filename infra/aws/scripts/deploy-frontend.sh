#!/usr/bin/env bash
set -euo pipefail

: "${S3_BUCKET:?Set S3_BUCKET}"
: "${CLOUDFRONT_DISTRIBUTION_ID:?Set CLOUDFRONT_DISTRIBUTION_ID}"
: "${VITE_API_BASE_URL:=/api}"

pushd frontend >/dev/null
npm ci
VITE_API_BASE_URL="$VITE_API_BASE_URL" npm run build
popd >/dev/null

aws s3 sync frontend/dist "s3://${S3_BUCKET}" --delete
aws cloudfront create-invalidation \
  --distribution-id "$CLOUDFRONT_DISTRIBUTION_ID" \
  --paths "/*"
