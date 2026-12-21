package com.stockflow.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.time.Duration;

/**
 * Ảnh đầu trang được giữ 30 ngày trên máy khách, không hỏi lại máy chủ mỗi lần mở trang.
 * Đổi nội dung ảnh thì phải đổi tên file; các file giao diện khác vẫn dùng no-cache trong application.yml.
 */
@Configuration
public class HeroImageCacheConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/assets/hero/**")
                .addResourceLocations("classpath:/static/assets/hero/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic());
    }
}
