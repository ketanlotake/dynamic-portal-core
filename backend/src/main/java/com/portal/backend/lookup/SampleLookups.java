package com.portal.backend.lookup;

import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Sample reference data. Real lookups would read a database or master-data service. */
@Configuration
class SampleLookups {

    @Bean
    Lookup occupations() {
        return simple("occupations", List.of(
                new Lookup.Option("office", "Office worker"),
                new Lookup.Option("manual", "Manual worker"),
                new Lookup.Option("driver", "Professional driver"),
                new Lookup.Option("self-employed", "Self-employed"),
                new Lookup.Option("student", "Student"),
                new Lookup.Option("retired", "Retired")));
    }

    @Bean
    Lookup paymentFrequencies() {
        return simple("payment-frequencies", List.of(
                new Lookup.Option("monthly", "Monthly"),
                new Lookup.Option("annual", "Annual (5% discount)")));
    }

    /** Health plans depend on the product parameter; tenant gamma also sells a "lite" plan. */
    @Bean
    Lookup plans() {
        return new Lookup() {
            public String name() {
                return "plans";
            }

            public List<Option> options(Map<String, String> params) {
                if (!"health".equals(params.get("product"))) return List.of();
                var base = new java.util.ArrayList<>(List.of(
                        new Option("basic", "Basic"), new Option("plus", "Plus"), new Option("premium", "Premium")));
                if ("gamma".equals(params.get("tenant"))) base.addFirst(new Option("lite", "Lite"));
                return base;
            }
        };
    }

    private static Lookup simple(String name, List<Lookup.Option> options) {
        return new Lookup() {
            public String name() {
                return name;
            }

            public List<Option> options(Map<String, String> params) {
                return options;
            }
        };
    }
}
