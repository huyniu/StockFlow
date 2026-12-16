package com.stockflow.catalog.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.stockflow.catalog.domain.Category;

/**
 * DTO response cho danh mục, tránh expose trực tiếp JPA entity ra API.
 */
public record CategoryResponse(
        Long id,
        String name,
        String slug,
        @JsonProperty("parent_id") Long parentId,
        // Chỉ có trong danh sách đầy đủ: danh mục hoặc danh mục con có sản phẩm đang bán. Null thì không gửi.
        @JsonProperty("has_products") @JsonInclude(JsonInclude.Include.NON_NULL) Boolean hasProducts) {

    /**
     * Chuyển entity Category sang response DTO.
     */
    public static CategoryResponse from(Category category) {
        return from(category, null);
    }

    /** Kèm cờ có sản phẩm để storefront ẩn nhánh trống mà vẫn giữ đủ cây cho trang quản trị. */
    public static CategoryResponse from(Category category, Boolean hasProducts) {
        return new CategoryResponse(
                category.getId(), category.getName(), category.getSlug(),
                category.getParent() == null ? null : category.getParent().getId(), hasProducts);
    }
}
