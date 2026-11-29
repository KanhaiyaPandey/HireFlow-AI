package com.hireflow.ai.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import com.hireflow.ai.entity.ScreeningStatus;

/**
 * One applicant to a job on the matching dashboard.
 *
 * @param applicationStatus the pipeline status, which screening never changes
 * @param latest            the newest screening of any status, or null if never screened
 * @param score             the newest COMPLETED screening's result, or null; a later FAILED run doesn't hide it
 */
public record JobMatch(
        UUID applicationId,
        UUID candidateId,
        String candidateName,
        String candidateEmail,
        String applicationStatus,
        Instant appliedAt,
        Latest latest,
        Score score) {

    public record Latest(UUID id, ScreeningStatus status) {
    }

    /** @param requiredTotal 0 when the job lists no required skills */
    public record Score(UUID screeningId, BigDecimal matchScore, int requiredMatched, int requiredTotal,
                        double experienceYears, Instant screenedAt) {
    }
}
