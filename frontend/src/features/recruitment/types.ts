/** Mirrors application.entity.ApplicationStatus */
export type ApplicationStatus = 'APPLIED' | 'SCREENING' | 'SHORTLISTED' | 'INTERVIEW_SCHEDULED' | 'SELECTED' | 'REJECTED'

export type ApplicationSource = 'CANDIDATE' | 'RECRUITER'

/** Mirrors application.dto.ApplicationResponse (staff view) */
export interface Application {
  id: string
  jobId: string
  jobTitle: string
  candidateId: string
  candidateName: string
  candidateEmail: string
  resumeId: string
  status: ApplicationStatus
  source: ApplicationSource
  appliedAt: string
  updatedAt: string
  /** The moves the pipeline allows from `status`, in pipeline order; empty once final. */
  allowedNextStatuses: ApplicationStatus[]
}

/** Mirrors application.dto.MyApplicationResponse (candidate view) */
export interface MyApplication {
  id: string
  jobId: string
  jobTitle: string
  companyName: string
  status: ApplicationStatus
  appliedAt: string
  updatedAt: string
}

/** Mirrors application.dto.StatusHistoryResponse; oldStatus is null for the submission itself. */
export interface StatusHistoryEntry {
  id: string
  oldStatus: ApplicationStatus | null
  newStatus: ApplicationStatus
  changedBy: string | null
  changedByName: string | null
  reason: string | null
  createdAt: string
}

/** Mirrors application.dto.NoteResponse */
export interface Note {
  id: string
  authorId: string
  authorName: string
  body: string
  createdAt: string
}

/** Sort keys ApplicationService's SortWhitelist accepts. */
export type ApplicationSortKey = 'appliedAt' | 'updatedAt' | 'status' | 'candidateName' | 'jobTitle'

/** Mirrors recruitment.entity.JobStatus */
export type JobStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED'

/** Mirrors recruitment.entity.EmploymentType */
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP'

/** Mirrors recruitment.dto.JobResponse. Salaries arrive as JSON numbers (BigDecimal). */
export interface Job {
  id: string
  title: string
  description: string
  requiredSkills: string[]
  preferredSkills: string[]
  minExperience: number | null
  maxExperience: number | null
  employmentType: EmploymentType
  location: string | null
  salaryMin: number | null
  salaryMax: number | null
  status: JobStatus
  publishedAt: string | null
  applicationCount: number
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

/** Sort keys JobService's SortWhitelist accepts. */
export type JobSortKey = 'title' | 'createdAt' | 'publishedAt' | 'status'

/** Mirrors candidate.dto.CandidateResponse */
export interface Candidate {
  id: string
  name: string
  email: string
  phone: string | null
  location: string | null
  profileSummary: string | null
  /** false for people a recruiter added from a resume who haven't signed up. */
  hasAccount: boolean
  createdAt: string
  updatedAt: string
}

/** Mirrors candidate.dto.ResumeLinkResponse: a short-lived signed download URL. */
export interface ResumeLink {
  url: string
  fileName: string
  expiresAt: string
}
