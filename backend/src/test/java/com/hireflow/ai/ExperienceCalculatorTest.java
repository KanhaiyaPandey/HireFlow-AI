package com.hireflow.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.YearMonth;
import java.util.List;

import com.hireflow.ai.dto.ResumeExtraction.Employment;
import com.hireflow.ai.service.ExperienceCalculator;
import org.junit.jupiter.api.Test;

class ExperienceCalculatorTest {

    private static final YearMonth NOW = YearMonth.of(2026, 11);

    private static Employment job(String from, String to) {
        return new Employment("Acme", "Engineer", from, to);
    }

    @Test
    void countsBothEndMonthsAndRoundsToOneDecimal() {
        assertThat(ExperienceCalculator.years(List.of(job("2024-01", "2024-12")), NOW)).isEqualTo(1.0);
        assertThat(ExperienceCalculator.years(List.of(job("2024-01", "2025-06")), NOW)).isEqualTo(1.5);
    }

    @Test
    void aCurrentJobRunsUntilNowAndFutureEndsAreCapped() {
        assertThat(ExperienceCalculator.years(List.of(job("2025-12", null)), NOW)).isEqualTo(1.0);
        assertThat(ExperienceCalculator.years(List.of(job("2025-12", "2030-01")), NOW)).isEqualTo(1.0);
    }

    @Test
    void overlappingJobsCountOnceAndGapsAreNotCounted() {
        List<Employment> jobs = List.of(
                job("2020-01", "2021-12"),   // 24 months
                job("2021-06", "2022-05"),   // overlaps; adds 2022-01..05 = 5
                job("2024-01", "2024-06"));  // after a gap: 6
        assertThat(ExperienceCalculator.years(jobs, NOW)).isEqualTo(Math.round(35 / 12.0 * 10) / 10.0);
    }

    @Test
    void unreadableBackwardsOrMissingDatesAreIgnored() {
        List<Employment> jobs = List.of(job(null, "2024-01"), job("2024-05", "2024-01"), job("soon", null));
        assertThat(ExperienceCalculator.years(jobs, NOW)).isZero();
        assertThat(ExperienceCalculator.years(List.of(), NOW)).isZero();
    }
}
