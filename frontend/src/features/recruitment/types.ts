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

/** Mirrors ai.entity.ScreeningStatus */
export type ScreeningStatus = 'PENDING' | 'COMPLETED' | 'FAILED'

/** Mirrors ai.dto.ScoreBreakdown: how the Java rubric made the score. */
export interface ScoreBreakdown {
  rubricVersion: string
  requiredSkills: SkillPart
  preferredSkills: SkillPart
  experience: { weight: number; years: number; minimum: number | null; points: number }
}

/** `total` is 0 when the job lists none (which earns the full weight). */
export interface SkillPart {
  weight: number
  matched: number
  total: number
  points: number
}

/** Mirrors ai.dto.ScreeningResponse. Only id, status and createdAt are set while PENDING. */
export interface Screening {
  id: string
  applicationId: string
  status: ScreeningStatus
  matchScore: number | null
  scoreBreakdown: ScoreBreakdown | null
  /** Job skills found in the resume, with the resume's own words as evidence. */
  matchedSkills: { skill: string; required: boolean; evidence: string }[] | null
  missingSkills: { skill: string; required: boolean }[] | null
  explanation: string | null
  modelName: string | null
  promptVersion: string | null
  errorMessage: string | null
  createdAt: string
  completedAt: string | null
}

/** Mirrors ai.dto.JobMatch: one applicant on the matching dashboard. */
export interface JobMatch {
  applicationId: string
  candidateId: string
  candidateName: string
  candidateEmail: string
  applicationStatus: ApplicationStatus
  appliedAt: string
  /** The newest screening of any status; null if never screened. */
  latest: { id: string; status: ScreeningStatus } | null
  /** The newest completed screening's result; a later failed run doesn't hide it. */
  score: {
    screeningId: string
    matchScore: number
    requiredMatched: number
    requiredTotal: number
    experienceYears: number
    screenedAt: string
  } | null
}

/** Sort keys the matches endpoint accepts. */
export type JobMatchSortKey = 'matchScore' | 'candidateName' | 'appliedAt'

/** Mirrors ai.dto.JobScreeningSummary */
export interface JobScreeningSummary {
  jobId: string
  applicants: number
  screened: number
  running: number
  notScreened: number
}

/** Mirrors ai.dto.BulkScreeningResponse */
export interface BulkScreeningResult {
  started: number
  noText: number
  overQuota: number
  moreWaiting: boolean
}
