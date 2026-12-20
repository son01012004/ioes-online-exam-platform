package com.dao.analyticsservice.answeroverlap;

import com.dao.analyticsservice.dto.response.AnswerOverlapResponse;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AnswerOverlapCacheTest {

    @Test
    void firstCallMissSecondCallHitWithIdenticalResponse() {
        AnswerOverlapCache cache = new AnswerOverlapCache();
        UUID examId = UUID.randomUUID();
        String key = AnswerOverlapCache.key(examId, 3, 20);
        AnswerOverlapResponse payload = AnswerOverlapResponse.builder()
                .examId(examId).totalSubmissions(2).pairs(List.of()).build();
        AtomicInteger loaderCalls = new AtomicInteger();

        AnswerOverlapCache.Result first = cache.getOrCompute(key, () -> {
            loaderCalls.incrementAndGet();
            return payload;
        });
        AnswerOverlapCache.Result second = cache.getOrCompute(key, () -> {
            loaderCalls.incrementAndGet();
            throw new AssertionError("loader must not run on cache hit");
        });

        assertFalse(first.hit());
        assertTrue(second.hit());
        assertEquals(1, loaderCalls.get());
        assertSame(payload, first.response());
        assertSame(first.response(), second.response());
        assertEquals("answer_overlap:" + examId + ":3:20", key);
    }

    @Test
    void cacheIsBoundedAndInvalidationRemovesExamEntries() {
        AnswerOverlapCache cache = new AnswerOverlapCache();
        UUID examId = UUID.randomUUID();
        for (int i = 0; i < AnswerOverlapCache.MAX_ENTRIES + 5; i++) {
            String key = AnswerOverlapCache.key(examId, 3, i + 1);
            cache.getOrCompute(key, () -> AnswerOverlapResponse.builder().examId(examId).build());
        }
        assertTrue(cache.size() <= AnswerOverlapCache.MAX_ENTRIES);
        assertTrue(cache.size() > 0);

        cache.invalidatePrefix("answer_overlap:" + examId + ":");
        assertEquals(0, cache.size());
    }

    @Test
    void fallsBackToInMemoryWhenRedisIsUnavailable() {
        AnswerOverlapCache local = new AnswerOverlapCache();
        AnswerOverlapRedisCache cache = new AnswerOverlapRedisCache(local, null, true, 60,
                new com.fasterxml.jackson.databind.ObjectMapper());
        UUID examId = UUID.randomUUID();
        String key = AnswerOverlapRedisCache.key(examId, 3, 20);
        AnswerOverlapResponse payload = AnswerOverlapResponse.builder()
                .examId(examId).totalSubmissions(2).pairs(List.of()).build();
        AtomicInteger loaderCalls = new AtomicInteger();

        AnswerOverlapCache.Result first = cache.getOrCompute(key, () -> {
            loaderCalls.incrementAndGet();
            return payload;
        });
        AnswerOverlapCache.Result second = cache.getOrCompute(key, () -> {
            loaderCalls.incrementAndGet();
            throw new AssertionError("loader must not run on fallback cache hit");
        });

        assertFalse(first.hit());
        assertTrue(second.hit());
        assertEquals(1, loaderCalls.get());
        assertEquals("analytics:answer_overlap:" + examId + ":3:20", key);
        assertEquals(1, local.size());
    }
}
