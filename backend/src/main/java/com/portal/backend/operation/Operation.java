package com.portal.backend.operation;

import java.util.Map;

/**
 * A named piece of business logic the portal can run, e.g. {@code illustration.calculate}.
 * Add one by writing a Spring bean implementing this interface; no controller or portal change.
 */
public interface Operation {
    /** Name used in screen config: an action's {@code "operation"} or an effect's {@code "call"}. */
    String name();

    /** Returns values the portal merges into the instance data / form. */
    Map<String, Object> run(OperationRequest request);
}
