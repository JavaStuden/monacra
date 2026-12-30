package com.monarca.controller.api;

import com.monarca.service.ProductImageStorage;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.concurrent.TimeUnit;

@RestController
public class ProductImageController {
    private final ProductImageStorage storage;

    public ProductImageController(ProductImageStorage storage) {
        this.storage = storage;
    }

    @GetMapping(ProductImageStorage.URL_PREFIX + "{filename}")
    public ResponseEntity<Resource> getImage(@PathVariable String filename,
                                             @RequestParam(defaultValue = "") String thumb) {
        var file = storage.find(filename);
        if (file == null) {
            return ResponseEntity.notFound().build();
        }
        if ("1".equals(thumb)) {
            try {
                var thumbnail = storage.thumbnail(filename);
                if (thumbnail != null) file = thumbnail;
            } catch (java.io.IOException | IllegalArgumentException ignored) {
                // Serve the original if the thumbnail cache is temporarily unavailable.
            }
        }
        return ResponseEntity.ok()
                .contentType(filename.endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic().immutable())
                .header("X-Content-Type-Options", "nosniff")
                .body(new FileSystemResource(file));
    }
}
