package com.portal.backend.illustration;

import com.portal.backend.common.ApiException;
import com.portal.backend.operation.OperationRequest;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Component;

/** Sample life pricing: rate per ¥1,000 by age band and term, smoker and rider loadings. Not real rates. */
@Component
class LifePricing implements ProductPricing {
    public String product() {
        return "life";
    }

    public BigDecimal monthlyPremium(OperationRequest request, int age) {
        BigDecimal sum = request.number("sumAssured");
        if (sum == null) throw ApiException.badRequest("Sum assured is required");
        double rate = age < 30 ? 0.06 : age < 45 ? 0.10 : age < 60 ? 0.22 : 0.45;
        int term = request.number("termYears") == null ? 10 : request.number("termYears").intValue();
        rate *= 1 + (term - 10) * 0.015;
        if (request.flag("smoker")) rate *= 1.6;
        BigDecimal premium = sum.divide(BigDecimal.valueOf(1000)).multiply(BigDecimal.valueOf(rate));
        if (request.flag("accidentRider")) premium = premium.add(BigDecimal.valueOf(480));
        if ("annual".equals(request.text("paymentFrequency"))) premium = premium.multiply(BigDecimal.valueOf(0.95));
        return premium.setScale(0, RoundingMode.HALF_UP);
    }
}
