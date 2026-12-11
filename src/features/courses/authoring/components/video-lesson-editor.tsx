import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import { Field } from "@/src/components/ui/field";
import { VideoLesson } from "@/src/features/learning/study/components/video-lesson";
import { formClasses } from "@/src/components/ui/field";
import { useDelayedPending } from "@/src/components/ui/pending-status";
import type { SelectedMedia } from "./course-working-copy";

const mediaTypes = { video: "video/mp4", caption: "text/vtt" } as const;
export type LessonMedia = keyof typeof mediaTypes;

export interface PendingLessonMedia {
  file: File;
  error?: string;
}

const uploadReceipt = z.object({
  id: z.uuid(),
  kind: z.enum(["video", "caption"]),
  original_filename: z.string(),
  media_type: z.enum(["video/mp4", "text/vtt"]),
  byte_size: z.number().int().positive(),
});

const uploadError = z.object({
  message: z.string(),
  request_id: z.string(),
  field_errors: z.object({ file: z.string().optional() }).optional(),
});

export async function uploadLessonMedia(draftId: string, kind: LessonMedia, file: File): Promise<
  { id: string } | { error: string }
> {
  try {
    const response = await fetch(API_PATHS.FILES.UPLOAD_MEDIA(draftId), {
      method: "POST",
      headers: { "Content-Type": mediaTypes[kind], "X-File-Name": encodeURIComponent(file.name) },
      body: file,
    });
    const payload: unknown = await response.json();
    if (response.status === 201) {
      const receipt = uploadReceipt.safeParse(payload);
      if (receipt.success && receipt.data.kind === kind && receipt.data.media_type === mediaTypes[kind]) {
        return { id: receipt.data.id };
      }
    } else {
      const failure = uploadError.safeParse(payload);
      if (failure.success) return {
        error: `${failure.data.field_errors?.file ?? failure.data.message} Reference ${failure.data.request_id}.`,
      };
    }
  } catch {
    // Keep the browser selection available for the next save.
  }
  return { error: "Upload could not be confirmed. Check your connection, then try saving again." };
}

interface SavedVideoLesson {
  id: string;
  title: string | null;
  video_file_id?: string | null;
  caption_file_id?: string | null;
  transcript_markdown?: string | null;
}

export function VideoLessonEditor({
  title, transcript, savedLesson, files, selections, needsFirstSave, saving, onTitleChange, onTranscriptChange, onSelect,
}: {
  title: string;
  transcript: string;
  savedLesson?: SavedVideoLesson;
  files?: Partial<Record<LessonMedia, PendingLessonMedia>>;
  selections?: SelectedMedia;
  needsFirstSave: boolean;
  saving: boolean;
  onTitleChange: (title: string) => void;
  onTranscriptChange: (transcript: string) => void;
  onSelect: (kind: LessonMedia, file: File) => void;
}) {
  const showUploadProgress = useDelayedPending(saving);
  return (
    <fieldset className="grid min-w-0 gap-4 rounded-xl border border-border-strong p-4">
      <legend className="px-1 text-lg font-semibold">Video lesson</legend>
      <Field id="lesson-title" label="Lesson title" value={title} onChange={(event) => onTitleChange(event.target.value)} />
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {(["video", "caption"] as const).map((kind) => {
          const file = files?.[kind];
          const selection = selections?.[kind];
          const id = `lesson-${kind}`;
          const saved = kind === "video" ? savedLesson?.video_file_id : savedLesson?.caption_file_id;
          return (
            <div key={kind} className="grid min-w-0 gap-1">
              <Field id={id} type="file" label={kind === "video" ? "MP4 video" : "WebVTT captions"}
                accept={kind === "video" ? ".mp4,video/mp4" : ".vtt,text/vtt"}
                hint={kind === "video" ? "MP4 up to 25 MiB." : "WebVTT (.vtt) with timed captions."}
                error={file?.error} aria-describedby={`${id}-status`} disabled={needsFirstSave}
                className="min-h-11 min-w-0 max-w-full"
                onChange={(event) => {
                  const selected = event.currentTarget.files?.[0];
                  if (selected) {
                    onSelect(kind, selected);
                    event.currentTarget.value = "";
                  }
                }} />
              <p id={`${id}-status`} className="text-sm text-muted-foreground [overflow-wrap:anywhere]" role="status">
                {needsFirstSave ? "Save draft to add lesson files." : selection
                  ? `${selection.name} · ${selection.uploadedId ? "Uploaded. Save draft to attach." : file
                    ? showUploadProgress ? "Uploading with this draft" : "Selected. Save draft to upload and attach."
                    : "Select this file again to attach it to this lesson."}`
                  : saved ? "Saved to this lesson." : "No file saved."}
              </p>
            </div>
          );
        })}
      </div>
      <div className={formClasses.field}>
        <label htmlFor="lesson-transcript">Descriptive transcript</label>
        <textarea id="lesson-transcript" rows={8} value={transcript} aria-describedby="lesson-transcript-hint"
          onChange={(event) => onTranscriptChange(event.target.value)} />
        <p id="lesson-transcript-hint">Include spoken words, meaningful sounds and essential visual information. Markdown is supported.</p>
      </div>
      <div className="grid min-w-0 gap-3 rounded-xl border border-border-strong bg-background p-4">
        <p className="font-semibold">Saved video preview</p>
        {savedLesson?.video_file_id
          ? <VideoLesson key={`${savedLesson.id}/${savedLesson.video_file_id}/${savedLesson.caption_file_id}`}
            lessonId={savedLesson.id} videoFileId={savedLesson.video_file_id} captionFileId={savedLesson.caption_file_id}
            transcript={savedLesson.transcript_markdown} label={`Preview ${savedLesson.title?.trim() || "video lesson"}`} />
          : <p className="text-sm text-muted-foreground">Save this lesson with an MP4 to preview it here.</p>}
      </div>
    </fieldset>
  );
}
