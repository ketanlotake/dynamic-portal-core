package com.portal.backend.illustration;

import com.portal.backend.common.ApiException;
import com.portal.backend.operation.OperationRequest;
import java.math.BigDecimal;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Sample health pricing: plan base price, age factor, hospital days, dental. Not real rates. */
@Component
class HealthPricing implements ProductPricing {
    private static final Map<String, Integer> BASE_PREMIUMS = Map.of("lite", 1200, "basic", 1800, "plus", 2900, "premium", 4300);

    public String product() {
        return "health";
    }

    public BigDecimal monthlyPremium(OperationRequest request, int age) {
        Integer base = BASE_PREMIUMS.get(request.text("healthPlan"));
        if (base == null) throw ApiException.badRequest("Choose a plan");
        double price = base * (1 + Math.max(0, age - 30) * 0.025);
        if ("120".equals(request.text("hospitalDays"))) price *= 1.15;
        if (request.flag("smoker")) price *= 1.3;
        if (request.flag("dental")) price += 900;
        return BigDecimal.valueOf(Math.round(price));
    }
}
