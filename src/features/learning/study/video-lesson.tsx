"use client";

import { useCallback, useRef, useState } from "react";
import { LessonMarkdown } from "@/src/features/courses/shared/components/lesson-markdown";
import { buttonClass } from "@/src/components/ui/button";

export function VideoLesson({ lessonId, videoFileId, captionFileId, transcript, label, enrollmentId }: {
  lessonId: string;
  videoFileId: string | null;
  captionFileId?: string | null;
  transcript?: string | null;
  label: string;
  enrollmentId?: string;
}) {
  const [error, setError] = useState<"video" | "captions" | null>(null);
  const [captionAttempt, setCaptionAttempt] = useState(0);
  const player = useRef<HTMLVideoElement>(null);
  const captionMode = useRef<TextTrackMode>(undefined);
  const hasTranscript = Boolean(transcript?.trim());
  const scope = new URLSearchParams({ lessonId });
  if (enrollmentId) scope.set("enrollmentId", enrollmentId);
  const mediaUrl = (id: string) => `/api/files/${id}/media?${scope}`;

  const attachVideo = useCallback((element: HTMLVideoElement | null) => {
    player.current = element;
    if (element?.error) setError("video");
  }, []);

  const watchCaptions = useCallback((track: HTMLTrackElement | null) => {
    if (!track) return;
    const fail = () => setError((current) => current ?? "captions");
    // The native track error does not bubble and can fire before hydration.
    track.addEventListener("error", fail);
    if (track.readyState === HTMLTrackElement.ERROR) fail();
    if (captionMode.current) track.track.mode = captionMode.current;
    return () => track.removeEventListener("error", fail);
  }, []);

  function retry() {
    const element = player.current;
    if (!element) return;
    captionMode.current = error === "captions" ? "showing" : element.textTracks[0]?.mode;
    element.focus();
    setError(null);
    if (error === "video") element.load();
    if (captionFileId) setCaptionAttempt((attempt) => attempt + 1);
  }

  return (
    <div className="grid min-w-0 gap-4">
      {videoFileId ? <video ref={attachVideo} aria-label={label} controls playsInline preload="metadata" tabIndex={0}
        className="aspect-video w-full rounded-lg bg-black object-contain"
        src={mediaUrl(videoFileId)}
        onError={(event) => {
          if (event.target === event.currentTarget) setError("video");
        }}>
        {captionFileId && (
          <track key={captionAttempt} ref={watchCaptions} kind="captions" label="Captions"
            src={mediaUrl(captionFileId)} default />
        )}
        Your browser could not show this video.
      </video> : <p role="status">This lesson’s video is unavailable. Reopen the lesson to try again.</p>}
      {error && <div className="grid justify-items-start gap-2">
        <p role="alert" className="text-sm text-destructive">{error === "video"
          ? "This video could not load. Check your connection and access, then retry."
          : `Captions could not load. ${hasTranscript ? "You can read the descriptive transcript or retry." : "Check your connection and access, then retry."}`}</p>
        <button type="button" className={buttonClass} data-variant="secondary" onClick={retry}>
          {error === "video" ? "Retry media" : "Retry captions"}
        </button>
      </div>}
      {hasTranscript && transcript && (
        <section aria-label="Descriptive transcript" className="grid min-w-0 gap-3">
          <h3 className="text-lg font-semibold">Descriptive transcript</h3>
          <LessonMarkdown source={transcript} />
        </section>
      )}
    </div>
  );
}
