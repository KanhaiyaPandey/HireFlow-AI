package com.hireflow.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.hireflow.ai.dto.ResumeExtraction;
import com.hireflow.ai.dto.ResumeExtraction.Employment;
import com.hireflow.ai.dto.ResumeExtraction.Skill;
import com.hireflow.ai.port.ResumeExtractor;
import com.hireflow.support.IntegrationTest;
import com.hireflow.support.TestFixtures.CandidateAccount;
import com.hireflow.support.TestFixtures.Tenant;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;

/** The matching dashboard: a job's applicants ranked by their Java-computed score, and bulk screening. */
class JobMatchingIT extends IntegrationTest {

    private record Applicant(UUID applicationId, CandidateAccount candidate) {
    }

    private Applicant apply(UUID jobId, String name) throws Exception {
        CandidateAccount candidate = fixtures.candidate();
        jdbc.update("UPDATE candidates SET name = ? WHERE id = ?", name, candidate.candidateId());
        UUID id = idOf(perform(post("/api/v1/jobs/{id}/apply", jobId), candidate.bearer(),
                Map.of("resumeId", candidate.resumeId())).andExpect(status().isCreated()));
        return new Applicant(id, candidate);
    }

    /** A finished screening written straight to the table, so the ranking checks are exact. */
    private void scored(Tenant company, Applicant applicant, double score, int matched, double years) {
        jdbc.update("""
                INSERT INTO ai_screenings (company_id, application_id, status, match_score, score_breakdown, completed_at, created_at)
                VALUES (?, ?, 'COMPLETED', ?, ?::jsonb, now(), now() - interval '10 minutes')
                """, company.companyId(), applicant.applicationId(), score, """
                {"rubricVersion":"v1","requiredSkills":{"weight":60,"matched":%d,"total":2,"points":0},
                 "preferredSkills":{"weight":20,"matched":0,"total":0,"points":20},
                 "experience":{"weight":20,"years":%s,"minimum":null,"points":20}}
                """.formatted(matched, years));
    }

    private void screening(Tenant company, Applicant applicant, String status) {
        jdbc.update("INSERT INTO ai_screenings (company_id, application_id, status) VALUES (?, ?, ?)",
                company.companyId(), applicant.applicationId(), status);
    }

    private String matches(Tenant company, UUID jobId, String query) throws Exception {
        return body(perform(get("/api/v1/ai/jobs/{id}/matches" + query, jobId), company.recruiter().bearer())
                .andExpect(status().isOk()).andReturn());
    }

    @Test
    void applicantsAreRankedByTheirNewestScoreWithUnscoredOnesLast() throws Exception {
        Tenant company = fixtures.newTenant();
        UUID jobId = fixtures.publishedJob(company, "Ranked Job");
        Applicant low = apply(jobId, "Lata Low");
        Applicant high = apply(jobId, "Hari High");
        Applicant running = apply(jobId, "Ravi Running");
        Applicant never = apply(jobId, "Nina Never");
        Applicant failedLater = apply(jobId, "Farah Failed-Later");
        scored(company, low, 40, 1, 1.5);
        scored(company, high, 90, 2, 4.0);
        screening(company, running, "PENDING");
        scored(company, failedLater, 65, 1, 2.0);
        screening(company, failedLater, "FAILED"); // a later failed run doesn't hide the earlier score

        String json = matches(company, jobId, "");
        assertThat((List<String>) JsonPath.read(json, "$.content[*].candidateName"))
                .startsWith("Hari High", "Farah Failed-Later", "Lata Low")
                .containsExactlyInAnyOrder("Hari High", "Farah Failed-Later", "Lata Low", "Ravi Running", "Nina Never");
        assertThat((Integer) JsonPath.read(json, "$.totalElements")).isEqualTo(5);
        assertThat(((Number) JsonPath.read(json, "$.content[0].score.matchScore")).doubleValue()).isEqualTo(90.0);
        assertThat((Integer) JsonPath.read(json, "$.content[0].score.requiredMatched")).isEqualTo(2);
        assertThat((Integer) JsonPath.read(json, "$.content[0].score.requiredTotal")).isEqualTo(2);
        assertThat(((Number) JsonPath.read(json, "$.content[0].score.experienceYears")).doubleValue()).isEqualTo(4.0);
        assertThat((String) JsonPath.read(json, "$.content[0].applicationStatus")).isEqualTo("APPLIED");
        assertThat((String) JsonPath.read(json, "$.content[1].latest.status")).isEqualTo("FAILED");
        assertThat((Object) JsonPath.read(json, "$.content[1].score")).isNotNull();

        // Ascending still keeps the unscored at the bottom.
        String ascending = matches(company, jobId, "?sort=matchScore,asc");
        assertThat((List<String>) JsonPath.read(ascending, "$.content[*].candidateName"))
                .startsWith("Lata Low", "Farah Failed-Later", "Hari High");

        perform(get("/api/v1/ai/jobs/{id}/screening-summary", jobId), company.hrAdmin().bearer())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applicants").value(5))
                .andExpect(jsonPath("$.screened").value(3))
                .andExpect(jsonPath("$.running").value(1))
                .andExpect(jsonPath("$.notScreened").value(1));
    }

