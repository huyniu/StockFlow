package com.stockflow;

import org.springframework.boot.SpringApplication;

/**
 * Chạy toàn bộ StockFlow trên máy mà không cần Docker hay PostgreSQL: H2 trong bộ nhớ, migration H2 của test,
 * catalog và tồn kho demo, cùng ba tài khoản vận hành chỉ dùng local (xem LocalDemoAccounts).
 * Nằm trong src/test nên không bao giờ được đóng gói vào JAR deploy.
 *
 * <pre>./mvnw spring-boot:test-run -Dspring-boot.run.main-class=com.stockflow.LocalDemoApplication</pre>
 */
public final class LocalDemoApplication {

    private LocalDemoApplication() {
    }

    public static void main(String[] args) {
        SpringApplication application = new SpringApplication(StockflowApplication.class);
        // test: H2 + migration H2 + secret test; demo: kho, danh mục, sản phẩm mẫu; local-demo: cổng và tài khoản vận hành.
        application.setAdditionalProfiles("test", "demo", "local-demo");
        application.run(args);
    }
}
