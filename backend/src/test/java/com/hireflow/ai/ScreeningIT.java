package com.hireflow.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.hireflow.ai.dto.ResumeExtraction;
import com.hireflow.ai.dto.ResumeExtraction.Employment;
import com.hireflow.ai.dto.ResumeExtraction.Skill;
import com.hireflow.ai.port.ExtractionException;
import com.hireflow.ai.port.ResumeExtractor;
import com.hireflow.support.IntegrationTest;
import com.hireflow.support.TestFixtures.CandidateAccount;
import com.hireflow.support.TestFixtures.Tenant;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;

/**
 * AI screening end to end, with the LLM port mocked. The fixture resume's text is
 * "Java and Spring Boot developer" and the fixture job requires Java and Spring Boot.
 */
class ScreeningIT extends IntegrationTest {

    @org.springframework.beans.factory.annotation.Autowired
    private com.hireflow.ai.service.ScreeningSweeper sweeper;

    private static final String MODEL = "gemini-test";
    private static final String PROMPT = "resume-extraction-v1";

    private record Setup(Tenant company, UUID applicationId, UUID resumeId) {
    }

    private Setup applied() throws Exception {
        Tenant company = fixtures.newTenant();
        CandidateAccount candidate = fixtures.candidate();
        UUID jobId = fixtures.publishedJob(company, "Backend Engineer");
        UUID applicationId = idOf(perform(post("/api/v1/jobs/{id}/apply", jobId), candidate.bearer(),
                Map.of("resumeId", candidate.resumeId())).andExpect(status().isCreated()));
        return new Setup(company, applicationId, candidate.resumeId());
    }

    private static ResumeExtractor.Result facts(List<Skill> skills, Double statedYears) {
        return new ResumeExtractor.Result(new ResumeExtraction("Test Candidate", null, null, statedYears, skills,
                List.of(), List.of(new Employment("Acme", "Developer", "2020-01", null)), List.of(), List.of(),
                "Backend developer."), MODEL, PROMPT);
    }

    private static ResumeExtractor.Result goodFacts() {
        return facts(List.of(new Skill("Java", "Java and Spring Boot developer"),
                new Skill("Spring Boot", "Spring Boot developer")), 6.0);
    }

