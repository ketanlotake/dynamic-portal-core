package com.portal.backend.illustration;

import com.portal.backend.common.ApiException;
import com.portal.backend.operation.Operation;
import com.portal.backend.operation.OperationRequest;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Operations of the illustration screens: calculate premium, submit, address lookup. */
@Configuration
class IllustrationOperations {
    private final Map<String, ProductPricing> pricing;
    private final AtomicLong sequence = new AtomicLong(1000);

    IllustrationOperations(List<ProductPricing> pricing) {
        this.pricing = pricing.stream().collect(Collectors.toUnmodifiableMap(ProductPricing::product, Function.identity()));
    }

    /** illustration.calculate → { premium } */
    @Bean
    Operation illustrationCalculate() {
        return operation("illustration.calculate", r -> Map.of("premium", premium(r)));
    }

    /** illustration.submit → { illustrationNumber, validUntil, premium } (recalculated, never trusted from the browser). */
    @Bean
    Operation illustrationSubmit() {
        return operation("illustration.submit", r -> {
            String number = "IL-%s-%s-%06d".formatted(
                    r.tenant().toUpperCase(), r.product().toUpperCase(), sequence.incrementAndGet());
            return Map.of(
                    "illustrationNumber", number,
                    "validUntil", LocalDate.now().plusDays(30).toString(),
                    "premium", premium(r));
        });
    }

    /** address.lookup → { address } for a postcode (sample data). */
    @Bean
    Operation addressLookup() {
        Map<String, String> addresses = Map.of(
                "100-0001", "Chiyoda, Chiyoda-ku, Tokyo",
                "530-0001", "Umeda, Kita-ku, Osaka",
                "060-0001", "Kita 1-jo Nishi, Chuo-ku, Sapporo");
        return operation("address.lookup", r -> {
            String address = addresses.get(r.text("postcode"));
            return address == null ? Map.of() : Map.of("address", address);
        });
    }

    private Number premium(OperationRequest r) {
        ProductPricing product = pricing.get(r.product());
        if (product == null) throw ApiException.badRequest("No pricing for product " + r.product());
        int age = age(r.text("birthDate"));
        if (age < 18 || age > 75) throw ApiException.badRequest("The insured must be 18 to 75 years old");
        return product.monthlyPremium(r, age);
    }

    private static int age(String birthDate) {
        try {
            return Period.between(LocalDate.parse(birthDate), LocalDate.now()).getYears();
        } catch (DateTimeParseException | NullPointerException e) {
            throw ApiException.badRequest("Date of birth is required");
        }
    }

    private static Operation operation(String name, Function<OperationRequest, Map<String, Object>> body) {
        return new Operation() {
            public String name() {
                return name;
            }

            public Map<String, Object> run(OperationRequest request) {
                return body.apply(request);
            }
        };
    }
}
