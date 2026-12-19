package com.stockflow.common.cache;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Gọi trước các API của trang chủ ngay khi khởi động để khách đầu tiên sau deploy không phải chờ JVM và database.
 * Gọi qua HTTP để làm nóng cả Tomcat, bộ lọc bảo mật và JSON, với đúng tham số mà giao diện dùng.
 */
@Component
public class StorefrontWarmup {

    private static final Logger log = LoggerFactory.getLogger(StorefrontWarmup.class);
    static final List<String> PATHS = List.of(
            "/api/v1/categories",
            "/api/v1/brands",
            "/api/v1/storefront/branches",
            "/api/v1/storefront/bestsellers?limit=4",
            "/api/v1/products?page=0&size=8&sort=id%2Casc&status=ACTIVE&grouped=true",
            "/api/v1/products/specification-options",
            "/api/v1/storefront/locations");

    private final boolean enabled;

    public StorefrontWarmup(@Value("${app.catalog-cache.enabled:true}") boolean enabled) {
        this.enabled = enabled;
    }

    @EventListener
    public void onReady(ApplicationReadyEvent event) {
        if (!enabled || !(event.getApplicationContext() instanceof ServletWebServerApplicationContext context)
                || context.getWebServer() == null) return;
        int port = context.getWebServer().getPort();
        Thread thread = new Thread(() -> warm("http://127.0.0.1:" + port), "storefront-warmup");
        thread.setDaemon(true);
        thread.start();
    }

    private void warm(String baseUrl) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        long started = System.nanoTime();
        for (String path : PATHS) {
            try {
                http.send(HttpRequest.newBuilder(URI.create(baseUrl + path)).timeout(Duration.ofSeconds(30)).build(),
                        HttpResponse.BodyHandlers.discarding());
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception exception) {
                log.warn("[WARMUP] {} lỗi: {}", path, exception.getMessage());
            }
        }
        log.info("[WARMUP] Đã nạp sẵn dữ liệu trang chủ trong {} ms.", (System.nanoTime() - started) / 1_000_000);
    }
}
