import { API_PATHS } from "@/src/config/api-paths";
import type { ExtractionReview } from "@/src/infrastructure/processing/import-contract";
import text from "@/src/components/ui/text.module.css";

type SourceSegment = ExtractionReview["segments"][number];
type SourceLocation = Pick<SourceSegment, "position" | "page_number" | "slide_number">;
type SavedSource = SourceLocation & {
  source_file_id: string;
  original_filename: string;
  confirmed_text: string;
  source_review_revision: number;
  method: Exclude<SourceSegment["method"], "unreadable">;
};

export function sourceLocation({ page_number, slide_number, position }: SourceLocation): string {
  if (page_number !== null) return `Page ${page_number}`;
  if (slide_number !== null) return `Slide ${slide_number}`;
  return `Section ${position}`;
}

export const SOURCE_METHOD_LABELS = {
  native: "Native text",
  ocr: "OCR text",
  unreadable: "Unreadable",
} satisfies Record<SourceSegment["method"], string>;

export function LessonSourceDetails({ sources }: { sources: readonly SavedSource[] }) {
  return (
    <details className="min-w-0 rounded-xl border border-border-strong bg-background px-4">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary underline underline-offset-2">
        View lesson source
      </summary>
      <ul className="grid gap-4 pb-4" role="list">
        {sources.map((source) => (
          <li key={`${source.source_file_id}-${source.position}`}
            className="grid min-w-0 gap-2 [overflow-wrap:anywhere]">
            <h2 className="font-semibold">{source.original_filename}</h2>
            <p className="text-sm text-muted-foreground">
              {sourceLocation(source)} · {SOURCE_METHOD_LABELS[source.method]} · Confirmed revision {source.source_review_revision}
            </p>
            <p className="whitespace-pre-wrap">{source.confirmed_text}</p>
            <a className={`${text.textLink} justify-self-start`} href={API_PATHS.FILES.DOWNLOAD(source.source_file_id)}
              download={source.original_filename}>Download original</a>
          </li>
        ))}
      </ul>
    </details>
  );
}
