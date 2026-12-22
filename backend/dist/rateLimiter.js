"use strict";
/**
 * ============================================================================
 * AFTER BRAKES — PRODUCTION RATE LIMITING MIDDLEWARE
 * ============================================================================
 *
 * Technical Blueprint Implementation:
 * 1. Dependencies & Compatibility: Standard Express middleware using 'ioredis'.
 *    Supports process.env.REDIS_URL with fallback to 'redis://127.0.0.1:6379'.
 * 2. Algorithm & User Identification:
 *    - Atomic Token Bucket algorithm executed inside Redis via custom Lua script.
 *    - High priority: req.user.id / req.user.role (or decoded JWT).
 *    - Fallback: SHA-256 cryptographic hash of (req.ip + User-Agent).
 * 3. Vehicle Marketplace Tiered Limits:
 *    - 'guest': 60 tokens/min, capacity 60 (Anonymous fleet browsing).
 *    - 'customer': 200 tokens/min, capacity 200 (Logged-in vehicle renters).
 *    - 'dealer': 1000 tokens/min, capacity 1000 (Fleet management & dashboards).
 * 4. High-Risk Route Overrides (Endpoint Isolation):
 *    - Auth Paths (/api/auth/login, /api/auth/verify-otp): Hard limit 5 req/min.
 *      Response-based interception: ONLY decrements token on 4xx client errors.
 *    - Inventory/Booking Paths (/api/bookings, /api/payments): Hard limit 10 req/min.
 * 5. Resiliency & HTTP Compliance (Fail-Open Protection):
 *    - Robust try/catch wrapping. If Redis errors or disconnects, fails OPEN:
 *      console.error("Rate Limiter Failed-Open:", err) -> calls next().
 *    - Standard Headers: 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After'.
 *    - 429 Response: { error: "Too many requests. Please try again later." }
 */
const crypto = require('crypto');
const Redis = require('ioredis');
// ============================================================================
// 1. REDIS CLIENT INITIALIZATION
// ============================================================================
const REDIS_CONNECTION_URL = process.env.REDIS_URL;
let redis = null;
if (REDIS_CONNECTION_URL) {
    redis = new Redis(REDIS_CONNECTION_URL, {
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        connectTimeout: 2000,
        lazyConnect: true,
        retryStrategy(times) {
            // Exponential backoff capped at 3 seconds
            return Math.min(times * 200, 3000);
        },
    });
    let lastLogTime = 0;
    // Suppress unhandled error crashes; fail-open handles runtime outages gracefully
    redis.on('error', (err) => {
        const now = Date.now();
        // Throttle error logs to once every 30 seconds to prevent console flooding
        if (now - lastLogTime > 30000) {
            lastLogTime = now;
            if (process.env.NODE_ENV !== 'production') {
                console.warn('[RateLimiter:Redis] Offline or connection warning (Failing-Open safely):', err.message);
            }
        }
    });
    redis.connect().catch(() => { });
    redis.on('connect', () => {
        console.log('[RateLimiter:Redis] Connected successfully to Redis.');
    });
}
// ============================================================================
// 2. ATOMIC REDIS LUA TOKEN BUCKET SCRIPT
// ============================================================================
/**
 * Atomic Token Bucket Lua Script
 *
 * Keys:
 *   KEYS[1]: Redis hash key (e.g., "rl:tier:user_123" or "rl:auth:guest_abc")
 *
 * Arguments:
 *   ARGV[1]: Action ('consume' | 'check' | 'decrement')
 *   ARGV[2]: Capacity (maximum tokens in bucket)
 *   ARGV[3]: Refill Rate (tokens per second)
 *   ARGV[4]: Current timestamp in seconds (floating-point epoch)
 *   ARGV[5]: Cost (tokens to consume, default 1)
 *   ARGV[6]: Key TTL in seconds (for automatic cleanup)
 *
 * Returns:
 *   [allowed (1 or 0), remaining_tokens, retry_after_seconds, capacity]
 */
