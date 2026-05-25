# EShop - Production-Ready Microservices E-Commerce Platform

A complete, scalable microservices e-commerce system built with **Node.js**, **Express**, **MongoDB**, and **React**.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                   React Frontend (port 5173)                │
└────────────────────────────┬────────────────────────────────┘
                             │ HTTP
┌────────────────────────────▼────────────────────────────────┐
│              API Gateway (port 3000)                        │
│   Rate limiting · CORS · Helmet · Request logging           │
└──┬───────┬───────┬───────┬───────┬──────────────────────────┘
   │       │       │       │       │
   ▼       ▼       ▼       ▼       ▼
User   Product  Cart   Order  Payment  Notification
:3001   :3002   :3003  :3004   :3005    :3006
  │       │       │       │       │         │
  ▼       ▼       ▼       ▼       ▼         ▼
MongoDB MongoDB MongoDB MongoDB MongoDB  MongoDB
(users) (prod) (cart) (orders)(pay) (notif)
```

---

## Services

| Service | Port | Description |
|---|---|---|
| `api-gateway` | 3000 | Central entry point, proxies all requests |
| `user-service` | 3001 | Auth, JWT, bcrypt, user management |
| `product-service` | 3002 | Products, categories, stock, S3 images |
| `cart-service` | 3003 | Shopping cart management |
| `order-service` | 3004 | Order lifecycle management |
| `payment-service` | 3005 | Simulated payment processing |
| `notification-service` | 3006 | Email/console notifications |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 18+
- MongoDB running locally on port 27017
- npm

### Step 1: Install dependencies
```bash
# Install dependencies for each service
for svc in user-service product-service cart-service order-service payment-service notification-service api-gateway; do
  cd $svc && npm install && cd ..
done
```

### Step 2: Configure environment variables
```bash
# Copy .env.example to .env in each service and edit values
cp user-service/.env.example user-service/.env
cp product-service/.env.example product-service/.env
cp cart-service/.env.example cart-service/.env
cp order-service/.env.example order-service/.env
cp payment-service/.env.example payment-service/.env
cp notification-service/.env.example notification-service/.env
cp api-gateway/.env.example api-gateway/.env
```

### Step 3: Start all services (in separate terminals)
```bash
cd user-service && npm run dev       # Terminal 1
cd product-service && npm run dev    # Terminal 2
cd cart-service && npm run dev       # Terminal 3
cd order-service && npm run dev      # Terminal 4
cd payment-service && npm run dev    # Terminal 5
cd notification-service && npm run dev # Terminal 6
cd api-gateway && npm run dev        # Terminal 7
```

### Step 4: Start the frontend
```bash
# In the project root
npm run dev
```

---

## Quick Start (Docker)

```bash
# Start all services with Docker Compose
docker-compose up --build

# Stop all services
docker-compose down

# Stop and remove volumes (clears all data)
docker-compose down -v
```

---

## API Documentation

All endpoints are accessible through the API Gateway at `http://localhost:3000`.

### Authentication
All protected routes require: `Authorization: Bearer <token>`

### User Service `/api/users`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/users/register` | No | Register new user |
| POST | `/api/users/login` | No | Login |
| GET | `/api/users/profile` | Yes | Get own profile |
| PUT | `/api/users/profile` | Yes | Update profile |
| GET | `/api/users` | Admin | List all users |

**Register request:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123"
}
```

**Login response:**
```json
{
  "success": true,
  "data": {
    "user": { "_id": "...", "name": "John", "email": "...", "role": "user" },
    "token": "eyJhbGci..."
  }
}
```

---

### Product Service `/api/products`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/products` | No | List products (paginated, filterable) |
| GET | `/api/products/categories` | No | Get all categories |
| GET | `/api/products/:id` | No | Get single product |
| POST | `/api/products` | Admin | Create product |
| PUT | `/api/products/:id` | Admin | Update product |
| DELETE | `/api/products/:id` | Admin | Delete product |
| POST | `/api/products/:id/reviews` | Yes | Add review |

