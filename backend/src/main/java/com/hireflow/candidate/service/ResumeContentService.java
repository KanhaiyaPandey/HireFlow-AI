package com.hireflow.candidate.service;

import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

import com.hireflow.candidate.dto.ResumeContent;
import com.hireflow.candidate.entity.ResumeTextStatus;
import com.hireflow.candidate.repository.ResumeRepository;
import com.hireflow.common.exception.NotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resume text and the cached AI extraction, for the ai module. No permission checks here: callers
 * have already checked that the resume is attached to an application of their company. Depends on
 * nothing outside this module.
 */
@Service
@RequiredArgsConstructor
public class ResumeContentService {

    private final ResumeRepository resumeRepository;
    private final Clock clock;

    @Transactional(readOnly = true)
    public Optional<ResumeContent> find(UUID resumeId) {
        return resumeRepository.findById(resumeId).map(resume -> new ResumeContent(
                resume.getId(),
                resume.getTextStatus() == ResumeTextStatus.EXTRACTED ? resume.getExtractedText() : null,
                resume.getParsedData()));
    }

    /** Caches a validated extraction so screening the same resume against another job costs no LLM call. */
    @Transactional
    public void saveParsedData(UUID resumeId, String json) {
        var resume = resumeRepository.findById(resumeId).orElseThrow(() -> new NotFoundException("Resume", resumeId));
        resume.setParsedData(json);
        resume.setParsedAt(clock.instant());
    }
}
