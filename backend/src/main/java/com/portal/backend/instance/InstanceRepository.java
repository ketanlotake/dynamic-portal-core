package com.portal.backend.instance;

import java.util.Optional;

/** Storage of instances. In memory for the sample; a JPA/JDBC implementation replaces it. */
public interface InstanceRepository {
    Instance insert(Instance instance);

    Optional<Instance> find(String id);

    /** Saves only if the stored version equals {@code expectedVersion}; returns the new instance. */
    Optional<Instance> update(Instance instance, long expectedVersion);
}
