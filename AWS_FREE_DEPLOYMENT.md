# 🚀 AWS Free Tier Deployment Guide — EShop Platform

This document gives a practical deployment path for the EShop project on AWS Free Tier using:
- EC2 + Docker Compose for backend services
- Nginx as the single public entry point on the EC2 box
- MongoDB Atlas M0 for the database
- S3 + CloudFront for the frontend
- Supabase migrations if you are using the mirrored SQL tables in this repo

The goal is a setup that fits inside a small free-tier EC2 instance without constantly crashing from memory pressure.

---

## Prerequisites
- AWS account with Free Tier access
- MongoDB Atlas account
- Git repo URL for this project
- SSH key pair for EC2

---

## Recommended AWS Layout
- EC2 `t2.micro` or `t3.micro` runs the backend stack in Docker Compose
- Nginx exposes only port `80` publicly and forwards `/api` to the gateway
- MongoDB Atlas M0 holds the primary product data
- Supabase is optional and used for sync tables / migrations if needed
- S3 stores the built frontend assets
- CloudFront serves the frontend over HTTPS

If you want a single-domain setup, CloudFront can use two origins:
- S3 for the frontend
- EC2/Nginx for `/api/*`

That avoids CORS pain and keeps the browser talking to one host.

Final API path layout:
- `https://your-domain/` serves the frontend
- `https://your-domain/api/*` routes to the EC2 gateway through Nginx
- CloudFront should bypass caching for `/api/*`

---

## Step 1: Create MongoDB Atlas Free Cluster
1. Sign in to MongoDB Atlas and create a new free M0 cluster.
2. Create a DB user such as `eshop_admin`.
3. Add your EC2 public IP to Network Access, or temporarily allow `0.0.0.0/0` while testing.
4. Copy the connection string and save it for the EC2 `.env` file.

Example:
```ini
MONGO_URI=mongodb+srv://eshop_admin:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/eshop_db?retryWrites=true&w=majority
```

---

## Step 2: Launch EC2 and Prepare It
1. Launch an Ubuntu Server EC2 instance.
2. Choose `t2.micro` or `t3.micro`.
3. In the security group, allow:
   - SSH on `22`
   - HTTP on `80`
   - HTTPS on `443`
   - Avoid exposing `3000`, `3001`, `3002`, `3004`, or `3006` publicly in production
4. SSH into the box:

```bash
ssh -i "eshop-key.pem" ubuntu@<EC2_PUBLIC_IP>
```

5. Add swap to reduce out-of-memory crashes:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

6. Install Docker and Docker Compose:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io curl
sudo systemctl enable --now docker
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose
sudo usermod -aG docker ubuntu
```

Tip: log out and back in, or run `newgrp docker`, after adding the user to the docker group.

---

## Step 3: Deploy Backend with Docker Compose
On EC2:
```bash
git clone <YOUR_REPO_URL> project
cd project/ecommerce-microservices
cp .env.example .env
nano .env
```

Fill in the production values. A minimal example:

```ini
PORT=3000
NODE_ENV=production
JWT_SECRET=YOUR_STRONG_JWT_SECRET
MONGO_URI=mongodb+srv://eshop_admin:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/eshop_db?retryWrites=true&w=majority&maxPoolSize=5&serverSelectionTimeoutMS=5000
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_service_role_key
REDIS_HOST=redis
REDIS_PORT=6379
FRONTEND_URL=https://your-cloudfront-domain
NODE_OPTIONS=--max-old-space-size=256
```

Frontend base URL:
- Local or direct EC2 testing: `VITE_API_GATEWAY_URL=http://<EC2_PUBLIC_IP>/api`
- CloudFront custom domain: `VITE_API_GATEWAY_URL=https://your-domain/api`

Start the stack:

```bash
docker-compose -f docker-compose.prod.yml up -d --build
docker-compose -f docker-compose.prod.yml ps
docker-compose -f docker-compose.prod.yml logs -f --tail 200
```

If you want the stack to come back after reboot, create a `systemd` unit that runs the compose file.

Example `/etc/systemd/system/eshop.service`:

```ini
[Unit]
Description=EShop Docker Compose Stack
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/home/ubuntu/project/ecommerce-microservices
ExecStart=/usr/local/bin/docker-compose -f docker-compose.prod.yml up -d --build
ExecStop=/usr/local/bin/docker-compose -f docker-compose.prod.yml down

[Install]
WantedBy=multi-user.target
```

