package com.portal.backend.instance;

import com.portal.backend.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Create, read and save instances. The portal decides what goes into `data`. */
@RestController
@RequestMapping("/api/v1/instances")
class InstanceController {
    private static final String ID = "^[a-z][a-z0-9-]*$";
    private final InstanceRepository repository;

    InstanceController(InstanceRepository repository) {
        this.repository = repository;
    }

    record CreateRequest(@NotBlank @Pattern(regexp = ID) String tenant, @NotBlank @Pattern(regexp = ID) String product) {}

    record SaveRequest(@NotNull Map<String, Object> data, @NotNull List<String> history, long version) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Instance create(@Valid @RequestBody CreateRequest request) {
        return repository.insert(new Instance(
                UUID.randomUUID().toString(),
                request.tenant(),
                request.product(),
                new LinkedHashMap<>(),
                new ArrayList<>(),
                0,
                Instant.now()));
    }

    @GetMapping("/{id}")
    Instance get(@PathVariable String id) {
        return repository.find(id).orElseThrow(() -> ApiException.notFound("Instance not found"));
    }

    @PutMapping("/{id}")
    Instance save(@PathVariable String id, @Valid @RequestBody SaveRequest request) {
        Instance current = get(id);
        Instance next = new Instance(
                id,
                current.tenant(),
                current.product(),
                new LinkedHashMap<>(request.data()),
                new ArrayList<>(request.history()),
                request.version() + 1,
                Instant.now());
        return repository
                .update(next, request.version())
                .orElseThrow(() -> ApiException.conflict("This data was changed elsewhere. Reload and try again."));
    }
}
