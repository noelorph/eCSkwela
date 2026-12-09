"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogActions } from "@/src/components/ui/dialog";
import { downloadImportOriginal } from "../../imports/api/download-import-original";
import { RevisionValues, type DisplayField } from "./revision-values";
import type { RevisionSource, RevisionSourcePassage } from "./revision-contract";
import styles from "./workspace.module.css";

type SourceResult = { details: RevisionSource } | { message: string };

function passageLocation(passage: RevisionSourcePassage): string {
  const location = passage.page_number !== null ? `Page ${passage.page_number}`
    : passage.slide_number !== null ? `Slide ${passage.slide_number}`
      : passage.position !== null ? `Section ${passage.position}` : "Location unavailable";
  return passage.figure_label ? `${location}, ${passage.figure_label}` : location;
}

function passageKind(passage: RevisionSourcePassage): string {
  if (passage.method === "unavailable") return "Passage unavailable";
  if (passage.method === "professor") return "Professor addition";
  if (passage.corrected) return "Professor correction";
  return passage.method === "ocr" ? "OCR extraction" : "Extracted text";
}

export function GenerationSourcePassages({ passages }: { passages: readonly RevisionSourcePassage[] }) {
  if (!passages.length) return <p>No confirmed passages are available.</p>;
  return (
    <ol className="grid gap-3">
      {passages.map((passage) => (
        <li key={passage.reference}>
          <h4>{passageLocation(passage)} · {passageKind(passage)}</h4>
          <p className={styles.revisionText}>{passage.text ?? "This passage is unavailable."}</p>
        </li>
      ))}
    </ol>
  );
}

export function GenerationSourcePanel({ fields, load }: {
  fields: readonly DisplayField[];
  load: () => Promise<SourceResult>;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const activeRead = useRef(0);
  const [result, setResult] = useState<SourceResult>();
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState("");

  async function open() {
    const read = ++activeRead.current;
    setResult(undefined);
    setDownloadStatus("");
    dialog.current?.showModal();
    heading.current?.focus();
    let response: SourceResult;
    try {
      response = await load();
    } catch {
      response = { message: "Source passages are unavailable. Open View source again to retry." };
    }
    if (read === activeRead.current) setResult(response);
  }

  async function download(fileId: string) {
    setIsDownloading(true);
    setDownloadStatus("");
    try {
      const original = await downloadImportOriginal(fileId);
      if (original.status === "unavailable") {
        setDownloadStatus(original.trouble.message);
        return;
      }
      const url = URL.createObjectURL(original.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = original.filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setDownloadStatus("Original download started.");
    } catch {
      setDownloadStatus("The original document could not be downloaded. Try again.");
    } finally {
      setIsDownloading(false);
    }
  }

  const source = result && "details" in result ? result.details : undefined;
  return (
    <>
      <Button type="button" aria-haspopup="dialog" onClick={(event) => {
        opener.current = event.currentTarget;
        void open();
      }}>View source</Button>
      <Dialog ref={dialog} className={styles.sourceDialog} aria-labelledby={id} onClose={() => {
        activeRead.current += 1;
        opener.current?.focus();
      }}>
        <h2 id={id} ref={heading} tabIndex={-1}>Generation source</h2>
        <div className={styles.sourceComparison}>
          <section aria-labelledby={`${id}-passages`}>
            <h3 id={`${id}-passages`}>Confirmed passages</h3>
            {!result && <p role="status">Loading source passages…</p>}
            {result && "message" in result && <p role="status">{result.message}</p>}
            {source && <>
              <p>{source.filename ?? "Source filename unavailable."}</p>
              <GenerationSourcePassages passages={source.passages} />
              {source.originalFileId
                ? <Button type="button" disabled={isDownloading} onClick={() => {
                  if (source.originalFileId) void download(source.originalFileId);
                }}>{isDownloading ? "Downloading…" : "Download original"}</Button>
                : <p>Original file unavailable.</p>}
              {downloadStatus && <p role="status">{downloadStatus}</p>}
            </>}
          </section>
          <section aria-labelledby={`${id}-current`}>
            <h3 id={`${id}-current`}>Current draft content</h3>
            <RevisionValues fields={fields} />
          </section>
        </div>
        <DialogActions>
          <Button type="button" onClick={() => dialog.current?.close()}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
