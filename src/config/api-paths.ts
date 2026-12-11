const AUTHORING_JOBS = "/api/authoring/jobs";
const FILES = "/api/files";
const UPLOADS = `${FILES}/uploads`;

function downloadPath(fileId: string): string {
  return `${FILES}/${encodeURIComponent(fileId)}`;
}

function uploadPath(draftId: string): string {
  return `${UPLOADS}/${encodeURIComponent(draftId)}`;
}

export const API_PATHS = {
  AUTHORING: {
    JOB: (jobId: string): string => `${AUTHORING_JOBS}/${encodeURIComponent(jobId)}`,
    LATEST_JOB: (draftId: string): string => `${AUTHORING_JOBS}?${new URLSearchParams({ draftId })}`,
  },
  RECOMMENDATIONS: {
    JOB: (pathId: string, jobId: string): string =>
      `/api/recommendations/paths/${encodeURIComponent(pathId)}/jobs/${encodeURIComponent(jobId)}`,
  },
  FILES: {
    DOWNLOAD: downloadPath,
    MEDIA: (fileId: string, lessonId: string, enrollmentId?: string): string => {
      const query = new URLSearchParams({ lessonId });
      if (enrollmentId) query.set("enrollmentId", enrollmentId);
      return `${downloadPath(fileId)}/media?${query}`;
    },
    UPLOAD_DOCUMENT: uploadPath,
    UPLOAD_MEDIA: (draftId: string): string => `${uploadPath(draftId)}/media`,
  },
} as const;
