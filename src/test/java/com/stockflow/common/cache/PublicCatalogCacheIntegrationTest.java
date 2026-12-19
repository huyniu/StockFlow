package com.stockflow.common.cache;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.stockflow.catalog.domain.Category;
import com.stockflow.catalog.dto.UpdateCategoryRequest;
import com.stockflow.catalog.repository.CategoryRepository;
import com.stockflow.catalog.service.CategoryService;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** Cache không được che thay đổi của ADMIN và không lưu lỗi hoặc dữ liệu đọc trước lúc xóa. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:catalogcache;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "app.catalog-cache.enabled=true"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PublicCatalogCacheIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired CategoryService service;
    @Autowired CategoryRepository categories;
    @Autowired JdbcTemplate jdbc;

    @Test
    void serviceWriteIsVisibleOnTheNextReadWhileReadsAreServedFromMemory() throws Exception {
        Category category = categories.save(new Category("Cache gốc", "cache-goc", null));
        service.updateCategory(category.getId(), new UpdateCategoryRequest("Cache một", "cache-goc"));
        String name = "$[?(@.id == " + category.getId() + ")].name";
        mvc.perform(get("/api/v1/categories")).andExpect(jsonPath(name).value("Cache một"));

        // SQL trực tiếp không qua service: vẫn thấy bản nhớ, chứng minh lượt đọc không chạm database.
        jdbc.update("UPDATE categories SET name = 'SQL' WHERE id = ?", category.getId());
        mvc.perform(get("/api/v1/categories")).andExpect(jsonPath(name).value("Cache một"));

        service.updateCategory(category.getId(), new UpdateCategoryRequest("Cache hai", "cache-goc"));
        mvc.perform(get("/api/v1/categories")).andExpect(jsonPath(name).value("Cache hai"));
    }

    @Test
    void staticFilesMayBeStoredButAreAlwaysRevalidated() throws Exception {
        var response = mvc.perform(get("/app.js")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-cache")).andReturn().getResponse();
        mvc.perform(get("/app.js").header("If-Modified-Since", response.getHeader("Last-Modified")))
                .andExpect(status().isNotModified());
        mvc.perform(get("/api/v1/categories")).andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void readStartedBeforeClearDoesNotStoreOldValue() {
        PublicCatalogCache cache = new PublicCatalogCache(true, 60_000);
        cache.get("k", () -> {
            cache.clear();
            return "cũ";
        });
        assertThat(cache.get("k", () -> "mới")).isEqualTo("mới");
        cache.destroy();
    }

    @Test
    void failuresAreNotStoredAndStaleValuesRefreshInBackground() throws Exception {
        PublicCatalogCache cache = new PublicCatalogCache(true, 0);
        assertThatThrownBy(() -> cache.get("k", () -> { throw new IllegalStateException("lỗi"); }))
                .isInstanceOf(IllegalStateException.class);
        AtomicInteger version = new AtomicInteger();
        assertThat(cache.get("k", version::incrementAndGet)).isEqualTo(1);
        assertThat(cache.get("k", version::incrementAndGet)).isEqualTo(1);
        long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        while (cache.get("k", version::incrementAndGet) == 1 && System.nanoTime() < deadline) Thread.sleep(10);
        assertThat(cache.get("k", version::incrementAndGet)).isGreaterThan(1);
        cache.destroy();
    }
}
