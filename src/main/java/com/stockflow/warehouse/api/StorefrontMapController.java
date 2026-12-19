package com.stockflow.warehouse.api;

import com.stockflow.common.cache.PublicCatalogCache;
import com.stockflow.warehouse.dto.StorefrontMapLocationResponse;
import com.stockflow.warehouse.service.StorefrontMapService;
import io.swagger.v3.oas.annotations.Operation;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StorefrontMapController {
    private final StorefrontMapService locations;
    private final PublicCatalogCache cache;

    public StorefrontMapController(StorefrontMapService locations, PublicCatalogCache cache) {
        this.locations = locations;
        this.cache = cache;
    }

    @GetMapping("/api/v1/storefront/locations")
    @Operation(summary = "Xem các địa điểm bản đồ được công khai; demo chỉ là vị trí minh họa")
    public List<StorefrontMapLocationResponse> publicLocations() {
        return cache.get("locations", locations::publicLocations);
    }
}
