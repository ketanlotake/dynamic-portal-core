package com.portal.backend.lookup;

import com.portal.backend.common.ApiException;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** GET /api/v1/lookups/{name}?tenant=…&product=…&…: options from the {@link Lookup} bean with that name. */
@RestController
class LookupController {
    private final Map<String, Lookup> lookups;

    LookupController(List<Lookup> lookups) {
        this.lookups = lookups.stream().collect(Collectors.toUnmodifiableMap(Lookup::name, Function.identity()));
    }

    record Response(List<Lookup.Option> options) {}

    @GetMapping("/api/v1/lookups/{name}")
    Response options(@PathVariable String name, @RequestParam Map<String, String> params) {
        Lookup lookup = lookups.get(name);
        if (lookup == null) throw ApiException.notFound("Unknown lookup: " + name);
        if (!params.containsKey("tenant") || !params.containsKey("product"))
            throw ApiException.badRequest("tenant and product are required");
        return new Response(lookup.options(params));
    }
}
