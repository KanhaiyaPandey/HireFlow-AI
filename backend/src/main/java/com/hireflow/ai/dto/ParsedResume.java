package com.hireflow.ai.dto;

/**
 * What the ai module caches in {@code resumes.parsed_data}: the validated extraction and what made it.
 * A cache written by an older prompt version is ignored and the resume is extracted again.
 */
public record ParsedResume(String promptVersion, String model, ResumeExtraction extraction) {
}
