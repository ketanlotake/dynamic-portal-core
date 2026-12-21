package com.portal.backend.instance;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Repository;

/** Thread-safe in-memory store. Data is lost on restart (sample only). */
@Repository
class InMemoryInstanceRepository implements InstanceRepository {
    private final Map<String, Instance> store = new ConcurrentHashMap<>();

    @Override
    public Instance insert(Instance instance) {
        store.put(instance.id(), instance);
        return instance;
    }

    @Override
    public Optional<Instance> find(String id) {
        return Optional.ofNullable(store.get(id));
    }

    @Override
    public Optional<Instance> update(Instance instance, long expectedVersion) {
        Instance[] saved = new Instance[1];
        store.computeIfPresent(instance.id(), (id, current) -> {
            if (current.version() != expectedVersion) return current;
            saved[0] = instance;
            return instance;
        });
        return Optional.ofNullable(saved[0]);
    }
}
