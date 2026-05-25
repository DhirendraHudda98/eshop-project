# 🚀 AWS Elastic Beanstalk Deployment Manual — EShop Platform

This document is a comprehensive guide to deploying the EShop consolidated backend microservices cluster onto **AWS Elastic Beanstalk (EB)** using the cost-effective and ultra-stable **Consolidated Node.js Multi-Process Launcher**.

---

## 🏗️ Architecture Overview

When deploying to a standard Node.js Elastic Beanstalk environment, Elastic Beanstalk provisions a single EC2 instance, configures an Nginx reverse proxy to receive traffic on port `80`/`443`, and forwards all requests to port `8080` (or `8081`) where your Node application listens.

Our deployment strategy uses a programmatically managed multi-process architecture:

```
                  ┌────────────────────────────────────────┐
                  │          Public Client Browser         │
                  └───────────────────┬────────────────────┘
                                      │ HTTP (Port 80 / 443)
                  ┌───────────────────▼────────────────────┐
                  │       Elastic Beanstalk Nginx Proxy    │
                  └───────────────────┬────────────────────┘
                                      │ Proxy (Port 8080 / 8081)
┌─────────────────────────────────────▼────────────────────────────────────────┐
│  EC2 Instance (t2.micro / t3.micro)                                          │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                     Orchestrator Launcher (start-eb.js)                │  │
│  │  Spawns, monitors, and aggregates logs for all constituent services    │  │
│  └──────┬──────────────┬──────────────┬──────────────┬──────────────┬─────┘  │
│         │              │              │              │              │        │
│         ▼              ▼              ▼              ▼              ▼        │
│    API Gateway     Auth-User     Product-Cart  Order-Payment  Notification   │
│   (Port 8080/81)  (Port 3001)    (Port 3002)    (Port 3004)    (Port 3006)   │
│         │              │              │              │              │        │
└─────────┼──────────────┼──────────────┼──────────────┼──────────────┼────────┘
          │              │              │              │              │
          └──────────────┴──────────────┼──────────────┴──────────────┘
                                        ▼ External Connections
                            ┌────────────────────────┐
                            │   MongoDB Atlas (M0)   │
                            └────────────────────────┘
```

By consolidating all constituent engines into a single Node.js container under an orchestrator, we reduce resource usage to **~200MB of RAM total**, which runs flawlessly on standard AWS Free Tier `t2.micro` or `t3.micro` boxes!

---

## 📋 Prerequisites

1. **AWS CLI and EB CLI Installed:**
   - Install the AWS CLI and configure your credentials using `aws configure`.
   - Install the Elastic Beanstalk CLI (`eb cli`). On Windows, this is easiest via `pip`:
     ```powershell
     pip install awsebcli
     ```
2. **MongoDB Atlas Account:**
   - A free M0 shared cluster. Ensure you have your connection URL ready.
3. **Supabase Database:**
   - (Optional) If sync SQL tables are enabled, verify your Supabase endpoint and database credentials.

---

## 🛠️ Step-by-Step Deployment

### Step 1: Set up MongoDB Atlas (External Database)
For Elastic Beanstalk, you must utilize an external database. If you use a database hosted directly on the EC2, all your data will be permanently wiped when AWS scales or deploys new code versions!

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Create an **M0 Free Cluster**.
3. Under **Network Access**, add `0.0.0.0/0` (allow all connections) temporarily for testing, or narrow it down to the elastic IP of your EC2 box later.
4. Create a database user and generate a **connection string**. Ensure you copy it:
   ```
   mongodb+srv://eshop_admin:<PASSWORD>@cluster0.xxxxx.mongodb.net/eshop_db?retryWrites=true&w=majority
   ```

---

### Step 2: Initialize Elastic Beanstalk CLI
1. Navigate to the `ecommerce-microservices` directory:
   ```powershell
   cd ecommerce-microservices
   ```
2. Run the initialization script to pair this project folder with AWS:
   ```powershell
   eb init
   ```
3. Interactive Configuration:
   - **Select Region:** Choose the region closest to you (e.g. `us-east-1`).
   - **Application Name:** Enter `eshop-backend` (or select existing).
   - **Platform Selection:** Select **Node.js**.
   - **Platform Branch:** Select **Node.js 20 running on 64bit Amazon Linux 2023** (or latest default).
   - **SSH Access:** Select **Yes** and choose an existing EC2 keypair (or create a new one) so you can SSH into the server if needed.

---

### Step 3: Create the AWS Environment
We will create a single-instance environment on AWS Elastic Beanstalk to fit within the AWS Free Tier.

1. Create the environment:
   ```powershell
   eb create eshop-backend-prod --single --instance-type t2.micro
   ```
   *Note: `--single` launches a single EC2 instance without a load balancer to stay completely inside the Free Tier cost bracket. To launch a load-balanced production environment, simply remove `--single`.*

2. Wait 3–5 minutes for AWS to configure the infrastructure (EC2 Instance, Security Group, IP Mapping, and Nginx proxy). Once completed, the console will print a green environment status and your public application URL!

---

### Step 4: Configure Production Environment Variables
Do not store production database secrets or JWT keys in `.env` files. Instead, pass them directly to the AWS Elastic Beanstalk environment:

Run the following command to set your environment variables:

```powershell
eb setenv MONGO_URI="mongodb+srv://eshop_admin:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/eshop_db?retryWrites=true&w=majority" JWT_SECRET="YOUR_SUPER_STRONG_64_CHARACTER_SECRET_KEY" JWT_REFRESH_SECRET="YOUR_SUPER_STRONG_REFRESH_SECRET_KEY" NODE_ENV="production"
```

AWS will restart your application processes automatically to inject these new variables securely.

---

## 🔄 Deploying Updates

Whenever you make code changes locally and are ready to deploy them to AWS, simply commit the changes in Git and run:

```powershell
eb deploy
```

AWS will zip your changes, upload them to S3, run `npm install` on the EC2 server, and launch the new version seamlessly without any downtime!

---

## 🔎 Monitoring and Debugging

If you encounter any errors or need to audit performance, Elastic Beanstalk makes it incredibly simple:

- **Aggregated Logs:** Retrieve the latest 100 lines of console output from all constituent microservices:
  ```powershell
  eb logs
  ```
- **Live Stream Logs:** Stream output dynamically from the console:
  ```powershell
  eb logs --stream
  ```
- **Console Dashboard:** Open the AWS dashboard to view CPU, memory, health scores, and metrics in your default browser:
  ```powershell
  eb console
  ```
- **SSH Access:** Access the instance shell directly:
  ```powershell
  eb ssh
  ```

---

## ⚠️ Important Configurations Added in This Repo

The following production optimization configurations have been pre-configured for you in this codebase:

1. **`start-eb.js`**: Orchestrates child processes dynamically. Spawns API Gateway on the port provided by EB (`process.env.PORT`) and routes proxy bindings locally on port `3001` (Auth/User), `3002` (Product/Cart), `3004` (Order/Payment), and `3006` (Notification).
2. **`.platform/nginx/conf.d/proxy.conf`**: Extends the default AWS Nginx reverse proxy configuration. Sets maximum request body limits to **20MB** (enabling robust product image uploads) and increases proxy timeouts to **120 seconds** (preventing random `504 Gateway Timeout` errors).
3. **`.ebextensions/node.config`**: Injects default system overrides like designating Nginx as the primary proxy runner.
