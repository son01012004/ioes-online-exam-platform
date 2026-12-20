package com.dao.analyticsservice.answeroverlap;

import com.dao.analyticsservice.dto.response.AnswerOverlapResponse;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import redis.clients.jedis.Jedis;
import redis.clients.jedis.JedisPool;
import redis.clients.jedis.JedisPoolConfig;
import redis.clients.jedis.exceptions.JedisException;

import java.time.Duration;
import java.util.Objects;

/**
 * Redis cache tiers above the existing 64-key in-memory cache. Any Redis or
 * serialization failure silently falls back to the local cache.
 */
@Component
public class AnswerOverlapRedisCache {

    static final String KEY_PREFIX = "analytics:answer_overlap:";

    private final AnswerOverlapCache localCache;
    private final ObjectMapper objectMapper;
    private final JedisPool pool;
    private final boolean enabled;
    private final int ttlSeconds;

    @Autowired
    public AnswerOverlapRedisCache(AnswerOverlapCache localCache) {
        this(localCache, createPool(), Boolean.parseBoolean(
                        System.getProperty("analytics.cache.redis.enabled", System.getenv().getOrDefault(
                                "ANALYTICS_CACHE_REDIS_ENABLED", "true"))),
                Integer.parseInt(System.getProperty("analytics.cache.redis.ttl-seconds", System.getenv().getOrDefault(
                        "ANALYTICS_CACHE_TTL_SECONDS", "60"))),
                new ObjectMapper().registerModule(new JavaTimeModule()));
    }

    public AnswerOverlapRedisCache(AnswerOverlapCache localCache, JedisPool pool, boolean enabled,
                            int ttlSeconds, ObjectMapper objectMapper) {
        this.localCache = localCache;
        this.pool = pool;
        this.enabled = enabled;
        this.ttlSeconds = ttlSeconds;
        this.objectMapper = objectMapper;
    }

    private static JedisPool createPool() {
        String host = System.getProperty("analytics.cache.redis.host", System.getenv().getOrDefault("REDIS_HOST", "localhost"));
        int port = Integer.parseInt(System.getProperty("analytics.cache.redis.port", System.getenv().getOrDefault("REDIS_PORT", "6379")));
        int timeoutMillis = Integer.parseInt(System.getProperty("analytics.cache.redis.timeout-ms",
                System.getenv().getOrDefault("ANALYTICS_CACHE_REDIS_TIMEOUT_MS", "200")));
        JedisPoolConfig config = new JedisPoolConfig();
        config.setMaxTotal(8);
        config.setMaxIdle(4);
        return new JedisPool(config, host, port, timeoutMillis);
    }

    public static String key(java.util.UUID examId, int minShared, int limit) {
        return KEY_PREFIX + examId + ":" + minShared + ":" + limit;
    }

    public AnswerOverlapCache.Result getOrCompute(String key,
                                                  java.util.function.Supplier<AnswerOverlapResponse> loader) {
        AnswerOverlapCache.Result local = localCache.getOrCompute(
                localKey(key), () -> readRedis(key).orElseGet(loader));
        if (!local.hit()) {
            writeRedis(key, local.response());
        }
        return local;
    }

    private String localKey(String redisKey) {
        return "answer_overlap:" + redisKey.substring(KEY_PREFIX.length());
    }

    private java.util.Optional<AnswerOverlapResponse> readRedis(String key) {
        if (!enabled || pool == null) {
            return java.util.Optional.empty();
        }
        try (Jedis jedis = pool.getResource()) {
            String value = jedis.get(key);
            if (value == null) {
                return java.util.Optional.empty();
            }
            AnswerOverlapResponse response = objectMapper.readValue(value, AnswerOverlapResponse.class);
            return java.util.Optional.ofNullable(response);
        } catch (JedisException | JsonProcessingException e) {
            return java.util.Optional.empty();
        }
    }

    private void writeRedis(String key, AnswerOverlapResponse value) {
        if (!enabled || pool == null || value == null) {
            return;
        }
        try (Jedis jedis = pool.getResource()) {
            jedis.setex(key, ttlSeconds, objectMapper.writeValueAsString(value));
        } catch (Exception e) {
            // Redis is optional; the in-memory cache already holds the value.
        }
    }

    public void invalidatePrefix(String keyPrefix) {
        localCache.invalidatePrefix(localKey(keyPrefix));
        if (!enabled || pool == null) {
            return;
        }
        try (Jedis jedis = pool.getResource()) {
            var keys = jedis.keys(keyPrefix + "*");
            if (!keys.isEmpty()) {
                jedis.del(keys.toArray(String[]::new));
            }
        } catch (RuntimeException e) {
            // Invalidation is best-effort; TTL bounds stale Redis entries.
        }
    }

    public void close() {
        if (pool != null) {
            pool.close();
        }
    }
}