    private UUID start(Setup setup) throws Exception {
        return idOf(perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()),
                setup.company().recruiter().bearer()).andExpect(status().isAccepted()));
    }

    /** Polls like the UI does, until the screening leaves PENDING. */
    private String awaitFinished(UUID screeningId, String bearer) throws Exception {
        for (int i = 0; i < 100; i++) {
            String json = body(perform(get("/api/v1/ai/screenings/{id}", screeningId), bearer)
                    .andExpect(status().isOk()).andReturn());
            if (!"PENDING".equals(JsonPath.read(json, "$.status"))) {
                return json;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Screening " + screeningId + " is still PENDING");
    }

    @Test
    void screeningAnswers202AtOnceThenCompletesWithAScoreComputedInJava() throws Exception {
        Setup setup = applied();
        when(resumeExtractor.extract(anyString())).thenReturn(goodFacts());

        String location = perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()),
                setup.company().recruiter().bearer())
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.matchScore").doesNotExist())
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(header().string("Location", org.hamcrest.Matchers.startsWith("/api/v1/ai/screenings/")))
                .andReturn().getResponse().getHeader("Location");
        UUID id = UUID.fromString(location.substring(location.lastIndexOf('/') + 1));

        String done = awaitFinished(id, setup.company().hrAdmin().bearer());
        assertThat((String) JsonPath.read(done, "$.status")).isEqualTo("COMPLETED");
        assertThat(((Number) JsonPath.read(done, "$.matchScore")).doubleValue()).isEqualTo(100.0);
        assertThat((String) JsonPath.read(done, "$.scoreBreakdown.rubricVersion")).isEqualTo("v1");
        assertThat((List<String>) JsonPath.read(done, "$.matchedSkills[*].skill")).containsExactly("Java", "Spring Boot");
        assertThat((String) JsonPath.read(done, "$.matchedSkills[0].evidence")).isEqualTo("Java and Spring Boot developer");
        assertThat((List<?>) JsonPath.read(done, "$.missingSkills")).isEmpty();
        assertThat((String) JsonPath.read(done, "$.explanation")).startsWith("Matches 2 of 2 required skills.");
        assertThat((String) JsonPath.read(done, "$.modelName")).isEqualTo(MODEL);
        assertThat((String) JsonPath.read(done, "$.promptVersion")).isEqualTo(PROMPT);
        assertThat((String) JsonPath.read(done, "$.completedAt")).isNotBlank();

        // AI never moves the application (CLAUDE.md rule 3), and the extraction is cached on the resume.
        assertThat(jdbc.queryForObject("SELECT status FROM applications WHERE id = ?", String.class, setup.applicationId()))
                .isEqualTo("APPLIED");
        assertThat(jdbc.queryForObject("SELECT parsed_data ->> 'promptVersion' FROM resumes WHERE id = ?", String.class,
                setup.resumeId())).isEqualTo(PROMPT);

        perform(get("/api/v1/applications/{id}/screenings", setup.applicationId()), setup.company().recruiter().bearer())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id.toString()));
    }

    @Test
    void screeningTheSameResumeAgainUsesTheCacheNotTheLlm() throws Exception {
        Setup setup = applied();
        when(resumeExtractor.extract(anyString())).thenReturn(goodFacts());

        awaitFinished(start(setup), setup.company().recruiter().bearer());
        String second = awaitFinished(start(setup), setup.company().recruiter().bearer());

        assertThat((String) JsonPath.read(second, "$.status")).isEqualTo("COMPLETED");
        verify(resumeExtractor, times(1)).extract(anyString());
    }

    @Test
    void invalidAiOutputIsRetriedOnceThenTheScreeningFails() throws Exception {
        Setup setup = applied();
        ResumeExtractor.Result impossible = facts(List.of(), 99.0); // breaks @DecimalMax("60")
        when(resumeExtractor.extract(anyString())).thenReturn(impossible);

        String done = awaitFinished(start(setup), setup.company().recruiter().bearer());

        assertThat((String) JsonPath.read(done, "$.status")).isEqualTo("FAILED");
        assertThat((String) JsonPath.read(done, "$.errorMessage")).isEqualTo("The AI couldn't read this resume reliably.");
        assertThat((Object) JsonPath.read(done, "$.matchScore")).isNull();
        verify(resumeExtractor, times(2)).extract(anyString());
        assertThat(jdbc.queryForObject("SELECT parsed_data IS NULL FROM resumes WHERE id = ?", Boolean.class,
                setup.resumeId())).isTrue();
    }

    @Test
    void oneBadReplyThenAGoodOneStillCompletes() throws Exception {
        Setup setup = applied();
        when(resumeExtractor.extract(anyString()))
                .thenThrow(new ExtractionException(ExtractionException.Reason.INVALID_OUTPUT, "not JSON", null))
                .thenReturn(goodFacts());

        String done = awaitFinished(start(setup), setup.company().recruiter().bearer());

        assertThat((String) JsonPath.read(done, "$.status")).isEqualTo("COMPLETED");
        verify(resumeExtractor, times(2)).extract(anyString());
    }

    @Test
    void anUnreachableProviderFailsWithAMessageTheUserCanActOn() throws Exception {
        Setup setup = applied();
        when(resumeExtractor.extract(anyString()))
                .thenThrow(new ExtractionException(ExtractionException.Reason.PROVIDER_ERROR, "timeout", null));

        String done = awaitFinished(start(setup), setup.company().recruiter().bearer());

        assertThat((String) JsonPath.read(done, "$.status")).isEqualTo("FAILED");
        assertThat((String) JsonPath.read(done, "$.errorMessage"))
                .isEqualTo("The AI service didn't respond. Try again in a few minutes.");
    }

    @Test
    void skillsWithoutEvidenceInTheResumeDoNotCount() throws Exception {
        Setup setup = applied();
        // "Spring Boot" is claimed with a quote that isn't in the resume, e.g. injected or hallucinated.
        when(resumeExtractor.extract(anyString())).thenReturn(facts(List.of(
                new Skill("Java", "Java and Spring Boot developer"),
                new Skill("Spring Boot", "Ten years leading Spring Boot teams")), null));

        String done = awaitFinished(start(setup), setup.company().recruiter().bearer());

        assertThat((List<String>) JsonPath.read(done, "$.missingSkills[*].skill")).containsExactly("Spring Boot");
        assertThat(((Number) JsonPath.read(done, "$.scoreBreakdown.requiredSkills.points")).doubleValue()).isEqualTo(30.0);
    }

    @Test
    void aResumeWithoutTextIs422AndNothingIsQueued() throws Exception {
        Setup setup = applied();
        jdbc.update("UPDATE resumes SET extracted_text = NULL, text_status = 'EMPTY' WHERE id = ?", setup.resumeId());

        perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()), setup.company().recruiter().bearer())
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("no readable text")));
        assertThat(countScreenings(setup)).isZero();
        verify(resumeExtractor, never()).extract(anyString());
    }

    @Test
    void theDailyCompanyQuotaIs429() throws Exception {
        Setup setup = applied();
        for (int i = 0; i < 5; i++) { // the test quota is 5
            jdbc.update("INSERT INTO ai_screenings (company_id, application_id, status) VALUES (?, ?, 'FAILED')",
                    setup.company().companyId(), setup.applicationId());
        }

        perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()), setup.company().recruiter().bearer())
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.type").value("/problems/quota-exceeded"));
    }

    @Test
    void aSecondClickReturnsTheRunningScreeningAndTheSweeperClosesLostOnes() throws Exception {
        Setup setup = applied();
        UUID running = jdbc.queryForObject("""
                INSERT INTO ai_screenings (company_id, application_id, status) VALUES (?, ?, 'PENDING') RETURNING id
                """, UUID.class, setup.company().companyId(), setup.applicationId());

        assertThat(start(setup)).isEqualTo(running);

        // Started an hour ago and never finished (e.g. the server restarted): the sweeper closes it.
        jdbc.update("UPDATE ai_screenings SET created_at = now() - interval '1 hour' WHERE id = ?", running);
        assertThat(sweeper.failLostScreenings()).isPositive();
        assertThat(jdbc.queryForObject("SELECT status FROM ai_screenings WHERE id = ?", String.class, running))
                .isEqualTo("FAILED");

        when(resumeExtractor.extract(anyString())).thenReturn(goodFacts());
        UUID replacement = start(setup);
        assertThat(replacement).isNotEqualTo(running);
        awaitFinished(replacement, setup.company().recruiter().bearer());
    }

    @Test
    void anotherCompanyCannotScreenListOrReadThisCompanysScreenings() throws Exception {
        Setup setup = applied();
        when(resumeExtractor.extract(anyString())).thenReturn(goodFacts());
        UUID id = start(setup);
        awaitFinished(id, setup.company().recruiter().bearer());
        Tenant other = fixtures.newTenant();

        perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()), other.recruiter().bearer())
                .andExpect(status().isNotFound());
        perform(get("/api/v1/applications/{id}/screenings", setup.applicationId()), other.hrAdmin().bearer())
                .andExpect(status().isNotFound());
        perform(get("/api/v1/ai/screenings/{id}", id), other.recruiter().bearer())
                .andExpect(status().isNotFound());
        assertThat(countScreenings(setup)).isEqualTo(1);
    }

    @Test
    void onlyHrAdminsAndRecruitersMayScreen() throws Exception {
        Setup setup = applied();

        perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()),
                fixtures.employee(setup.company()).bearer()).andExpect(status().isForbidden());
        perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()),
                fixtures.candidate().bearer()).andExpect(status().isForbidden());
        perform(post("/api/v1/applications/{id}/screenings", setup.applicationId()), null)
                .andExpect(status().isUnauthorized());
    }

    private long countScreenings(Setup setup) {
        return jdbc.queryForObject("SELECT count(*) FROM ai_screenings WHERE application_id = ?", Long.class,
                setup.applicationId());
    }
}
