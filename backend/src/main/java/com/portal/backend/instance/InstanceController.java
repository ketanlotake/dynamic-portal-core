package com.portal.backend.instance;

import com.portal.backend.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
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

/** Create, read and save instances. The portal decides what goes into `data` and `results`. */
@RestController
@RequestMapping("/api/v1/instances")
class InstanceController {
    private static final String ID = "^[a-z][a-z0-9-]*$";
    private final InstanceRepository repository;

    InstanceController(InstanceRepository repository) {
        this.repository = repository;
    }

    record CreateRequest(
            @NotBlank @Pattern(regexp = ID) String tenant,
            @NotBlank @Pattern(regexp = ID) String product,
            @NotNull Map<String, Object> data,
            @NotNull Map<String, Object> results,
            @NotBlank String screen,
            @NotNull List<String> history,
            String finalScreen) {}

    record SaveRequest(
            @NotNull Map<String, Object> data,
            @NotNull Map<String, Object> results,
            @NotBlank String screen,
            @NotNull List<String> history,
            String finalScreen,
            long version) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Instance create(@Valid @RequestBody CreateRequest request) {
        return repository.insert(new Instance(
                UUID.randomUUID().toString(), request.tenant(), request.product(), request.data(), request.results(), request.screen(), request.history(),
                request.finalScreen(), 0, Instant.now()));
    }

    @GetMapping("/{id}")
    Instance get(@PathVariable String id) {
        return repository.find(id).orElseThrow(() -> ApiException.notFound("Instance not found"));
    }

    @PutMapping("/{id}")
    Instance save(@PathVariable String id, @Valid @RequestBody SaveRequest request) {
        Instance current = get(id);
        if (current.finalScreen() != null) throw ApiException.conflict("This work is finished and can no longer be changed.");
        Instance next = new Instance(
                id, current.tenant(), current.product(), request.data(), request.results(), request.screen(), request.history(),
                request.finalScreen(), request.version() + 1, Instant.now());
        if (!repository.update(next, request.version()))
            throw ApiException.conflict("This data was changed elsewhere. Reload and try again.");
        return next;
    }
}
