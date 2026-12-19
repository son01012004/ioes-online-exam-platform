package com.dao.analyticsservice.answeroverlap;

import com.dao.analyticsservice.dto.response.AnswerOverlapResponse;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class AnswerOverlapCache {

    public record Result(AnswerOverlapResponse response, boolean hit) {
    }

    record Entry(long expiresAtNanos, AnswerOverlapResponse response) {
    }

    static final int MAX_ENTRIES = 64;
    static final Duration TTL = Duration.ofSeconds(60);

    private final ConcurrentHashMap<String, Entry> entries = new ConcurrentHashMap<>();
    private final AtomicInteger size = new AtomicInteger();

    public static String key(java.util.UUID examId, int minShared, int limit) {
        return "answer_overlap:" + examId + ":" + minShared + ":" + limit;
    }

    public Result getOrCompute(String key, java.util.function.Supplier<AnswerOverlapResponse> loader) {
        long now = System.nanoTime();
        Entry current = entries.get(key);
        if (current != null && current.expiresAtNanos() > now) {
            return new Result(current.response(), true);
        }
        if (current != null && entries.remove(key, current)) {
            size.decrementAndGet();
        }

        while (true) {
            AnswerOverlapResponse value = Objects.requireNonNull(loader.get(), "loader returned null");
            Entry candidate = new Entry(System.nanoTime() + TTL.toNanos(), value);
            Entry previous = entries.putIfAbsent(key, candidate);
            if (previous == null) {
                size.incrementAndGet();
                if (size.get() > MAX_ENTRIES) {
                    evictExpired(candidate);
                }
                return new Result(value, false);
            }
            if (previous.expiresAtNanos() > System.nanoTime()) {
                return new Result(previous.response(), true);
            }
            if (entries.remove(key, previous)) {
                size.decrementAndGet();
            }
        }
    }

    private void evictExpired(Entry justInserted) {
        long now = System.nanoTime();
        if (size.get() <= MAX_ENTRIES) {
            return;
        }
        entries.forEach((key, entry) -> {
            if (entry.expiresAtNanos() <= now && entries.remove(key, entry)) {
                size.decrementAndGet();
            }
        });
        while (size.get() > MAX_ENTRIES) {
            String oldestKey = null;
            long oldestExpiry = Long.MAX_VALUE;
            for (var item : entries.entrySet()) {
                if (item.getValue() != justInserted && item.getValue().expiresAtNanos() < oldestExpiry) {
                    oldestExpiry = item.getValue().expiresAtNanos();
                    oldestKey = item.getKey();
                }
            }
            if (oldestKey == null) {
                break;
            }
            Entry removed = entries.remove(oldestKey);
            if (removed == null) {
                continue;
            }
            size.decrementAndGet();
        }
    }

    public void invalidatePrefix(String keyPrefix) {
        entries.forEach((key, entry) -> {
            if (key.startsWith(keyPrefix) && entries.remove(key, entry)) {
                size.decrementAndGet();
            }
        });
    }

    public int size() {
        return size.get();
    }
}
