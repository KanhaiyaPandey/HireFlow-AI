package com.hireflow.ai.service;

import java.util.UUID;

/** A PENDING screening was saved; {@link ScreeningWorker} picks it up once that transaction commits. */
public record ScreeningRequestedEvent(UUID screeningId, UUID companyId) {
}
