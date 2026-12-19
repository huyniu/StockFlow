package com.stockflow.common.cache;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionExecution;
import org.springframework.transaction.TransactionExecutionListener;

/**
 * Giữ trong bộ nhớ các DTO catalog công khai (không có tồn kho, giá vốn hay dữ liệu người dùng).
 *
 * <p>Transaction ghi của catalog, kho hoặc seed demo commit xong là xóa toàn bộ, trước khi API ghi trả response,
 * nên ADMIN sửa giá rồi tải lại luôn thấy giá mới. Ngoài ra dữ liệu quá {@code fresh-ms} vẫn được trả ngay và làm
 * mới ở nền: hạng bán chạy đổi theo đơn hàng có thể trễ một lượt xem. Giá khi đặt hàng luôn đọc từ database.
 *
 * <p>Cache nằm trong một tiến trình; chạy nhiều instance thì phải thay bằng cache dùng chung.
 */
@Component
public class PublicCatalogCache implements TransactionExecutionListener, DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(PublicCatalogCache.class);
    private static final int MAX_ENTRIES = 300;
    private static final List<String> WRITERS =
            List.of("com.stockflow.catalog.", "com.stockflow.warehouse.", "com.stockflow.demo.");

    private final boolean enabled;
    private final long freshNanos;
    private final Map<Object, Entry> entries = new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Object, Entry> eldest) {
            return size() > MAX_ENTRIES;
        }
    };
    private final Set<Object> refreshing = new HashSet<>();
    private final ExecutorService refresher = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "catalog-cache-refresh");
        thread.setDaemon(true);
        return thread;
    });
    // Tăng mỗi lần xóa; lượt đọc bắt đầu trước khi xóa không được ghi dữ liệu cũ trở lại.
    private long generation;

    private record Entry(Object value, long loadedAt) {
    }

    public PublicCatalogCache(
            @Value("${app.catalog-cache.enabled:true}") boolean enabled,
            @Value("${app.catalog-cache.fresh-ms:60000}") long freshMillis) {
        this.enabled = enabled;
        this.freshNanos = freshMillis * 1_000_000;
    }

    /** Khóa phải chứa mọi tham số ảnh hưởng kết quả. Lỗi của loader được ném ra và không lưu lại. */
    @SuppressWarnings("unchecked")
    public <T> T get(Object key, Supplier<T> loader) {
        if (!enabled) return loader.get();
        long startedGeneration;
        synchronized (entries) {
            Entry entry = entries.get(key);
            if (entry != null) {
                if (System.nanoTime() - entry.loadedAt() > freshNanos && refreshing.add(key)) {
                    refresher.execute(() -> refresh(key, loader));
                }
                return (T) entry.value();
            }
            startedGeneration = generation;
        }
        return load(key, loader, startedGeneration);
    }

    private void refresh(Object key, Supplier<?> loader) {
        try {
            long startedGeneration;
            synchronized (entries) {
                startedGeneration = generation;
            }
            load(key, loader, startedGeneration);
        } catch (RuntimeException exception) {
            // Bỏ bản cũ: nếu sản phẩm không còn thì lượt sau phải nhận đúng lỗi từ database.
            synchronized (entries) {
                entries.remove(key);
            }
            log.warn("[CATALOG-CACHE] Không làm mới được dữ liệu: {}", exception.getMessage());
        } finally {
            synchronized (entries) {
                refreshing.remove(key);
            }
        }
    }

    private <T> T load(Object key, Supplier<T> loader, long startedGeneration) {
        T value = loader.get();
        synchronized (entries) {
            if (generation == startedGeneration) entries.put(key, new Entry(value, System.nanoTime()));
        }
        return value;
    }

    /** Xóa toàn bộ; một sản phẩm xuất hiện ở nhiều trang, bộ lọc nên không xóa lẻ từng khóa. */
    public void clear() {
        synchronized (entries) {
            generation++;
            entries.clear();
        }
    }

    /** Spring Boot tự gắn listener vào transaction manager; method ghi mới trong các package trên không cần khai báo. */
    @Override
    public void afterCommit(TransactionExecution transaction, Throwable commitFailure) {
        String name = transaction.getTransactionName();
        if (!transaction.isReadOnly() && name != null && WRITERS.stream().anyMatch(name::startsWith)) clear();
    }

    @Override
    public void destroy() {
        refresher.shutdownNow();
    }
}
