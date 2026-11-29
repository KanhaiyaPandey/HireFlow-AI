package com.hireflow.candidate.dto;

import java.time.Instant;
import java.util.UUID;

import com.hireflow.candidate.entity.ResumeTextStatus;

/** Resume metadata. The file itself is only reachable through a signed link from {@code GET /resumes/{id}/link}. */
public record ResumeResponse(UUID id, String fileName, long sizeBytes, ResumeTextStatus textStatus, Instant createdAt) {
}
