package com.portal.backend.illustration;

import com.portal.backend.common.ApiException;
import com.portal.backend.operation.Operation;
import com.portal.backend.operation.OperationRequest;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Operations of the illustration screens: calculate premium, submit, address lookup. */
@Configuration
class IllustrationOperations {
    private final Map<String, ProductPricing> pricing;
    /** Business dates: the same zone as the portal, whatever the server's own. */
    private final Clock clock;
    private final AtomicLong sequence = new AtomicLong(1000);
    /** Issued numbers by request key, so a repeated request gets the same one. In memory like the instances (sample). */
    private final Map<String, Long> issued = new ConcurrentHashMap<>();

    IllustrationOperations(List<ProductPricing> pricing, @Value("${portal.time-zone}") String timeZone) {
        this.clock = Clock.system(ZoneId.of(timeZone));
        this.pricing = pricing.stream().collect(Collectors.toUnmodifiableMap(ProductPricing::product, Function.identity()));
    }

    /** illustration.calculate → { premium } */
    @Bean("illustration.calculate")
    Operation calculate() {
        return request -> Map.of("premium", premium(request));
    }

    /** illustration.submit → { illustrationNumber, validUntil, premium } (recalculated, never trusted from the browser). */
    @Bean("illustration.submit")
    Operation submit() {
        return request -> {
            long next = request.key() == null
                    ? sequence.incrementAndGet()
                    : issued.computeIfAbsent(request.key(), key -> sequence.incrementAndGet());
            String number = "IL-%s-%s-%06d".formatted(
                    request.tenant().toUpperCase(), request.product().toUpperCase(), next);
            return Map.of(
                    "illustrationNumber", number,
                    "validUntil", LocalDate.now(clock).plusDays(30).toString(),
                    "premium", premium(request));
        };
    }

    /** address.lookup → { address } for a postcode (sample data); empty when the postcode is unknown. */
    @Bean("address.lookup")
    Operation addressLookup() {
        Map<String, String> addresses = Map.of(
                "100-0001", "Chiyoda, Chiyoda-ku, Tokyo",
                "530-0001", "Umeda, Kita-ku, Osaka",
                "060-0001", "Kita 1-jo Nishi, Chuo-ku, Sapporo");
        return request -> Map.of("address", addresses.getOrDefault(Objects.requireNonNullElse(request.text("postcode"), ""), ""));
    }

    private Number premium(OperationRequest request) {
        ProductPricing product = pricing.get(request.product());
        if (product == null) throw ApiException.badRequest("No pricing for product " + request.product());
        int age = age(request.text("birthDate"));
        if (age < 18 || age > 75) throw ApiException.badRequest("The insured must be 18 to 75 years old");
        return product.monthlyPremium(request, age);
    }

    private int age(String birthDate) {
        try {
            return Period.between(LocalDate.parse(birthDate), LocalDate.now(clock)).getYears();
        } catch (DateTimeParseException | NullPointerException e) {
            throw ApiException.badRequest("Date of birth is required");
        }
    }
}
