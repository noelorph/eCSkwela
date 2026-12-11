import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeCourseFile } from "../files/storage";

vi.mock("server-only", () => ({}));
const provider = vi.hoisted(() => ({
  upload: vi.fn(), download: vi.fn(), remove: vi.fn(), rpc: vi.fn(),
}));
vi.mock("@/src/infrastructure/supabase/privileged", () => ({
  createPrivilegedClient: () => ({ storage: { from: () => provider }, rpc: provider.rpc }),
}));

const ownerId = "b5dcfd9b-f4d8-4e55-a8ff-488ce015f294";
const fileId = "8f4b0ceb-d2c8-4c90-8049-68fb5015668a";
const args = {
  p_owner_id: ownerId,
  p_session_id: "1ff13762-f335-468c-9f37-35230b540c29",
  p_version_id: "bdc4a71a-2825-4175-b105-333a295c4010",
  p_kind: "document",
  p_original_filename: "test.pdf",
  p_media_type: "application/pdf",
  p_byte_size: 4,
};
const objectKey = `${ownerId}/${fileId}`;
const receipt = { file_id: fileId, object_key: objectKey, committed: false };
const bytes = Buffer.from("test");
const beginArgs = { ...args, p_content_sha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08" };
const finalizeArgs = { ...args, p_id: fileId };
const transfer = (signal = new AbortController().signal) => storeCourseFile(args, bytes, signal);

describe("FR-COURSE-03 private upload recovery", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    provider.upload.mockResolvedValue({ error: null });
    provider.rpc.mockResolvedValueOnce({ data: [receipt], error: null });
  });

  it("records the verified content identity first and replays an uncertain finalization", async () => {
    provider.upload.mockRejectedValue(new Error("Upload response lost"));
    provider.download.mockResolvedValue({ data: new Blob([bytes], { type: "application/pdf" }), error: null });
    provider.rpc.mockRejectedValueOnce(new Error("Commit response lost")).mockResolvedValueOnce({ data: fileId });

    await expect(transfer()).resolves.toEqual({ status: "saved", fileId });
    expect(provider.rpc.mock.calls).toEqual([
      ["begin_course_file_upload", beginArgs],
      ["finalize_source_file", finalizeArgs],
      ["finalize_source_file", finalizeArgs],
    ]);
    expect(provider.rpc).toHaveBeenCalledBefore(provider.upload);
    expect(provider.upload).toHaveBeenCalledExactlyOnceWith(objectKey, bytes,
      expect.objectContaining({ upsert: false }));
    expect(provider.download).toHaveBeenCalledExactlyOnceWith(objectKey, {}, expect.objectContaining({ cache: "no-store" }));
    expect(provider.remove).not.toHaveBeenCalled();
  });

  it("returns the same file after both commit responses were lost", async () => {
    provider.rpc.mockRejectedValueOnce(new Error("Commit response lost"))
      .mockRejectedValueOnce(new Error("Replay response lost"))
      .mockResolvedValueOnce({ data: [{ ...receipt, committed: true }], error: null });

    await expect(transfer()).resolves.toEqual({ status: "unavailable" });
    await expect(transfer()).resolves.toEqual({ status: "saved", fileId });
    expect(provider.rpc.mock.calls).toEqual([
      ["begin_course_file_upload", beginArgs],
      ["finalize_source_file", finalizeArgs],
      ["finalize_source_file", finalizeArgs],
      ["begin_course_file_upload", beginArgs],
    ]);
    expect(provider.upload).toHaveBeenCalledTimes(1);
    expect(provider.remove).not.toHaveBeenCalled();
  });

  it("preserves a pending object for the next retry when the request is interrupted", async () => {
    const request = new AbortController();
    provider.upload.mockImplementationOnce(async () => {
      request.abort();
      return { error: null };
    }).mockResolvedValueOnce({ error: { message: "Object already exists" } });
    provider.download.mockResolvedValue({ data: new Blob([bytes], { type: "application/pdf" }), error: null });
    provider.rpc.mockResolvedValueOnce({ data: [receipt], error: null }).mockResolvedValueOnce({ data: fileId });

    await expect(transfer(request.signal)).resolves.toEqual({ status: "unavailable" });
    expect(provider.rpc.mock.calls).toEqual([["begin_course_file_upload", beginArgs]]);
    await expect(transfer()).resolves.toEqual({ status: "saved", fileId });
    expect(provider.upload.mock.calls.map(([key]) => key)).toEqual([objectKey, objectKey]);
    expect(provider.rpc).toHaveBeenLastCalledWith("finalize_source_file", finalizeArgs);
    expect(provider.remove).not.toHaveBeenCalled();
  });

  it("leaves different bytes at a reserved key uncommitted", async () => {
    provider.upload.mockResolvedValue({ error: { message: "unknown" } });
    provider.download.mockResolvedValue({ data: new Blob(["diff"], { type: "application/pdf" }), error: null });

    await expect(transfer()).resolves.toEqual({ status: "unavailable" });
    expect(provider.rpc.mock.calls).toEqual([["begin_course_file_upload", beginArgs]]);
    expect(provider.remove).not.toHaveBeenCalled();
  });

  it("leaves a definitively refused transfer tracked for reconciliation", async () => {
    provider.rpc.mockResolvedValueOnce({ error: { code: "42501" } });

    await expect(transfer()).resolves.toEqual({ status: "denied" });
    expect(provider.rpc).toHaveBeenCalledTimes(2);
    expect(provider.remove).not.toHaveBeenCalled();
  });

  it("leaves uncertain retries to reconciliation when access changes during commit", async () => {
    provider.rpc.mockRejectedValueOnce(new Error("Commit response lost"))
      .mockResolvedValueOnce({ error: { code: "42501" } });

    await expect(transfer()).resolves.toEqual({ status: "unavailable" });
    expect(provider.remove).not.toHaveBeenCalled();
  });

  it("requires a valid reservation for this owner before any Storage call", async () => {
    provider.rpc.mockReset().mockResolvedValueOnce({ error: { code: "42501" } })
      .mockResolvedValueOnce({ data: [{ ...receipt, object_key: `foreign/${fileId}` }], error: null });

    await expect(transfer()).resolves.toEqual({ status: "denied" });
    await expect(transfer()).resolves.toEqual({ status: "unavailable" });
    expect(provider.upload).not.toHaveBeenCalled();
    expect(provider.remove).not.toHaveBeenCalled();
  });

  it("FR-COURSE-02 commits the opaque immutable media key supplied by the receipt", async () => {
    const media = { ...args, p_kind: "caption", p_media_type: "text/vtt", p_original_filename: "caption.vtt" };
    const mediaKey = "media/03ffbf23-c1df-486b-ad69-2040792aba73";
    provider.rpc.mockReset().mockResolvedValueOnce({ data: [{ ...receipt, object_key: mediaKey }], error: null })
      .mockResolvedValueOnce({ data: fileId });

    await expect(storeCourseFile(media, bytes, new AbortController().signal)).resolves.toEqual({ status: "saved", fileId });
    expect(provider.upload).toHaveBeenCalledExactlyOnceWith(mediaKey, bytes, expect.objectContaining({ upsert: false }));
    expect(provider.rpc).toHaveBeenLastCalledWith("finalize_lesson_media", {
      ...media, p_id: fileId, p_object_key: mediaKey,
    });
  });
});
