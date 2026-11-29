package com.hireflow.candidate.dto;

import java.time.Instant;

/** A signed, short-lived download URL for one resume (relative when storage is local). */
public record ResumeLinkResponse(String url, String fileName, Instant expiresAt) {
}
