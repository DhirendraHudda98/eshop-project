const Redis = require('ioredis');

const redisHost = process.env.REDIS_HOST || '127.0.0.1';
const redisPort = parseInt(process.env.REDIS_PORT || '6379');

let redisClient = null;
let isRedisAvailable = false;

// Simple in-memory fallback cache
const memoryCache = new Map();

try {
  console.log(`[AuthService] Attempting to connect to Redis at ${redisHost}:${redisPort}...`);
  redisClient = new Redis({
    host: redisHost,
    port: redisPort,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000, // 2 seconds timeout
    retryStrategy(times) {
      if (times > 1) {
        // Stop retrying quickly to fallback to memory
        console.warn(`[AuthService] Redis connection failed after ${times} attempts. Switching to resilient in-memory cache.`);
        return null;
      }
      return 1000;
    }
  });

  redisClient.on('connect', () => {
    isRedisAvailable = true;
    console.log(`[AuthService] Connected to Redis successfully.`);
  });

  redisClient.on('error', (err) => {
    isRedisAvailable = false;
    // Log as warning rather than crashing process
    console.warn(`[AuthService] Redis Error: ${err.message}. Using in-memory fallback cache.`);
  });
} catch (error) {
  isRedisAvailable = false;
  console.warn(`[AuthService] Failed to initialize Redis client: ${error.message}. Using in-memory fallback.`);
}

// Resilient wrapper utility class
const cache = {
  isRedisAvailable: () => isRedisAvailable,
  
  async get(key) {
    if (isRedisAvailable) {
      try {
        return await redisClient.get(key);
      } catch (err) {
        console.warn(`[AuthService] Redis GET error, falling back to memory: ${err.message}`);
      }
    }
    const record = memoryCache.get(key);
    if (!record) return null;
    if (record.expiresAt && Date.now() > record.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return record.value;
  },

  async set(key, value, expirySeconds = null) {
    if (isRedisAvailable) {
      try {
        if (expirySeconds) {
          await redisClient.set(key, value, 'EX', expirySeconds);
        } else {
          await redisClient.set(key, value);
        }
        return true;
      } catch (err) {
        console.warn(`[AuthService] Redis SET error, falling back to memory: ${err.message}`);
      }
    }
    const expiresAt = expirySeconds ? Date.now() + expirySeconds * 1000 : null;
    memoryCache.set(key, { value, expiresAt });
    return true;
  },

  async del(key) {
    if (isRedisAvailable) {
      try {
        await redisClient.del(key);
        return true;
      } catch (err) {
        console.warn(`[AuthService] Redis DEL error, falling back to memory: ${err.message}`);
      }
    }
    memoryCache.delete(key);
    return true;
  },

  async incr(key, expirySeconds = null) {
    if (isRedisAvailable) {
      try {
        const val = await redisClient.incr(key);
        if (expirySeconds && val === 1) {
          await redisClient.expire(key, expirySeconds);
        }
        return val;
      } catch (err) {
        console.warn(`[AuthService] Redis INCR error, falling back to memory: ${err.message}`);
      }
    }
    const current = await this.get(key);
    const newVal = (parseInt(current) || 0) + 1;
    await this.set(key, newVal.toString(), expirySeconds);
    return newVal;
  }
};

module.exports = cache;
