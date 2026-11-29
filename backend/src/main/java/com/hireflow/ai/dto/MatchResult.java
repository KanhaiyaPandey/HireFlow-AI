package com.hireflow.ai.dto;

import java.util.List;

/** The output of {@code MatchScoringService}: a 0–100 score and everything needed to explain it. */
public record MatchResult(
        double score,
        ScoreBreakdown breakdown,
        List<SkillMatch> matched,
        List<SkillGap> missing,
        String explanation) {
}
