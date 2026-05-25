#!/bin/bash
# ============================================
# EShop AWS Free Tier Deployment Script
# Optimized for t2.micro / t3.micro (1GB RAM)
# ============================================

set -e

echo "=========================================="
echo "EShop Deployment - AWS Free Tier"
echo "=========================================="

# ─── Step 1: Generate JWT Secrets ────────────────────────────────────────────
echo "[1/8] Generating secure JWT secrets..."
JWT_SECRET=$(openssl rand -base64 64 | tr -d '/+=' | head -c 64)
JWT_REFRESH_SECRET=$(openssl rand -base64 64 | tr -d '/+=' | head -c 64)

# ─── Step 2: Create .env file ─────────────────────────────────────────────────
echo "[2/8] Creating .env file..."
cat > .env << EOF
# MongoDB Atlas Connection
MONGO_URI=${MONGO_URI}

# JWT Authentication Secrets
JWT_SECRET=${JWT_SECRET}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Redis Configuration
REDIS_HOST=redis
REDIS_PORT=6379

# Service URLs (Internal Docker Network)
AUTH_SERVICE_URL=http://auth-user-service:3001
USER_SERVICE_URL=http://auth-user-service:3001
PRODUCT_SERVICE_URL=http://product-cart-service:3002
CART_SERVICE_URL=http://product-cart-service:3002
ORDER_SERVICE_URL=http://order-payment-service:3004
PAYMENT_SERVICE_URL=http://order-payment-service:3004
NOTIFICATION_SERVICE_URL=http://notification-service:3006
INVENTORY_SERVICE_URL=http://product-cart-service:3002
RECOMMENDATION_SERVICE_URL=http://product-cart-service:3002

# SMTP Configuration
SMTP_HOST=${SMTP_HOST:-smtp.ethereal.email}
SMTP_PORT=${SMTP_PORT:-587}
SMTP_USER=${SMTP_USER:-}
SMTP_PASS=${SMTP_PASS:-}

# Node Environment
NODE_ENV=production
EOF

echo "✓ .env file created"
echo "[2.5/8] Supabase migrations are required before launch: run combined_migrations.sql and migration 007 for item status support."

# ─── Step 3: Build Docker Images ─────────────────────────────────────────────
echo "[3/8] Building Docker images (this may take a few minutes)..."
docker-compose -f docker-compose.prod.yml build --no-cache

# ─── Step 4: Start Services ──────────────────────────────────────────────────
echo "[4/8] Starting services..."
docker-compose -f docker-compose.prod.yml up -d

# ─── Step 5: Wait for services to be healthy ─────────────────────────────────
echo "[5/8] Waiting for services to be healthy..."
sleep 10

# ─── Step 6: Check service health ────────────────────────────────────────────
echo "[6/8] Checking service health..."
docker-compose -f docker-compose.prod.yml ps

# ─── Step 7: Verify API Gateway ──────────────────────────────────────────────
echo "[7/8] Verifying API Gateway..."
sleep 5
curl -s http://localhost:3000/health || echo "Health check pending..."

# ─── Step 8: Display deployment info ─────────────────────────────────────────
echo "[8/8] Deployment complete!"
echo ""
echo "=========================================="
echo "DEPLOYMENT SUMMARY"
echo "=========================================="
echo "API Gateway:     http://localhost:3000"
echo "Redis:           localhost:6379"
echo ""
echo "Container Status:"
docker-compose -f docker-compose.prod.yml ps
echo ""
echo "View logs: docker-compose -f docker-compose.prod.yml logs -f"
echo "Stop:     docker-compose -f docker-compose.prod.yml down"
echo "=========================================="