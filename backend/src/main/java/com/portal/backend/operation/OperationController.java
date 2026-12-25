package com.portal.backend.operation;

import com.portal.backend.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.HashMap;
import java.util.Map;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** POST /api/v1/operations/{name}: runs the {@link Operation} bean with that name. */
@RestController
class OperationController {
    /** Bean name → operation, filled by Spring. */
    private final Map<String, Operation> operations;

    OperationController(Map<String, Operation> operations) {
        this.operations = operations;
    }

    record Request(@NotBlank String tenant, @NotBlank String product, Map<String, Object> data, String key) {}

    record Response(Map<String, Object> values) {}

    @PostMapping("/api/v1/operations/{name}")
    Response run(@PathVariable String name, @Valid @RequestBody Request request) {
        Operation operation = operations.get(name);
        if (operation == null) throw ApiException.notFound("Unknown operation: " + name);
        Map<String, Object> data = request.data() == null ? Map.of() : new HashMap<>(request.data());
        return new Response(operation.run(new OperationRequest(request.tenant(), request.product(), data, request.key())));
    }
}
