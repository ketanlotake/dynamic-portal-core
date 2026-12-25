package com.portal.backend.instance;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Data of one piece of work in progress (e.g. an illustration), owned by a tenant and product.
 * `data` is what users entered, `results` what operations returned; the portal keeps them apart.
 * `version` is an optimistic lock: a save based on an old version is rejected.
 */
public record Instance(
        String id,
        String tenant,
        String product,
        Map<String, Object> data,
        Map<String, Object> results,
        /** Screen the work has reached. */
        String screen,
        /** Screens that led to it, oldest first. */
        List<String> history,
        /** Set when the work is finished: the data is locked and shown on this screen only. */
        String finalScreen,
        long version,
        Instant updatedAt) {}