const TOKEN_BUCKET_LUA = `
local key = KEYS[1]
local action = ARGV[1]
local capacity = tonumber(ARGV[2])
local refill_rate = tonumber(ARGV[3])
local now = tonumber(ARGV[4])
local cost = tonumber(ARGV[5]) or 1
local ttl = tonumber(ARGV[6]) or 120

-- Retrieve bucket state: [tokens, last_refill]
local data = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens = tonumber(data[1])
local last_refill = tonumber(data[2])

if not tokens or not last_refill then
    tokens = capacity
    last_refill = now
else
    local elapsed = math.max(0, now - last_refill)
    local refilled = elapsed * refill_rate
    tokens = math.min(capacity, tokens + refilled)
    last_refill = now
end

local allowed = 1
local retry_after = 0

if action == 'check' then
    -- Used for auth endpoints: check if tokens are available WITHOUT consuming yet
    if tokens < cost then
        allowed = 0
        local needed = cost - tokens
        retry_after = math.ceil(needed / refill_rate)
    end
elseif action == 'consume' then
    -- Used for standard routes & inventory paths: atomically decrement if available
    if tokens >= cost then
        tokens = tokens - cost
        allowed = 1
    else
        allowed = 0
        local needed = cost - tokens
        retry_after = math.ceil(needed / refill_rate)
    end
elseif action == 'decrement' then
    -- Used by response interceptor: deduct 1 token following a 4xx error
    tokens = math.max(0, tokens - cost)
    allowed = 1
end

-- Persist updated bucket state with sliding TTL
redis.call('HMSET', key, 'tokens', tokens, 'last_refill', last_refill)
redis.call('EXPIRE', key, ttl)

local remaining = math.floor(math.max(0, tokens))
return { allowed, remaining, retry_after, capacity }
`;
// Register custom atomic command on ioredis client if Redis is active
if (redis) {
    redis.defineCommand('rateLimitBucket', {
        numberOfKeys: 1,
        lua: TOKEN_BUCKET_LUA,
    });
}
// ============================================================================
// 3. TIERED LIMITS & ROUTE OVERRIDES CONFIGURATION
// ============================================================================
/**
 * Marketplace Tier Definitions:
 * Rate is specified in tokens/minute; converted to tokens/second for high-precision refill.
 */
const MARKETPLACE_TIERS = {
    guest: {
        capacity: 60,
        tokensPerMin: 60,
        refillRate: 60 / 60, // 1 token / sec
        ttl: 120, // 2 minutes
        description: 'Anonymous browsing of fleets',
    },
    customer: {
        capacity: 200,
        tokensPerMin: 200,
        refillRate: 200 / 60, // 3.333 tokens / sec
        ttl: 120,
        description: 'Logged-in renters',
    },
    dealer: {
        capacity: 1000,
        tokensPerMin: 1000,
        refillRate: 1000 / 60, // 16.667 tokens / sec
        ttl: 120,
        description: 'Vehicle rental fleet management/dashboards',
    },
};
/**
 * High-Risk Isolated Route Definitions
 */
const ROUTE_RULES = {
    auth: {
        capacity: 5,
        tokensPerMin: 5,
        refillRate: 5 / 60, // 0.0833 tokens / sec
        ttl: 180, // 3 minutes retention
        interceptionOnly: true, // Only decrement on 4xx response
    },
    inventoryBooking: {
        capacity: 10,
        tokensPerMin: 10,
        refillRate: 10 / 60, // 0.1667 tokens / sec
        ttl: 120,
        interceptionOnly: false, // Immediate atomic consumption
    },
};
// ============================================================================
// 4. CLIENT IDENTIFICATION HELPER
// ============================================================================
/**
 * Resolve client identification with strict priority:
 * 1. High Priority: req.user.id / req.user.role (or upstream auth middleware properties)
 * 2. Secondary: Decodes Bearer JWT payload if available
 * 3. Fallback (Guests): Cryptographic SHA-256 hash of IP + User-Agent
 */