Enable it:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now eshop.service
```

---

## Step 4: Apply Supabase Migrations if You Use Supabase
This repo includes Supabase SQL for synced tables and order item status support.

Apply the combined migration file with `psql` if you have a Postgres connection string:

```bash
psql "postgres://<user>:<password>@<host>:5432/<db>" -f supabase/combined_migrations.sql
```

If you prefer the Supabase CLI, run the migration using the CLI project reference and your auth token.

Key files already in this repo:
- `supabase/20260524150000_007_add_order_item_status.sql`
- `supabase/combined_migrations.sql`

---

## Step 5: Build and Publish Frontend to S3 + CloudFront
On your local machine:

1. Point the frontend at the EC2 gateway:

```ini
VITE_API_GATEWAY_URL=http://<EC2_PUBLIC_IP>/api
```

2. Build the frontend:

```bash
npm install
npm run build
```

3. Create an S3 bucket and upload the build output:

```bash
aws s3 mb s3://eshop-frontend-free --region us-east-1
aws s3 sync dist/ s3://eshop-frontend-free --acl public-read
```

4. In the S3 Console:
- Enable static website hosting
- Set `index.html` as the index document
- Allow public read access for the bucket objects if you want the bucket to serve the site directly

5. Create a CloudFront distribution with the S3 website endpoint as the origin.
6. Add a second CloudFront origin for the EC2/Nginx host and route `/api/*` to that origin.
7. Disable caching for `/api/*`, enable compression, and add a custom SPA error response so `403`/`404` can route to `index.html`.
8. After each deploy, invalidate CloudFront cache:

```bash
aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> --paths "/*"
```

---

## Verification Checklist
- Gateway health:

```bash
curl http://<EC2_PUBLIC_IP>/api/health
```

- Product service health from inside the Docker network:

```bash
cd ecommerce-microservices
docker-compose -f docker-compose.prod.yml exec product-cart-service curl -fsS http://localhost:3002/health
```

- Admin product list through Nginx:

```bash
curl -H "x-user-role: admin" -H "x-user-id: system" "http://<EC2_PUBLIC_IP>/api/products?category=beauty&raw=true"
```

---

## Common Problems and Fixes
- `504 Gateway Timeout`: check that the upstream service is running and reachable from the gateway.
- `ECONNREFUSED`: the service is down or the container is crashing; inspect `docker-compose logs`.
- `OOM` / container restarts: confirm swap is active and reduce the number of concurrently running services if necessary.
- `EADDRINUSE`: you have multiple Node processes; stop the old ones and keep only the Docker Compose stack running in production.
- `net::ERR_CONNECTION_REFUSED` in browser: the frontend is trying to reach a local port that is not running, or the backend is not reachable from the browser.
- `404` on `/api/health`: confirm Nginx is proxying `/api/` to the gateway with a trailing slash stripped, and that the gateway exposes `/health`.

---

## Minimal Production Notes
- Prefer Docker Compose on EC2 over manually running `npm run dev`.
- Keep environment variables consistent across gateway and services.
- Use strong secrets in production and do not commit `.env` files.
- If you use image uploads, make sure the upload path is reachable from CloudFront or replace local uploads with external image URLs.
- Add `deploy/` scripts and keep environment variants separate, for example `.env.production` and `.env.staging`.
- Logging is already configured in `docker-compose.prod.yml` using the `json-file` driver with rotation.
- Redis warnings on Free Tier usually mean Redis is not running or the service is not pointed at the Docker Redis container. Keep `REDIS_HOST=redis` when using the compose file, or remove Redis usage entirely if you do not need caching.
- Free SSL is easiest with Certbot on the EC2 host after Nginx is working: install `certbot`, point DNS to EC2, and issue a certificate for the CloudFront-origin host or direct EC2 host as needed.
- MongoDB Atlas should use the narrowest IP allowlist possible after initial testing. Restrict it to the EC2 public IP instead of `0.0.0.0/0`.
- If the Free Tier stack gets unstable first, remove the least critical service first. In practice that is usually `notification-service`, then `order-payment-service`, before merging more services.

---

## Summary
This setup gives you a practical, low-cost AWS deployment path:
- backend on one small EC2 with swap
- managed MongoDB on Atlas
- optional Supabase migrations/sync
- frontend on S3 + CloudFront

If you want, I can also create a dedicated `deploy/aws-deploy.sh` script and a production `.env.example` file to make this deployable with one command.
