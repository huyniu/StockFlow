package com.stockflow.ai.service;

import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Giới hạn lượt gọi chatbot trong mỗi tiến trình để bảo vệ hạn mức API key Gemini.
 * Hai lớp: theo IP chặn một người gọi liên tục; toàn hệ thống chặn nhiều IP cùng gọi,
 * và vẫn có tác dụng khi chưa cấu hình proxy tin cậy (mọi khách dùng chung IP của proxy).
 */
@Component
public class AiChatRateLimiter {
    static final int PER_CLIENT_PER_MINUTE = 10;
    static final int GLOBAL_PER_MINUTE = 60;
    private static final long WINDOW_MS = 60_000;
    private static final int MAX_KEYS = 8192;
    private static final String GLOBAL_KEY = "global";
    private final Clock clock;
    private final Map<String, Window> windows = new HashMap<>();

    public AiChatRateLimiter() { this(Clock.systemUTC()); }
    AiChatRateLimiter(Clock clock) { this.clock = clock; }

    /** Trả false khi đã vượt giới hạn; lượt bị từ chối không được tính thêm. */
    public synchronized boolean tryAcquire(String clientIp) {
        long now = clock.millis();
        Window global = window(GLOBAL_KEY, now);
        Window client = window("ip:" + clientIp, now);
        if (global == null || client == null) return false;
        if (global.requests >= GLOBAL_PER_MINUTE || client.requests >= PER_CLIENT_PER_MINUTE) return false;
        global.requests++;
        client.requests++;
        return true;
    }

    private Window window(String key, long now) {
        Window window = windows.get(key);
        if (window == null || now >= window.expiresAt) {
            if (windows.size() >= MAX_KEYS) {
                windows.entrySet().removeIf(entry -> now >= entry.getValue().expiresAt);
                if (windows.size() >= MAX_KEYS) return null;
            }
            window = new Window(now + WINDOW_MS);
            windows.put(key, window);
        }
        return window;
    }

    private static class Window {
        private final long expiresAt;
        private int requests;
        Window(long expiresAt) { this.expiresAt = expiresAt; }
    }
}
