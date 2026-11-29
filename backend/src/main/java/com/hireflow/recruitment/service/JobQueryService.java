package com.hireflow.recruitment.service;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.hireflow.recruitment.dto.JobRequirements;
import com.hireflow.recruitment.dto.OpenJob;
import com.hireflow.recruitment.repository.JobRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-only job lookups for the application and ai modules. Depends on nothing outside this module. */
@Service
@RequiredArgsConstructor
public class JobQueryService {

    private final JobRepository jobRepository;

    /** A job of this company that isn't CLOSED: recruiters may source candidates into drafts too. */
    @Transactional(readOnly = true)
    public Optional<OpenJob> findSourceableJob(UUID companyId, UUID jobId) {
        return jobRepository.findByIdAndCompanyId(jobId, companyId)
                .filter(job -> job.getStatus() != com.hireflow.recruitment.entity.JobStatus.CLOSED)
                .map(job -> new OpenJob(job.getId(), job.getCompanyId(), job.getTitle()));
    }

    /** Present only if the job is PUBLISHED and its company is ACTIVE. */
    @Transactional(readOnly = true)
    public Optional<OpenJob> findOpenJob(UUID jobId) {
        return jobRepository.findOpenJob(jobId)
                .map(job -> new OpenJob(job.getId(), job.getCompanyId(), job.getTitle()));
    }

    /** The skills and experience a job of this company asks for, in any status. */
    @Transactional(readOnly = true)
    public Optional<JobRequirements> findRequirements(UUID companyId, UUID jobId) {
        return jobRepository.findByIdAndCompanyId(jobId, companyId)
                .map(job -> new JobRequirements(job.getId(), job.getTitle(), List.copyOf(job.getRequiredSkills()),
                        List.copyOf(job.getPreferredSkills()), job.getMinExperience(), job.getMaxExperience()));
    }
}
