package com.stockflow.common.keepalive;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

/** Ping đúng /api/v1/health khi có URL; không gửi request nào khi chạy local hoặc test. */
class SelfKeepAlivePingerTest {

    @Test
    void blankOrInvalidUrlDisablesPing() {
        assertThat(new SelfKeepAlivePinger("", HttpClient.newHttpClient()).ping()).isFalse();
        assertThat(new SelfKeepAlivePinger(null, HttpClient.newHttpClient()).enabled()).isFalse();
        assertThat(new SelfKeepAlivePinger("ftp://example.com", HttpClient.newHttpClient()).enabled()).isFalse();
    }

    @Test
    void trailingSlashIsNormalised() {
        assertThat(SelfKeepAlivePinger.healthUri("https://stockflow.example.com/").toString())
                .isEqualTo("https://stockflow.example.com/api/v1/health");
    }

    @Test
    void pingsHealthEndpointAndReportsStatus() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        AtomicReference<String> path = new AtomicReference<>();
        AtomicInteger status = new AtomicInteger(200);
        server.createContext("/", exchange -> {
            path.set(exchange.getRequestURI().getPath());
            exchange.sendResponseHeaders(status.get(), -1);
            exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            SelfKeepAlivePinger pinger = new SelfKeepAlivePinger(base, HttpClient.newHttpClient());
            assertThat(pinger.ping()).isTrue();
            assertThat(path.get()).isEqualTo("/api/v1/health");
            status.set(503);
            assertThat(pinger.ping()).isFalse();
        } finally {
            server.stop(0);
        }
    }

    @Test
    void unreachableServerDoesNotThrow() {
        // Cổng 9 (discard) gần như luôn đóng; lỗi kết nối chỉ được ghi log, tác vụ định kỳ không dừng.
        assertThat(new SelfKeepAlivePinger("http://127.0.0.1:9", HttpClient.newHttpClient()).ping()).isFalse();
    }
}
