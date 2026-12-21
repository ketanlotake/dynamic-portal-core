package com.portal.backend.operation;

import java.math.BigDecimal;
import java.util.Map;

/** Input of an operation: who asks and the current data. */
public record OperationRequest(String tenant, String product, String instanceId, Map<String, Object> data) {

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
