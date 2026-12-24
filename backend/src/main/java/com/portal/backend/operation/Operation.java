package com.portal.backend.operation;

import java.util.Map;

/**
 * A named piece of business logic the portal can run, e.g. {@code illustration.calculate}.
 * Add one as a Spring bean; the bean name is the name screens use, in an action's
 * {@code "operation"} or an effect's {@code "call"}: {@code @Bean("illustration.calculate")}.
 */
public interface Operation {
    /** Returns values the portal merges into the instance data / form. */
    Map<String, Object> run(OperationRequest request);
}
