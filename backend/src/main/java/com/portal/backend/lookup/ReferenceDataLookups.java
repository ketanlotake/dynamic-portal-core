package com.portal.backend.lookup;

import com.portal.backend.lookup.Lookup.Option;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Sample reference data. Real lookups would read a database or master-data service. */
@Configuration
class ReferenceDataLookups {
    @Bean("occupations")
    Lookup occupations() {
        return params -> List.of(
                new Option("office", "Office worker"),
                new Option("manual", "Manual worker"),
                new Option("driver", "Professional driver"),
                new Option("self-employed", "Self-employed"),
                new Option("student", "Student"),
                new Option("retired", "Retired"));
    }

    @Bean("payment-frequencies")
    Lookup paymentFrequencies() {
        return params -> List.of(
                new Option("monthly", "Monthly"),
                new Option("annual", "Annual (5% discount)"));
    }

    /** Health plans depend on the product parameter; tenant gamma also sells a "lite" plan. */
    @Bean("plans")
    Lookup plans() {
        List<Option> standard = List.of(
                new Option("basic", "Basic"), new Option("plus", "Plus"), new Option("premium", "Premium"));
        List<Option> withLite = Stream.concat(Stream.of(new Option("lite", "Lite")), standard.stream()).toList();
        return params -> {
            if (!"health".equals(params.get("product"))) return List.of();
            return "gamma".equals(params.get("tenant")) ? withLite : standard;
        };
    }
}
