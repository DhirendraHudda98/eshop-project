// EShop Consolidated Elastic Beanstalk Launcher
// Programmatically orchestrates all merged backend services on a single host.

const { fork } = require('child_process');
const path = require('path');

// Determine public/main port from Elastic Beanstalk (default to 8080)
const PUBLIC_PORT = process.env.PORT || 8080;

console.log('================================================================');
console.log('   ESHOP CONSOLIDATED MULTI-PROCESS LAUNCHER FOR AWS BEANSTALK  ');
console.log(`   Incoming Public Traffic Port: ${PUBLIC_PORT} (API Gateway)`);
console.log('================================================================\n');

// Service Configuration Map
const services = [
  {
    name: 'AuthUserService',
    script: path.join(__dirname, 'merged-services/auth-user-service/server.js'),
    port: 3001,
    env: {
      PORT: '3001',
      NOTIFICATION_SERVICE_URL: 'http://127.0.0.1:3006',
    },
    color: '\x1b[36m' // Cyan
  },
  {
    name: 'ProductCartService',
    script: path.join(__dirname, 'merged-services/product-cart-service/server.js'),
    port: 3002,
    env: {
      PORT: '3002'
    },
    color: '\x1b[32m' // Green
  },
  {
    name: 'OrderPaymentService',
    script: path.join(__dirname, 'merged-services/order-payment-service/server.js'),
    port: 3004,
    env: {
      PORT: '3004',
      PRODUCT_SERVICE_URL: 'http://127.0.0.1:3002',
      CART_SERVICE_URL: 'http://127.0.0.1:3002',
      NOTIFICATION_SERVICE_URL: 'http://127.0.0.1:3006',
      ORDER_SERVICE_URL: 'http://127.0.0.1:3004'
    },
    color: '\x1b[35m' // Magenta
  },
  {
    name: 'NotificationService',
    script: path.join(__dirname, 'notification-service/server.js'),
    port: 3006,
    env: {
      PORT: '3006'
    },
    color: '\x1b[33m' // Yellow
  },
  {
    name: 'APIGateway',
    script: path.join(__dirname, 'api-gateway/server.js'),
    port: PUBLIC_PORT,
    env: {
      PORT: String(PUBLIC_PORT),
      AUTH_SERVICE_URL: 'http://127.0.0.1:3001',
      USER_SERVICE_URL: 'http://127.0.0.1:3001',
      PRODUCT_SERVICE_URL: 'http://127.0.0.1:3002',
      CART_SERVICE_URL: 'http://127.0.0.1:3002',
      ORDER_SERVICE_URL: 'http://127.0.0.1:3004',
      PAYMENT_SERVICE_URL: 'http://127.0.0.1:3004',
      NOTIFICATION_SERVICE_URL: 'http://127.0.0.1:3006',
      INVENTORY_SERVICE_URL: 'http://127.0.0.1:3002',
      RECOMMENDATION_SERVICE_URL: 'http://127.0.0.1:3002'
    },
    color: '\x1b[34m' // Blue
  }
];

const spawnedProcesses = [];
const RESET_COLOR = '\x1b[0m';

// Helper to log with service tags
function logTagged(service, message, isError = false) {
  const time = new Date().toISOString().split('T')[1].slice(0, 8);
  const prefix = `${service.color}[${service.name}]${RESET_COLOR}`;
  const stream = isError ? process.stderr : process.stdout;
  
  // Format message lines cleanly
  const lines = String(message).trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) {
      stream.write(`[${time}] ${prefix} ${line}\n`);
    }
  });
}

// Start all configured services
services.forEach((service) => {
  logTagged(service, `Launching service process on port ${service.port}...`);
  
  // Inherit outer environment, override specific variables
  const childEnv = {
    ...process.env,
    ...service.env,
    NODE_ENV: process.env.NODE_ENV || 'production'
  };

  const child = fork(service.script, [], {
    env: childEnv,
    silent: true // Catch stdout/stderr stream
  });

  spawnedProcesses.push({ child, name: service.name });

  // Stream captures
  child.stdout.on('data', (data) => {
    logTagged(service, data.toString());
  });

  child.stderr.on('data', (data) => {
    logTagged(service, data.toString(), true);
  });

  child.on('error', (err) => {
    logTagged(service, `Process encountered an error: ${err.message}`, true);
  });

  child.on('exit', (code, signal) => {
    const exitMsg = `Process exited with code ${code} (signal: ${signal})`;
    if (code !== 0 && code !== null) {
      logTagged(service, `⚠️ ${exitMsg}`, true);
    } else {
      logTagged(service, exitMsg);
    }

    // Critical service failure logic: if API Gateway or key service exits, initiate shutdown
    if (service.name === 'APIGateway') {
      console.error('\n[Orchestrator] 🛑 API Gateway terminated. Initiating graceful shutdown of all processes...');
      gracefulShutdown();
    }
  });
});

// Clean termination helper
function gracefulShutdown() {
  console.log('[Orchestrator] Sending SIGTERM to child processes...');
  spawnedProcesses.forEach(({ child, name }) => {
    if (child.connected) {
      child.kill('SIGTERM');
      console.log(`[Orchestrator] Terminated ${name}`);
    }
  });
  
  setTimeout(() => {
    console.log('[Orchestrator] Shutdown complete. Exiting.');
    process.exit(0);
  }, 1000);
}

// Intercept parent signals to clean up child processes
process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
