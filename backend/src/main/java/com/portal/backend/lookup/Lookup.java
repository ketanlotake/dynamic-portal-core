package com.portal.backend.lookup;

import java.util.List;
import java.util.Map;

/**
 * A named list of options for select / radio components ({@code "optionsFrom": {"lookup": name}}).
 * Add one by writing a Spring bean implementing this interface.
 */
public interface Lookup {
    String name();

    /** {@code params} always contains tenant and product, plus the component's declared params. */
    List<Option> options(Map<String, String> params);

    record Option(String value, String label) {}
}
