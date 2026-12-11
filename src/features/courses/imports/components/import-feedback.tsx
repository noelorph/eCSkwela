import { CourseFailureReference } from "@/src/features/courses/shared/components/course-action-form";
import type { ImportRequestError } from "../api/read-import-request-error";

const warningMessages: Record<string, string> = {
  invalid_pdf: "The PDF could not be read.",
  pdf_page_limit: "The PDF exceeds the 30-page limit.",
  pdf_parser_limit: "The PDF exceeds the processing limit.",
  pdf_character_limit: "The extracted text exceeds the 100,000-character limit.",
  pdf_parser_warning: "Check the extracted text against the original to make sure it is complete.",
  unreadable_page: "Text could not be recovered from this page.",
  invalid_office_document: "The Office document could not be read.",
  protected_document: "Remove the document protection before importing it.",
  office_expansion_limit: "The expanded document exceeds the 100 MiB limit.",
  pptx_slide_limit: "The presentation exceeds the 50-slide limit.",
  document_byte_limit: "The document exceeds the 10 MiB limit.",
  document_character_limit: "The extracted text exceeds the 100,000-character limit.",
  office_parser_warning: "Check the extracted text against the original to make sure it is complete.",
  unreadable_slide: "Text could not be recovered from this slide.",
  unreadable_section: "Text could not be recovered from this section.",
  unreadable_image: "Text could not be recovered from an image. Check the original.",
};

function warningMessage(code: string): string {
  return Object.hasOwn(warningMessages, code) ? warningMessages[code] : "Check the extracted text against the original.";
}

export function ImportWarnings({ warnings, id }: { warnings: string[]; id?: string }) {
  if (!warnings.length) return null;
  return (
    <ul id={id} className="list-disc space-y-1 pl-5 text-sm [overflow-wrap:anywhere]">
      {warnings.map((warning, index) => <li key={index}>{warningMessage(warning)}</li>)}
    </ul>
  );
}

export function ImportRecovery({ trouble, guidance = trouble.code === "STALE_REVISION" || trouble.code === "UNAVAILABLE"
  ? trouble.message : undefined }: { trouble: ImportRequestError; guidance?: string }) {
  if (!trouble.request_id && !guidance) return null;
  return (
    <div className="text-sm [overflow-wrap:anywhere]">
      {guidance && <p>{guidance}</p>}
      {trouble.request_id && <CourseFailureReference reference={trouble.request_id} />}
    </div>
  );
}
