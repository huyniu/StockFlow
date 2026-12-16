package com.stockflow.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

/** Giới hạn theo IP và toàn hệ thống mở lại sau một phút, đo bằng đồng hồ giả để không phải chờ thật. */
class AiChatRateLimiterTest {

    private static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-12-17T00:00:00Z");
        void advance(Duration duration) { now = now.plus(duration); }
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    @Test
    void perClientLimitResetsAfterOneMinute() {
        MutableClock clock = new MutableClock();
        AiChatRateLimiter limiter = new AiChatRateLimiter(clock);
        for (int request = 0; request < AiChatRateLimiter.PER_CLIENT_PER_MINUTE; request++) {
            assertThat(limiter.tryAcquire("203.0.113.5")).isTrue();
        }
        assertThat(limiter.tryAcquire("203.0.113.5")).isFalse();
        // IP khác vẫn được hỏi khi chưa chạm giới hạn toàn hệ thống.
        assertThat(limiter.tryAcquire("203.0.113.6")).isTrue();
        clock.advance(Duration.ofSeconds(61));
        assertThat(limiter.tryAcquire("203.0.113.5")).isTrue();
    }

    @Test
    void globalLimitCapsManyClients() {
        AiChatRateLimiter limiter = new AiChatRateLimiter(new MutableClock());
        for (int request = 0; request < AiChatRateLimiter.GLOBAL_PER_MINUTE; request++) {
            assertThat(limiter.tryAcquire("198.51.100." + request)).isTrue();
        }
        assertThat(limiter.tryAcquire("198.51.100.250")).isFalse();
    }

    @Test
    void rejectedRequestsDoNotConsumeQuota() {
        MutableClock clock = new MutableClock();
        AiChatRateLimiter limiter = new AiChatRateLimiter(clock);
        for (int request = 0; request < AiChatRateLimiter.PER_CLIENT_PER_MINUTE; request++) limiter.tryAcquire("a");
        for (int request = 0; request < 20; request++) assertThat(limiter.tryAcquire("a")).isFalse();
        // 10 lượt của "a" + 1 lượt của "b": lượt bị từ chối không làm đầy giới hạn toàn hệ thống.
        assertThat(limiter.tryAcquire("b")).isTrue();
    }
}