    @Test
    void searchSortAndPagingWork() throws Exception {
        Tenant company = fixtures.newTenant();
        UUID jobId = fixtures.publishedJob(company, "Search Job");
        apply(jobId, "Zoya Zed");
        apply(jobId, "Aman Apte");
        apply(jobId, "Meera Mid");

        assertThat((List<String>) JsonPath.read(matches(company, jobId, "?sort=candidateName,asc"), "$.content[*].candidateName"))
                .containsExactly("Aman Apte", "Meera Mid", "Zoya Zed");
        assertThat((List<String>) JsonPath.read(matches(company, jobId, "?q=meera"), "$.content[*].candidateName"))
                .containsExactly("Meera Mid");
        String page = matches(company, jobId, "?sort=candidateName,asc&size=2&page=1");
        assertThat((List<String>) JsonPath.read(page, "$.content[*].candidateName")).containsExactly("Zoya Zed");
        assertThat((Integer) JsonPath.read(page, "$.totalPages")).isEqualTo(2);

        perform(get("/api/v1/ai/jobs/{id}/matches?sort=email,asc", jobId), company.recruiter().bearer())
                .andExpect(status().isBadRequest());
    }

    @Test
    void screeningAJobQueuesOnlyTheUnscreenedSkipsResumesWithoutTextAndStopsAtTheQuota() throws Exception {
        Tenant company = fixtures.newTenant();
        UUID jobId = fixtures.publishedJob(company, "Bulk Job");
        Applicant done = apply(jobId, "Already Done");
        Applicant scanned = apply(jobId, "Scanned Resume");
        Applicant fresh1 = apply(jobId, "Fresh One");
        Applicant fresh2 = apply(jobId, "Fresh Two");
        Applicant fresh3 = apply(jobId, "Fresh Three");
        scored(company, done, 80, 2, 3);
        jdbc.update("UPDATE resumes SET extracted_text = NULL, text_status = 'EMPTY' WHERE id = ?", scanned.candidate().resumeId());
        // The test quota is 5 a day; one is used by "Already Done", two more by earlier failed runs.
        screening(company, fresh1, "FAILED");
        screening(company, fresh2, "FAILED");
        when(resumeExtractor.extract(anyString())).thenReturn(new ResumeExtractor.Result(new ResumeExtraction(
                "X", null, null, null, List.of(new Skill("Java", "Java and Spring Boot developer")), List.of(),
                List.of(new Employment("Acme", "Dev", "2022-01", null)), List.of(), List.of(), null),
                "gemini-test", "resume-extraction-v1"));

        perform(post("/api/v1/ai/jobs/{id}/screenings", jobId), company.recruiter().bearer())
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.started").value(2))
                .andExpect(jsonPath("$.noText").value(1))
                .andExpect(jsonPath("$.overQuota").value(1))
                .andExpect(jsonPath("$.moreWaiting").value(false));

        awaitNoneRunning(company, jobId);
        String json = matches(company, jobId, "");
        assertThat((List<String>) JsonPath.read(json, "$.content[?(@.score != null)].candidateName"))
                .hasSize(3).contains("Already Done");
        verify(resumeExtractor, times(2)).extract(anyString()); // one per newly screened resume
    }

    @Test
    void anotherCompanySeesNoneOfThisJobsMatches() throws Exception {
        Tenant company = fixtures.newTenant();
        UUID jobId = fixtures.publishedJob(company, "Private Job");
        apply(jobId, "Someone");
        Tenant other = fixtures.newTenant();

        perform(get("/api/v1/ai/jobs/{id}/matches", jobId), other.recruiter().bearer()).andExpect(status().isNotFound());
        perform(get("/api/v1/ai/jobs/{id}/screening-summary", jobId), other.hrAdmin().bearer()).andExpect(status().isNotFound());
        perform(post("/api/v1/ai/jobs/{id}/screenings", jobId), other.recruiter().bearer()).andExpect(status().isNotFound());
        perform(get("/api/v1/ai/jobs/{id}/matches", jobId), fixtures.employee(company).bearer()).andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM ai_screenings WHERE company_id = ?", Long.class,
                other.companyId())).isZero();
    }

    private void awaitNoneRunning(Tenant company, UUID jobId) throws Exception {
        for (int i = 0; i < 100; i++) {
            String summary = body(perform(get("/api/v1/ai/jobs/{id}/screening-summary", jobId), company.recruiter().bearer())
                    .andReturn());
            if ((Integer) JsonPath.read(summary, "$.running") == 0) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Screenings still running");
    }
}