**Query parameters for GET /api/products:**
- `page`, `limit` - Pagination
- `category` - Filter by category
- `minPrice`, `maxPrice` - Price range
- `search` - Full-text search
- `sortBy`, `order` - Sorting

---

### Cart Service `/api/cart`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/cart` | Yes | Get user's cart |
| POST | `/api/cart/add` | Yes | Add item to cart |
| PATCH | `/api/cart/update/:productId` | Yes | Update item quantity |
| DELETE | `/api/cart/remove/:productId` | Yes | Remove item |
| DELETE | `/api/cart/clear` | Yes | Clear cart |

---

### Order Service `/api/orders`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/orders` | Yes | Create order |
| GET | `/api/orders` | Yes | Get user's orders |
| GET | `/api/orders/:id` | Yes | Get order details |
| PATCH | `/api/orders/:id/status` | Admin | Update status |
| GET | `/api/orders/admin/all` | Admin | All orders |

---

### Payment Service `/api/payments`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/payments/process` | Yes | Process payment |
| GET | `/api/payments/history` | Yes | Payment history |
| GET | `/api/payments/order/:orderId` | Yes | Payment by order |
| POST | `/api/payments/:paymentId/refund` | Yes | Request refund |

**Test cards:**
- Any card ending in `4242` → Success
- Ending in `0000` or `1111` → Failure
- Ending in `9999` → Timeout

---

### Notification Service `/api/notifications`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/notifications` | Yes | Get notifications |
| PATCH | `/api/notifications/:id/read` | Yes | Mark as read |
| PATCH | `/api/notifications/read-all` | Yes | Mark all read |

---

## Response Format

All APIs return a consistent response shape:

```json
{
  "success": true,
  "message": "Human-readable message",
  "data": {}
}
```

---

## AWS Deployment Guide

### EC2 Setup
1. Launch EC2 instances (t3.small or larger)
2. Install Docker: `sudo yum install docker -y && sudo service docker start`
3. Clone repo and run `docker-compose up -d`

### Load Balancer
- Create an Application Load Balancer in AWS
- Set health check path: `/health`
- Target group: API Gateway instances on port 3000
- All microservices are stateless and scale horizontally

### S3 for Images
- Create an S3 bucket for product images
- Set `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME` in environment
- The product service uses `config/s3.js` for uploads

### Auto Scaling
- Create an Auto Scaling Group for the API Gateway
- Configure scale-out policy: CPU > 70%
- Min 2, Max 10 instances recommended

### MongoDB Atlas (Recommended for production)
- Replace `MONGO_URI` values with MongoDB Atlas connection strings
- Use separate Atlas clusters or databases per service

### Supabase Schema
- Run `supabase/combined_migrations.sql` in the Supabase SQL editor
- Also apply `supabase/migrations/20260524150000_007_add_order_item_status.sql` if you are using the incremental migration path
- This is required for order cancellation and refund state tracking

---

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Service port |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT signing secret (use a strong random string) |
| `JWT_EXPIRES_IN` | Token expiry (default: 7d) |
| `NODE_ENV` | `development` or `production` |

---

## Security Features
- JWT authentication on all protected routes
- bcrypt password hashing (12 salt rounds)
- Helmet.js security headers
- Rate limiting (100 req/15min general, 20 req/15min for auth)
- Input validation with express-validator
- Global error handling middleware
- Passwords never returned in API responses

---

## Project Structure

```
ecommerce-microservices/
├── user-service/
│   ├── config/db.js
│   ├── controllers/userController.js
│   ├── middlewares/auth.js & errorHandler.js
│   ├── models/User.js
│   ├── routes/userRoutes.js
│   ├── services/userService.js
│   ├── server.js
│   ├── Dockerfile
│   └── .env.example
├── product-service/    (same structure)
├── cart-service/       (same structure)
├── order-service/      (same structure)
├── payment-service/    (same structure)
├── notification-service/ (same structure)
├── api-gateway/
│   ├── config/services.js
│   ├── middlewares/rateLimiter.js & logger.js
│   ├── routes/proxyRoutes.js
│   ├── server.js
│   └── Dockerfile
└── docker-compose.yml
```
