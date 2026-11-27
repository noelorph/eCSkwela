import { randomUUID } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { API_PATHS } from "@/src/config/api-paths";
import { GET } from "@/src/app/api/files/[fileId]/media/route";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  rpc: vi.fn(),
  storageFetch: vi.fn(),
  storageKey: vi.fn(),
}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: mocks.access }));
vi.mock("@/src/infrastructure/supabase/privileged", () => ({ fetchPrivateCourseObject: mocks.storageFetch }));

vi.mock("../files/storage", () => ({ readAuthorizedMediaObjectKey: mocks.storageKey }));

const fileId = randomUUID();
const lessonId = randomUUID();
const enrollmentId = randomUUID();
const objectKey = `media/${randomUUID()}`;
const bytes = Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]);
const metadata = { id: fileId, kind: "video", media_type: "video/mp4", byte_size: bytes.length };

function getMedia(range?: string) {
  const request = new Request(`http://localhost${API_PATHS.FILES.MEDIA(fileId, lessonId, enrollmentId)}`, {
    headers: range ? { Range: range } : {},
  });
  return GET(request, { params: Promise.resolve({ fileId }) });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue({ status: "granted", access: { client: { rpc: mocks.rpc }, role: "student" } });
  mocks.rpc.mockResolvedValue({ data: metadata, error: null });
  mocks.storageKey.mockResolvedValue(objectKey);
});

test("FR-COURSE-02 streams authorized full and ranged Storage bytes", async () => {
  mocks.storageFetch.mockResolvedValueOnce(new Response(bytes, {
    headers: { "Content-Type": "video/mp4", "Content-Length": "8" },
  })).mockResolvedValueOnce(new Response(bytes.subarray(1, 4), {
    status: 206,
    headers: { "Content-Type": "video/mp4", "Content-Range": "bytes 1-3/8", "Content-Length": "3" },
  }));

  const full = await getMedia();
  expect(full.status).toBe(200);
  expect(full.headers.get("content-type")).toBe("video/mp4");
  expect(full.headers.get("cache-control")).toBe("private, no-store, no-transform");
  expect(full.headers.get("x-content-type-options")).toBe("nosniff");
  expect(Buffer.from(await full.arrayBuffer())).toEqual(bytes);

  const partial = await getMedia("bytes=1-3");
  expect(partial.status).toBe(206);
  expect(partial.headers.get("content-range")).toBe("bytes 1-3/8");
  expect(Buffer.from(await partial.arrayBuffer())).toEqual(bytes.subarray(1, 4));
  expect(mocks.storageFetch).toHaveBeenLastCalledWith(objectKey, expect.any(AbortSignal), "bytes=1-3");
  expect(mocks.storageKey).toHaveBeenLastCalledWith(fileId, "video");
  expect(mocks.rpc.mock.invocationCallOrder[0]).toBeLessThan(mocks.storageKey.mock.invocationCallOrder[0]);
  expect(mocks.rpc).toHaveBeenLastCalledWith("authorized_lesson_media", {
    p_file_id: fileId, p_lesson_id: lessonId, p_enrollment_id: enrollmentId,
  });
});

test("FR-COURSE-02 discloses the unsatisfiable range size only after a fresh pin check", async () => {
  const invalid = await getMedia("bytes=8-");
  expect(invalid.status).toBe(416);
  expect(invalid.headers.get("content-range")).toBe("bytes */8");
  expect((await invalid.arrayBuffer()).byteLength).toBe(0);

  mocks.rpc.mockResolvedValueOnce({ data: null, error: null });
  const otherPin = await getMedia("bytes=8-");
  expect(otherPin.status).toBe(404);
  expect(otherPin.headers.get("content-range")).toBeNull();

  mocks.access.mockResolvedValueOnce({ status: "denied" });
  const revoked = await getMedia("bytes=0-");
  expect(revoked.status).toBe(401);
  expect(revoked.headers.get("content-range")).toBeNull();
  expect(mocks.storageFetch).not.toHaveBeenCalled();
  expect(mocks.storageKey).not.toHaveBeenCalled();
});

test("FR-COURSE-02 suppresses unexpected upstream range responses", async () => {
  mocks.storageFetch.mockResolvedValueOnce(new Response(bytes, { headers: { "Content-Type": "video/mp4" } }));
  const response = await getMedia("bytes=0-2");
  expect(response.status).toBe(503);
  expect(response.headers.get("content-range")).toBeNull();
  expect(response.headers.get("location")).toBeNull();
  expect(await response.json()).toMatchObject({ code: "UNAVAILABLE" });
});

test.each([
  { length: 7, range: undefined, status: 200 },
  { length: 9, range: undefined, status: 200 },
  { length: 2, range: "bytes=1-3", status: 206 },
  { length: 4, range: "bytes=1-3", status: 206 },
])("FR-COURSE-02 aborts a $status stream with a wrong byte count", async ({ length, range, status }) => {
  const upstream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(Uint8Array.of(1));
      controller.enqueue(new Uint8Array(length - 1));
      controller.close();
    },
  });
  mocks.storageFetch.mockResolvedValueOnce(new Response(upstream, { status, headers: {
    "Content-Type": "video/mp4",
    ...(range ? { "Content-Range": "bytes 1-3/8" } : {}),
  } }));
  const response = await getMedia(range);
  expect(response.status).toBe(status);
  const reader = response.body?.getReader();
  expect(await reader?.read()).toEqual({ value: Uint8Array.of(1), done: false });
  const expected = range ? 3 : 8;
  if (length < expected) {
    expect(await reader?.read()).toEqual({ value: new Uint8Array(length - 1), done: false });
  }
  await expect(reader?.read()).rejects.toThrow(/Storage returned (?:excess bytes|an incomplete file)/);
});

test.each(["content-encoding", "sb-content-encoding"])(
  "FR-COURSE-02 refuses conflicting Storage %s", async (header) => {
    mocks.storageFetch.mockResolvedValueOnce(new Response(bytes, { headers: {
      "Content-Type": "video/mp4", [header]: "gzip",
    } }));
    const response = await getMedia();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "UNAVAILABLE" });
  },
);

test("FR-COURSE-02 waits for EOF even after seeing exactly the authorised byte count", async () => {
  const upstream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 4));
      controller.enqueue(bytes.subarray(4));
      controller.enqueue(Uint8Array.of(8));
      controller.close();
    },
  });
  mocks.storageFetch.mockResolvedValueOnce(new Response(upstream, { headers: { "Content-Type": "video/mp4" } }));
  const response = await getMedia();
  const reader = response.body?.getReader();
  expect(await reader?.read()).toEqual({ value: bytes.subarray(0, 4), done: false });
  await expect(reader?.read()).rejects.toThrow("excess bytes");
});
