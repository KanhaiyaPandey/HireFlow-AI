package com.hireflow.application.dto;

import java.util.UUID;

/** The ids another module needs to work on one application (e.g. the ai module screening it). */
public record ApplicationRef(UUID id, UUID companyId, UUID jobId, UUID candidateId, UUID resumeId) {
}
