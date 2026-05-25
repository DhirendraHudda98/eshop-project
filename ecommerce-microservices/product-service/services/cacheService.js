const { createClient } = require('redis');

// Read redis URL from environment variables
const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const CACHE_PREFIX = 'eshop:products:';

let redisClient = null;
let isRedisConnected = false;

// Fallback in-memory cache structure
const localMemoryCache = new Map();

/**
 * Initialize Redis connection
 */
const initCache = async () => {
  try {
    redisClient = createClient({ url: REDIS_URL });

    redisClient.on('connect', () => {
      console.log(`[CacheService] Connecting to Redis at ${REDIS_URL}...`);
    });

    redisClient.on('ready', () => {
      isRedisConnected = true;
      console.log('[CacheService] Redis client is connected and ready to use!');
    });

    redisClient.on('error', (err) => {
      isRedisConnected = false;
      console.error(`[CacheService] Redis client error: ${err.message}. Falling back to in-memory cache.`);
    });

    redisClient.on('end', () => {
      isRedisConnected = false;
      console.log('[CacheService] Redis client connection closed.');
    });

    await redisClient.connect();
  } catch (error) {
    isRedisConnected = false;
    console.error(`[CacheService] Failed to initialize Redis: ${error.message}. Using in-memory fallback cache.`);
  }
};

// Start initialization immediately
initCache();

/**
 * GET value from cache
 */
const get = async (key) => {
  const fullKey = `${CACHE_PREFIX}${key}`;
  
  if (isRedisConnected && redisClient) {
    try {
      const data = await redisClient.get(fullKey);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      console.error(`[CacheService] Redis GET error for key ${fullKey}: ${error.message}`);
    }
  }

  // In-memory fallback
  const item = localMemoryCache.get(fullKey);
  if (!item) return null;

  // Check TTL expiry
  if (item.expiry && Date.now() > item.expiry) {
    localMemoryCache.delete(fullKey);
    return null;
  }

  return item.value;
};

/**
 * SET value in cache
 * @param {string} key Cache key
 * @param {any} value Value to store (will be JSON stringified)
 * @param {number} ttlSeconds Time-to-live in seconds (default 300 / 5 minutes)
 */
const set = async (key, value, ttlSeconds = 300) => {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const serializedValue = JSON.stringify(value);

  if (isRedisConnected && redisClient) {
    try {
      await redisClient.set(fullKey, serializedValue, {
        EX: ttlSeconds,
      });
      return true;
    } catch (error) {
      console.error(`[CacheService] Redis SET error for key ${fullKey}: ${error.message}`);
    }
  }

  // In-memory fallback
  const expiry = ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
  localMemoryCache.set(fullKey, { value, expiry });
  return true;
};

/**
 * DELETE value from cache
 */
const del = async (key) => {
  const fullKey = `${CACHE_PREFIX}${key}`;

  if (isRedisConnected && redisClient) {
    try {
      await redisClient.del(fullKey);
      return true;
    } catch (error) {
      console.error(`[CacheService] Redis DEL error for key ${fullKey}: ${error.message}`);
    }
  }

  // In-memory fallback
  localMemoryCache.delete(fullKey);
  return true;
};

/**
 * DELETE multiple values by pattern matching (wildcard)
 * Useful for invalidating cached product list when a specific product is updated
 */
const delPattern = async (pattern) => {
  const fullPattern = `${CACHE_PREFIX}${pattern}`;

  if (isRedisConnected && redisClient) {
    try {
      const keys = await redisClient.keys(fullPattern);
      if (keys && keys.length > 0) {
        await redisClient.del(keys);
        console.log(`[CacheService] Invalidated ${keys.length} Redis cache keys matching pattern: ${fullPattern}`);
      }
      return true;
    } catch (error) {
      console.error(`[CacheService] Redis DEL by pattern error for ${fullPattern}: ${error.message}`);
    }
  }

  // In-memory fallback
  let invalidatedCount = 0;
  const regexPattern = new RegExp('^' + fullPattern.replace(/\*/g, '.*') + '$');
  
  for (const key of localMemoryCache.keys()) {
    if (regexPattern.test(key)) {
      localMemoryCache.delete(key);
      invalidatedCount++;
    }
  }

  if (invalidatedCount > 0) {
    console.log(`[CacheService] Invalidated ${invalidatedCount} in-memory cache keys matching pattern: ${fullPattern}`);
  }
  return true;
};

module.exports = {
  get,
  set,
  del,
  delPattern,
  isRedisConnected: () => isRedisConnected,
};
