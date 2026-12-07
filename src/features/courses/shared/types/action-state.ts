export type CourseActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      code: "AUTHENTICATION_REQUIRED" | "PERMISSION_DENIED" | "INVALID_INPUT" | "STALE_REVISION" | "QUEUE_FULL" | "UNAVAILABLE";
      message: string;
      request_id: string;
      field_errors?: Record<string, string>;
      recovery?: "reload";
    };
