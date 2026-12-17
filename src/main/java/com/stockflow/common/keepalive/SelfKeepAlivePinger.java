package com.stockflow.common.keepalive;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Gọi /api/v1/health qua URL công khai để Render Free không tắt server khi vắng khách.
 * Request đi ra internet rồi quay lại qua proxy của Render nên được tính là có truy cập;
 * gọi localhost thì không có tác dụng. URL trống (local, test) thì không làm gì.
 */
@Component
public class SelfKeepAlivePinger {
    private static final Logger log = LoggerFactory.getLogger(SelfKeepAlivePinger.class);
    private static final String HEALTH_PATH = "/api/v1/health";

    private final URI healthUri;
    private final HttpClient http;

    @Autowired
    public SelfKeepAlivePinger(@Value("${app.keep-alive.base-url:}") String baseUrl) {
        this(baseUrl, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build());
    }

    SelfKeepAlivePinger(String baseUrl, HttpClient http) {
        this.healthUri = healthUri(baseUrl);
        this.http = http;
        if (healthUri != null) log.info("[KEEP-ALIVE] Tự ping {} theo chu kỳ.", healthUri);
    }

    /** Chỉ nhận http/https và bỏ dấu / cuối để không tạo đường dẫn //api. */
    static URI healthUri(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) return null;
        String base = baseUrl.strip().replaceAll("/+$", "");
        if (!base.startsWith("https://") && !base.startsWith("http://")) {
            log.warn("[KEEP-ALIVE] Bỏ qua URL không hợp lệ: {}", base);
            return null;
        }
        return URI.create(base + HEALTH_PATH);
    }

    boolean enabled() {
        return healthUri != null;
    }

    /** Trả true khi server phản hồi 2xx; lỗi mạng chỉ ghi cảnh báo, lần sau thử lại. */
    @Scheduled(fixedDelayString = "${app.keep-alive.interval-ms:600000}", initialDelay = 60_000)
    public boolean ping() {
        if (healthUri == null) return false;
        try {
            HttpRequest request = HttpRequest.newBuilder(healthUri).timeout(Duration.ofSeconds(30)).GET().build();
            int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status / 100 == 2) return true;
            log.warn("[KEEP-ALIVE] {} trả HTTP {}.", healthUri, status);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        } catch (Exception exception) {
            log.warn("[KEEP-ALIVE] Không gọi được {}: {}", healthUri, exception.getMessage());
        }
        return false;
    }
}
