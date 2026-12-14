package com.monarca.entity;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.LinkedHashMap;
import java.util.Map;

@Converter
public class ProductVariantStockConverter implements AttributeConverter<Map<String, Integer>, String> {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Override
    public String convertToDatabaseColumn(Map<String, Integer> value) {
        if (value == null || value.isEmpty()) return null;
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Invalid variant stock", e);
        }
    }

    @Override
    public Map<String, Integer> convertToEntityAttribute(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return new LinkedHashMap<>(JSON.readValue(value, new TypeReference<Map<String, Integer>>() {}));
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Invalid stored variant stock", e);
        }
    }
}