function resolveClientIdentity(req) {
    var _a;
    // 1. Check req.user from upstream Passport or custom Auth Middleware
    if (req.user && (req.user.id || req.user._id)) {
        const rawRole = (req.user.role || (req.user.isDealer ? 'dealer' : 'customer')).toLowerCase();
        const role = rawRole === 'dealer' ? 'dealer' : 'customer';
        return {
            id: String(req.user.id || req.user._id),
            role,
            tier: role,
            isAuth: true,
        };
    }
    // Check req.userId / req.userEmail attached by custom handlers
    if (req.userId) {
        const role = (req.userRole === 'dealer' || req.isDealer) ? 'dealer' : 'customer';
        return {
            id: String(req.userId),
            role,
            tier: role,
            isAuth: true,
        };
    }
    // 2. Decode Bearer token if present (supports rate limiting before route-level auth handlers)
    const authHeader = req.headers && req.headers.authorization;
    if (authHeader && typeof authHeader === 'string') {
        const parts = authHeader.split(' ');
        if (parts.length === 2 && /^Bearer$/i.test(parts[0])) {
            try {
                const jwt = require('jsonwebtoken');
                const secret = (process.env.JWT_SECRET || '').trim();
                if (!secret && process.env.NODE_ENV === 'production') {
                    return { id: null, role: 'guest', tier: 'guest', isAuth: false };
                }
                const decoded = jwt.verify(parts[1], secret || 'afterbrakes-local-dev-secret-do-not-use-in-prod');
                if (decoded && (decoded.id || decoded.userId)) {
                    const rawRole = (decoded.role || (decoded.isDealer ? 'dealer' : 'customer')).toLowerCase();
                    const role = rawRole === 'dealer' ? 'dealer' : 'customer';
                    return {
                        id: String(decoded.id || decoded.userId),
                        role,
                        tier: role,
                        isAuth: true,
                    };
                }
            }
            catch (_b) {
                // Token invalid or expired — fall through to guest identification
            }
        }
    }
    // 3. Fallback for Guests: Cryptographic SHA-256 of IP + User-Agent
    const rawIp = req.ip ||
        (req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : '') ||
        ((_a = req.socket) === null || _a === void 0 ? void 0 : _a.remoteAddress) ||
        '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'unknown-ua';
    const guestHash = crypto.createHash('sha256').update(`${rawIp}::${userAgent}`).digest('hex').substring(0, 24);
    return {
        id: `guest_${guestHash}`,
        role: 'guest',
        tier: 'guest',
        isAuth: false,
    };
}
// ============================================================================
// 5. ROUTE MATCHER HELPERS
// ============================================================================
/**
 * Matches high-risk authentication paths:
 * /api/auth/login, /api/auth/verify-otp (plus send-otp for complete auth protection)
 */
function isAuthPath(req) {
    const url = (req.originalUrl || req.url || '').toLowerCase();
    return (url.includes('/api/auth/login') ||
        url.includes('/api/auth/verify-otp') ||
        url.includes('/api/auth/send-otp'));
}
/**
 * Matches high-risk inventory locking & booking creation/payment paths:
 * /api/bookings, /api/payments
 */
function isInventoryBookingPath(req) {
    const url = (req.originalUrl || req.url || '').toLowerCase();
    return (url.includes('/api/bookings') ||
        url.includes('/api/dealer/bookings') ||
        (url.includes('/api/pooling/rides/') && url.includes('/book')) ||
        url.includes('/api/payments'));
}
// ============================================================================
// 6. MAIN PRODUCTION RATE-LIMITING MIDDLEWARE
// ============================================================================
/**
 * Initialized Express Rate-Limiting Middleware Function
 */
