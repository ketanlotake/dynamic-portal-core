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
    public boolean update(Instance instance, long expectedVersion) {
        Instance current = store.get(instance.id());
        return current != null
                && current.version() == expectedVersion
                && store.replace(instance.id(), current, instance);
    }
}
