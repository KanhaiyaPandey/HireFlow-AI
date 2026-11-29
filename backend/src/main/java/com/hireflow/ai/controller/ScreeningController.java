package com.hireflow.ai.controller;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import com.hireflow.ai.dto.BulkScreeningResponse;
import com.hireflow.ai.dto.JobMatch;
import com.hireflow.ai.dto.JobScreeningSummary;
import com.hireflow.ai.dto.ScreeningResponse;
import com.hireflow.common.response.PageResponse;
import com.hireflow.ai.service.ScreeningService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** AI resume screening: request one (202) and poll it, or screen a whole job and read its matching dashboard. */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('HR_ADMIN', 'RECRUITER')")
@Tag(name = "AI screening")
public class ScreeningController {

    private final ScreeningService screeningService;

    @PostMapping("/applications/{id}/screenings")
    @Operation(summary = "Screen the application's resume against its job. Answers 202 at once; poll the "
            + "Location. 422 if the resume has no text, 429 when today's company quota is used")
    public ResponseEntity<ScreeningResponse> start(@PathVariable UUID id) {
        ScreeningResponse screening = screeningService.start(id);
        return ResponseEntity.accepted()
                .location(URI.create("/api/v1/ai/screenings/" + screening.id()))
                .body(screening);
    }

    @GetMapping("/applications/{id}/screenings")
    @Operation(summary = "This application's screenings, newest first")
    public List<ScreeningResponse> forApplication(@PathVariable UUID id) {
        return screeningService.forApplication(id);
    }

    @GetMapping("/ai/screenings/{id}")
    @Operation(summary = "One screening: the score, its breakdown, matched and missing skills and the explanation")
    public ScreeningResponse get(@PathVariable UUID id) {
        return screeningService.get(id);
    }

    // ------------------------------------------------------------ matching dashboard (per job)

    @GetMapping("/ai/jobs/{jobId}/matches")
    @Operation(summary = "A job's applicants with their newest match score. Search candidate name or email; "
            + "sort by matchScore (default, desc; unscored last), candidateName or appliedAt")
    public PageResponse<JobMatch> matches(@PathVariable UUID jobId, @RequestParam(required = false) String q,
                                          Pageable pageable) {
        return screeningService.matches(jobId, q, pageable);
    }

    @GetMapping("/ai/jobs/{jobId}/screening-summary")
    @Operation(summary = "How many of a job's applicants are screened, running, or not screened yet")
    public JobScreeningSummary summary(@PathVariable UUID jobId) {
        return screeningService.summary(jobId);
    }

    @PostMapping("/ai/jobs/{jobId}/screenings")
    @Operation(summary = "Screen this job's applicants that have no completed or running screening: up to 50 per "
            + "request and within today's quota. Resumes without text are skipped")
    public ResponseEntity<BulkScreeningResponse> screenJob(@PathVariable UUID jobId) {
        return ResponseEntity.accepted().body(screeningService.startForJob(jobId));
    }
}
