package com.hireflow.ai.dto;

import java.util.UUID;

/**
 * Screening progress for one job's applicants.
 *
 * @param screened    applicants with at least one COMPLETED screening
 * @param running     applicants with a screening in progress
 * @param notScreened applicants with neither: what "Screen unscreened" would pick up
 */
public record JobScreeningSummary(UUID jobId, long applicants, long screened, long running, long notScreened) {
}
