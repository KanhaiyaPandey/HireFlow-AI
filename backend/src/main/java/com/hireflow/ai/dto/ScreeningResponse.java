package com.hireflow.ai.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.hireflow.ai.entity.ScreeningStatus;

/**
 * A screening as the company's staff see it. While PENDING only the ids, status and createdAt are
 * set; poll {@code GET /ai/screenings/{id}} until it is COMPLETED or FAILED.
 *
 * @param matchScore     0–100, computed in Java (never by the LLM)
 * @param errorMessage   why it FAILED, safe to show
 */
public record ScreeningResponse(
        UUID id,
        UUID applicationId,
        ScreeningStatus status,
        BigDecimal matchScore,
        ScoreBreakdown scoreBreakdown,
        List<SkillMatch> matchedSkills,
        List<SkillGap> missingSkills,
        String explanation,
        String modelName,
        String promptVersion,
        String errorMessage,
        Instant createdAt,
        Instant completedAt) {
}
