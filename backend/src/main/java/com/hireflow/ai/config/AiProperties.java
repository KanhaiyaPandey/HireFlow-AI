package com.hireflow.ai.config;

import java.time.Duration;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * {@code hireflow.ai.*}
 *
 * @param dailyQuotaPerCompany screenings a company may start per UTC day (cost control, §8.8)
 * @param maxResumeChars       longest resume text sent to the LLM; the rest is cut off
 * @param screeningTimeout     a PENDING screening older than this is treated as lost (e.g. after a restart)
 */
@Validated
@ConfigurationProperties("hireflow.ai")
public record AiProperties(
        @Min(1) int dailyQuotaPerCompany,
        @Min(1000) int maxResumeChars,
        @NotNull Duration screeningTimeout) {
}
