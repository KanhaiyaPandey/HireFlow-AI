package com.hireflow.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.hireflow.application.entity.ApplicationSource;
import com.hireflow.application.entity.ApplicationStatus;

/**
 * An application as the company's staff see it.
 *
 * @param allowedNextStatuses the moves the pipeline allows from {@code status}, in pipeline order (empty
 *                            when final). The UI shows exactly these, so the state machine in
 *                            {@link ApplicationStatus} stays the only copy of the rules.
 */
public record ApplicationResponse(
        UUID id,
        UUID jobId,
        String jobTitle,
        UUID candidateId,
        String candidateName,
        String candidateEmail,
        UUID resumeId,
        ApplicationStatus status,
        ApplicationSource source,
        Instant appliedAt,
        Instant updatedAt,
        List<ApplicationStatus> allowedNextStatuses) {

    /**
     * Used by the JPQL constructor expression in ApplicationRepository (same parameter order as that
     * query); works out {@code allowedNextStatuses} from the status.
     */
    public ApplicationResponse(UUID id, UUID jobId, String jobTitle, UUID candidateId, String candidateName,
                               String candidateEmail, UUID resumeId, ApplicationStatus status,
                               ApplicationSource source, Instant appliedAt, Instant updatedAt) {
        this(id, jobId, jobTitle, candidateId, candidateName, candidateEmail, resumeId, status, source,
                appliedAt, updatedAt, status.allowedNext().stream().sorted().toList());
    }
}
