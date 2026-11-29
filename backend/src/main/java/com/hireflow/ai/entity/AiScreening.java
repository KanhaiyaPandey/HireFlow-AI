package com.hireflow.ai.entity;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * One AI screening of one application: written PENDING when requested, then COMPLETED with the
 * score or FAILED with a reason. Screenings are never edited after that; re-screening adds a row.
 * The JSON columns hold {@code ScoreBreakdown}, {@code SkillMatch} and {@code SkillGap} lists as text,
 * mapped by {@code ScreeningMapper}.
 */
@Entity
@Table(name = "ai_screenings")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AiScreening {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, updatable = false)
    private UUID companyId;

    /** application module's id, so a plain UUID. */
    @Column(nullable = false, updatable = false)
    private UUID applicationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ScreeningStatus status;

    @Column(precision = 5, scale = 2)
    private BigDecimal matchScore;

    @JdbcTypeCode(SqlTypes.JSON)
    private String scoreBreakdown;

    @JdbcTypeCode(SqlTypes.JSON)
    private String matchedSkills;

    @JdbcTypeCode(SqlTypes.JSON)
    private String missingSkills;

    private String explanation;

    private String modelName;

    private String promptVersion;

    /** Safe for the UI: a short reason, never a stack trace or provider response. */
    private String errorMessage;

    @CreationTimestamp
    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    private Instant completedAt;

    public static AiScreening pending(UUID companyId, UUID applicationId) {
        AiScreening screening = new AiScreening();
        screening.companyId = companyId;
        screening.applicationId = applicationId;
        screening.status = ScreeningStatus.PENDING;
        return screening;
    }

    public void complete(double score, String breakdownJson, String matchedJson, String missingJson,
                         String explanation, String modelName, String promptVersion, Instant now) {
        requirePending();
        this.status = ScreeningStatus.COMPLETED;
        this.matchScore = BigDecimal.valueOf(score).setScale(2, RoundingMode.HALF_UP);
        this.scoreBreakdown = breakdownJson;
        this.matchedSkills = matchedJson;
        this.missingSkills = missingJson;
        this.explanation = explanation;
        this.modelName = modelName;
        this.promptVersion = promptVersion;
        this.completedAt = now;
    }

    public void fail(String reason, String modelName, String promptVersion, Instant now) {
        requirePending();
        this.status = ScreeningStatus.FAILED;
        this.errorMessage = reason;
        this.modelName = modelName;
        this.promptVersion = promptVersion;
        this.completedAt = now;
    }

    public boolean isPending() {
        return status == ScreeningStatus.PENDING;
    }

    private void requirePending() {
        if (!isPending()) {
            throw new IllegalStateException("Screening " + id + " is already " + status);
        }
    }
}
