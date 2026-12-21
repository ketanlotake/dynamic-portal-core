package com.portal.backend.illustration;

import com.portal.backend.operation.OperationRequest;
import java.math.BigDecimal;

/** Monthly premium rules of one product. Add a product = add one bean. */
public interface ProductPricing {
    String product();

    BigDecimal monthlyPremium(OperationRequest request, int age);
}
