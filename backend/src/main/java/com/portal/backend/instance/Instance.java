package com.portal.backend.instance;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Data of one piece of work in progress (e.g. an illustration), owned by a tenant and product.
 * `version` is an optimistic lock: a save based on an old version is rejected.
 */
public record Instance(
        String id,
        String tenant,
        String product,
        Map<String, Object> data,
        List<String> history,
        /** Set when the work is finished: the data is locked and shown on this screen only. */
        String finalScreen,
        long version,
        Instant updatedAt) {}
