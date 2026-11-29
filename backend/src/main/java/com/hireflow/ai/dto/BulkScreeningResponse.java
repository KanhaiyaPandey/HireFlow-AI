package com.hireflow.ai.dto;

/**
 * What {@code POST /ai/jobs/{id}/screenings} did.
 *
 * @param started     screenings queued now
 * @param noText      skipped: the resume has no readable text
 * @param overQuota   skipped: the company's daily quota ran out
 * @param moreWaiting true when more unscreened applicants remain than one request takes
 */
public record BulkScreeningResponse(int started, int noText, int overQuota, boolean moreWaiting) {
}
