package com.hireflow.ai.controller;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import com.hireflow.ai.dto.ScreeningResponse;
import com.hireflow.ai.service.ScreeningService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** AI resume screening: request one (202), then poll it until COMPLETED or FAILED. */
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
}
