package com.portal.backend.operation;

import java.math.BigDecimal;
import java.util.Map;

/**
 * Input of an operation: who asks and the current data. {@code key} is the same when a request is repeated on
 * the same saved work (two tabs, a late answer); an operation that must happen once uses it. Null without saved work.
 */
public record OperationRequest(String tenant, String product, Map<String, Object> data, String key) {

    public String text(String key) {
        Object value = data.get(key);
        return value == null ? null : String.valueOf(value);
    }

    public BigDecimal number(String key) {
        Object value = data.get(key);
        if (value == null || String.valueOf(value).isBlank()) return null;
        try {
            return new BigDecimal(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public boolean flag(String key) {
        return Boolean.TRUE.equals(data.get(key));
    }
}
