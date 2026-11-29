package com.hireflow.ai.service;

import java.time.Clock;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.hireflow.ai.config.ScoringProperties;
import com.hireflow.ai.dto.MatchResult;
import com.hireflow.ai.dto.ResumeExtraction;
import com.hireflow.ai.dto.ResumeExtraction.Skill;
import com.hireflow.ai.dto.ScoreBreakdown;
import com.hireflow.ai.dto.ScoreBreakdown.ExperiencePart;
import com.hireflow.ai.dto.ScoreBreakdown.SkillPart;
import com.hireflow.ai.dto.SkillGap;
import com.hireflow.ai.dto.SkillMatch;
import com.hireflow.recruitment.dto.JobRequirements;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * The match score, computed in plain Java from the job and the validated resume facts: no I/O, no
 * LLM (CLAUDE.md rule 3, docs/architecture.md §8.4). The same inputs always give the same score.
 *
 * <pre>
 * required skills   weight × matched ÷ listed   (full weight if the job lists none)
 * preferred skills  weight × matched ÷ listed   (full weight if the job lists none)
 * experience        full weight if years ≥ minimum, else weight × years ÷ minimum (no minimum: full)
 * </pre>
 *
 * The explanation is a template filled with these numbers, never LLM text.
 */
@Service
@RequiredArgsConstructor
public class MatchScoringService {

    private final ScoringProperties rubric;
    private final SkillNormalizer normalizer;
    private final Clock clock;

    public MatchResult score(JobRequirements job, ResumeExtraction resume) {
        Map<String, Skill> resumeSkills = new HashMap<>();
        for (Skill skill : resume.skills()) {
            resumeSkills.putIfAbsent(normalizer.normalize(skill.name()), skill);
        }

        List<SkillMatch> matched = new ArrayList<>();
        List<SkillGap> missing = new ArrayList<>();
        SkillPart required = skillPart(job.requiredSkills(), true, rubric.requiredSkillsWeight(), resumeSkills, matched, missing);
        SkillPart preferred = skillPart(job.preferredSkills(), false, rubric.preferredSkillsWeight(), resumeSkills, matched, missing);

        double years = ExperienceCalculator.years(resume.employment(), YearMonth.now(clock));
        ExperiencePart experience = experiencePart(years, job.minExperience());

        ScoreBreakdown breakdown = new ScoreBreakdown(rubric.rubricVersion(), required, preferred, experience);
        double score = round(required.points() + preferred.points() + experience.points());
        return new MatchResult(score, breakdown, List.copyOf(matched), List.copyOf(missing),
                explain(breakdown, missing));
    }

    private SkillPart skillPart(List<String> jobSkills, boolean isRequired, int weight, Map<String, Skill> resumeSkills,
                                List<SkillMatch> matched, List<SkillGap> missing) {
        // A job may list the same skill twice in different spellings; count it once.
        Map<String, String> distinct = new LinkedHashMap<>();
        for (String skill : jobSkills) {
            distinct.putIfAbsent(normalizer.normalize(skill), skill);
        }
        int hits = 0;
        for (Map.Entry<String, String> entry : distinct.entrySet()) {
            Skill found = resumeSkills.get(entry.getKey());
            if (found != null) {
                hits++;
                matched.add(new SkillMatch(entry.getValue(), isRequired, found.evidence()));
            } else {
                missing.add(new SkillGap(entry.getValue(), isRequired));
            }
        }
        int total = distinct.size();
        double points = total == 0 ? weight : round(weight * (double) hits / total);
        return new SkillPart(weight, hits, total, points);
    }

    private ExperiencePart experiencePart(double years, Integer minimum) {
        int weight = rubric.experienceWeight();
        double points = minimum == null || minimum == 0 || years >= minimum
                ? weight
                : round(weight * years / minimum);
        return new ExperiencePart(weight, years, minimum, points);
    }

    /** "Matches 4 of 5 required skills (missing: Kafka). Matches 1 of 2 preferred skills. 2.5 years of …" */
    static String explain(ScoreBreakdown breakdown, List<SkillGap> missing) {
        StringBuilder text = new StringBuilder();
        SkillPart required = breakdown.requiredSkills();
        if (required.total() == 0) {
            text.append("The job lists no required skills.");
        } else {
            text.append("Matches %d of %d required %s".formatted(required.matched(), required.total(),
                    required.total() == 1 ? "skill" : "skills"));
            List<String> gaps = missing.stream().filter(SkillGap::required).map(SkillGap::skill).toList();
            text.append(gaps.isEmpty() ? "." : " (missing: " + String.join(", ", gaps) + ").");
        }
        SkillPart preferred = breakdown.preferredSkills();
        if (preferred.total() > 0) {
            text.append(" Matches %d of %d preferred %s.".formatted(preferred.matched(), preferred.total(),
                    preferred.total() == 1 ? "skill" : "skills"));
        }
        ExperiencePart experience = breakdown.experience();
        String found = experience.years() == 0
                ? "No dated work experience"
                : yearsText(experience.years()) + " of dated work experience";
        text.append(experience.minimum() == null || experience.minimum() == 0
                ? " %s; the job sets no minimum.".formatted(found)
                : " %s against a %d-year minimum.".formatted(found, experience.minimum()));
        return text.toString();
    }

    private static String yearsText(double years) {
        String number = years == Math.floor(years) ? String.valueOf((long) years) : String.valueOf(years);
        return number + (years == 1 ? " year" : " years");
    }

    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }
}
