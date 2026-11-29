package com.hireflow.ai.dto;

/**
 * A job skill found in the resume, as the job names it, with the resume's own words as proof.
 *
 * @param required true for a required skill, false for a nice-to-have
 */
public record SkillMatch(String skill, boolean required, String evidence) {
}
