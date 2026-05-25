#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKEND_DIR="${PROJECT_ROOT}/ecommerce-microservices"

cd "${PROJECT_ROOT}"

echo "========================================"
echo "EShop AWS Free Tier Deployment"
echo "========================================"

echo "[1/6] Updating repository..."
if [ "${DEPLOY_SKIP_PULL:-0}" != "1" ] && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git pull --ff-only origin "${DEPLOY_BRANCH:-main}"
else
  echo "Skipping git pull (DEPLOY_SKIP_PULL=1 or not a git repo)."
fi

echo "[2/6] Checking environment file..."
if [ ! -f "${BACKEND_DIR}/.env" ]; then
  echo "Missing ${BACKEND_DIR}/.env. Create it before deploying."
  exit 1
fi

echo "[3/6] Rebuilding and starting containers..."
cd "${BACKEND_DIR}"
docker-compose -f docker-compose.prod.yml down
docker-compose -f docker-compose.prod.yml up -d --build

echo "[4/6] Pruning unused images..."
docker system prune -f

echo "[5/6] Waiting for services to settle..."
sleep 10

echo "[6/6] Service status and health checks..."
docker-compose -f docker-compose.prod.yml ps

echo "Gateway/Nginx health:"
curl -fsS http://localhost/health || curl -fsS http://localhost:3000/health || true

echo
echo "Deployment complete."
echo "If you are serving frontend from CloudFront, verify the API base URL points to http://<EC2_PUBLIC_IP>/api"