function rateLimiter(req, res, next) {
    // If Redis is not connected / ready, cleanly allow request without spamming logs
    if (!redis || redis.status !== 'ready') {
        return next();
    }
    // Fail-Open Wrapper: If any component throws, call next() immediately
    try {
        const client = resolveClientIdentity(req);
        const nowSec = Date.now() / 1000;
        // ------------------------------------------------------------------------
        // CASE A: HIGH-RISK AUTH PATHS (/api/auth/login, /api/auth/verify-otp)
        // Rule: 5 requests/min. Check capacity on entry; ONLY decrement on 4xx exit.
        // ------------------------------------------------------------------------
        if (isAuthPath(req)) {
            const config = ROUTE_RULES.auth;
            const bucketKey = `ratelimit:auth:${client.id}`;
            // Execute Redis Lua in 'check' mode (does NOT deduct tokens yet)
            redis.rateLimitBucket(bucketKey, 'check', config.capacity, config.refillRate, nowSec, 1, config.ttl, (err, result) => {
                if (err) {
                    console.error('Rate Limiter Failed-Open:', err);
                    return next();
                }
                const [allowed, remaining, retryAfter, capacity] = result;
                // Always attach standard compliance headers
                res.setHeader('X-RateLimit-Limit', capacity);
                res.setHeader('X-RateLimit-Remaining', remaining);
                // If bucket is depleted, block with 429
                if (!allowed) {
                    res.setHeader('Retry-After', retryAfter || 60);
                    return res.status(429).json({
                        error: 'Too many requests. Please try again later.',
                    });
                }
                // Response-based interception: ONLY decrement bucket if response is a 4xx error
                res.on('finish', () => {
                    if (res.statusCode >= 400 && res.statusCode < 500) {
                        const finishNowSec = Date.now() / 1000;
                        redis.rateLimitBucket(bucketKey, 'decrement', config.capacity, config.refillRate, finishNowSec, 1, config.ttl, (decErr) => {
                            if (decErr) {
                                console.error('Rate Limiter Response Interception Decrement Error:', decErr);
                            }
                        });
                    }
                });
                return next();
            });
            return;
        }
        // ------------------------------------------------------------------------
        // CASE B: INVENTORY & BOOKING PATHS (/api/bookings, /api/payments)
        // Rule: 10 requests/min hard limit to prevent inventory locking & card testing.
        // ------------------------------------------------------------------------
        if (isInventoryBookingPath(req)) {
            const config = ROUTE_RULES.inventoryBooking;
            const bucketKey = `ratelimit:inventory:${client.id}`;
            // Execute Redis Lua in 'consume' mode (immediate deduction)
            redis.rateLimitBucket(bucketKey, 'consume', config.capacity, config.refillRate, nowSec, 1, config.ttl, (err, result) => {
                if (err) {
                    console.error('Rate Limiter Failed-Open:', err);
                    return next();
                }
                const [allowed, remaining, retryAfter, capacity] = result;
                res.setHeader('X-RateLimit-Limit', capacity);
                res.setHeader('X-RateLimit-Remaining', remaining);
                if (!allowed) {
                    res.setHeader('Retry-After', retryAfter || 60);
                    return res.status(429).json({
                        error: 'Too many requests. Please try again later.',
                    });
                }
                return next();
            });
            return;
        }
        // ------------------------------------------------------------------------
        // CASE C: VEHICLE MARKETPLACE TIERED LIMITS
        // Rule: Guest (60/min), Customer (200/min), Dealer (1000/min).
        // ------------------------------------------------------------------------
        const tierConfig = MARKETPLACE_TIERS[client.tier] || MARKETPLACE_TIERS.guest;
        const bucketKey = `ratelimit:tier:${client.tier}:${client.id}`;
        // Execute Redis Lua in 'consume' mode
        redis.rateLimitBucket(bucketKey, 'consume', tierConfig.capacity, tierConfig.refillRate, nowSec, 1, tierConfig.ttl, (err, result) => {
            if (err) {
                console.error('Rate Limiter Failed-Open:', err);
                return next();
            }
            const [allowed, remaining, retryAfter, capacity] = result;
            res.setHeader('X-RateLimit-Limit', capacity);
            res.setHeader('X-RateLimit-Remaining', remaining);
            if (!allowed) {
                res.setHeader('Retry-After', retryAfter || 60);
                return res.status(429).json({
                    error: 'Too many requests. Please try again later.',
                });
            }
            return next();
        });
    }
    catch (err) {
        // Top-level Fail-Open safety net: never break user rentals
        console.error('Rate Limiter Failed-Open:', err);
        return next();
    }
}
// ============================================================================
// 7. EXPORTS & INITIALIZATION COMPATIBILITY
// ============================================================================
// Export initialized middleware function supporting CommonJS & ES Module imports
module.exports = rateLimiter;
module.exports.default = rateLimiter;
module.exports.redis = redis;
module.exports.MARKETPLACE_TIERS = MARKETPLACE_TIERS;
module.exports.ROUTE_RULES = ROUTE_RULES;
