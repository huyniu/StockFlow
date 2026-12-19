package com.stockflow.common.cache;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Gọi trước các API của trang chủ, rồi từng danh mục và sản phẩm đầu kệ, ngay khi khởi động để khách đầu tiên sau deploy không phải chờ JVM và database.
 * Gọi qua HTTP để làm nóng cả Tomcat, bộ lọc bảo mật và JSON, với đúng tham số mà giao diện dùng.
 */
@Component
public class StorefrontWarmup {

    private static final Logger log = LoggerFactory.getLogger(StorefrontWarmup.class);
    private static final String SHELF = "/api/v1/products?page=0&size=8&sort=id%2Casc&status=ACTIVE&grouped=true";
    private static final int MAX_FOLLOW_UPS = 40;
    static final List<String> PATHS = List.of(
            "/api/v1/categories",
            "/api/v1/brands",
            "/api/v1/storefront/branches",
            "/api/v1/storefront/bestsellers?limit=4",
            SHELF,
            "/api/v1/products/specification-options",
            "/api/v1/storefront/locations");

    private final ObjectMapper json;
    private final boolean enabled;

    public StorefrontWarmup(ObjectMapper json, @Value("${app.catalog-cache.enabled:true}") boolean enabled) {
        this.json = json;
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
        Set<String> followUps = new LinkedHashSet<>();
        try {
            for (String path : PATHS) {
                JsonNode body = call(http, baseUrl + path);
                if (path.equals("/api/v1/categories")) {
                    body.forEach(category -> {
                        if (category.path("has_products").asBoolean()) {
                            followUps.add(SHELF + "&categoryId=" + category.path("id").asLong());
                        }
                    });
                } else if (path.equals(SHELF)) {
                    body.path("content").forEach(product -> followUps.add("/api/v1/products/" + product.path("id").asLong()));
                }
            }
            log.info("[WARMUP] Đã nạp sẵn dữ liệu trang chủ trong {} ms.", (System.nanoTime() - started) / 1_000_000);
            // Lần lượt từng request để không giành CPU và kết nối database với khách thật.
            for (String path : followUps.stream().limit(MAX_FOLLOW_UPS).toList()) call(http, baseUrl + path);
            log.info("[WARMUP] Đã nạp thêm {} danh mục và sản phẩm.", Math.min(followUps.size(), MAX_FOLLOW_UPS));
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }

    /** Lỗi một đường dẫn không chặn các đường dẫn sau; khi đó khách chỉ phải chờ database như bình thường. */
    private JsonNode call(HttpClient http, String url) throws InterruptedException {
        try {
            var request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(30)).build();
            return json.readTree(http.send(request, HttpResponse.BodyHandlers.ofByteArray()).body());
        } catch (IOException exception) {
            log.warn("[WARMUP] {} lỗi: {}", url, exception.getMessage());
            return json.missingNode();
        }
    }
}
