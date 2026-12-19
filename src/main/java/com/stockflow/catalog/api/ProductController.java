package com.stockflow.catalog.api;

import com.stockflow.catalog.domain.ProductStatus;
import com.stockflow.catalog.dto.CreateProductRequest;
import com.stockflow.catalog.dto.ProductResponse;
import com.stockflow.catalog.dto.UpdateProductRequest;
import com.stockflow.catalog.service.ProductService;
import com.stockflow.common.cache.PublicCatalogCache;
import com.stockflow.common.dto.PageResponse;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.function.Supplier;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller cho sản phẩm. API đọc được public, còn tạo/sửa sản phẩm chỉ dành cho ADMIN.
 */
@RestController
@Tag(name = "Products", description = "Public product catalog with pagination and filters")
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductService productService;
    private final PublicCatalogCache cache;

    /**
     * Inject service để controller giữ phần HTTP contract và phân quyền role.
     */
    public ProductController(ProductService productService, PublicCatalogCache cache) {
        this.productService = productService;
        this.cache = cache;
    }

    /**
     * Lọc danh mục, hãng, tên/SKU và khoảng giá tại database trước phân trang; đọc catalog vẫn công khai.
     */
    @GetMapping
    @Operation(summary = "List products with category, keyword, price range and sorting")
    public PageResponse<ProductResponse> listProducts(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) ProductStatus status,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) Long brandId,
            // Storefront gộp model/phiên bản/màu và lọc theo giá từ; mặc định giữ danh sách SKU vận hành.
            @RequestParam(defaultValue = "false") boolean grouped,
            @RequestParam(required = false) String specificationName,
            @RequestParam(required = false) String specificationValue,
            @ParameterObject @PageableDefault(size = 20) Pageable pageable) {
        Supplier<PageResponse<ProductResponse>> load = () -> PageResponse.from(productService.listProducts(
                categoryId, status, q, minPrice, maxPrice, brandId, grouped, pageable, specificationName, specificationValue));
        // Chữ gõ tự do và trang rất lớn không vào cache để không đẩy các trang hay xem ra ngoài.
        boolean freeText = (q != null && !q.isBlank()) || specificationName != null || specificationValue != null;
        if (freeText || pageable.getPageSize() > 100) return load.get();
        return cache.get(Arrays.asList("products", categoryId, status, minPrice, maxPrice, brandId, grouped, pageable), load);
    }

    /**
     * Xem chi tiết một sản phẩm theo id.
     */
    @GetMapping("/{id}")
    @Operation(summary = "Get product details")
    public ProductResponse getProduct(@PathVariable Long id) {
        return cache.get(List.of("product", id), () -> productService.getProduct(id));
    }

    /**
     * Tạo sản phẩm mới. Chỉ ADMIN được phép thay đổi catalog vì đây là dữ liệu lõi của hệ thống.
     */
    @PostMapping
    @Operation(summary = "Create a product (ADMIN)")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> createProduct(@Valid @RequestBody CreateProductRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productService.createProduct(request));
    }

    /**
     * Cập nhật nội dung và bộ ảnh trong transaction; chỉ ADMIN được thay catalog, role khác bị chặn.
     */
    @PatchMapping("/{id}")
    @Operation(summary = "Update product details, cover image and gallery (ADMIN)")
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    public ProductResponse updateProduct(@PathVariable Long id, @Valid @RequestBody UpdateProductRequest request) {
        return productService.updateProduct(id, request);
    }
}
