import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { authCookieName } from "@/src/infrastructure/supabase/session-cookies";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration, isRunOwnedFixture } from "../support/hosted-project";
import { removeFixtureCourses } from "../support/phase-02-course-cleanup";
import { fixtureRow } from "../support/student-learning-fixtures";

const execFileAsync = promisify(execFile);
const MAX_BYTES = 10_485_760;
const projection = z.object({
  id: z.uuid(),
  kind: z.literal("document"),
  original_filename: z.string(),
  media_type: z.literal("application/pdf"),
  byte_size: z.number().int(),
}).strict();

function localAppOrigin(): string {
  const configured = process.env.ECSKWELA_TEST_APP_BASE_URL;
  const url = URL.parse(configured ?? "");
  if (!url || url.origin !== configured || url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !url.port) {
    throw new Error("Set ECSKWELA_TEST_APP_BASE_URL to the explicit loopback origin of the isolated test app.");
  }
  return url.origin;
}

function fixturePdf(label: string, exactSize?: number): Buffer<ArrayBuffer> {
  const page = `BT /F1 12 Tf 20 40 Td (${label}) Tj ET\n`;
  function render(padding: number) {
    const content = page + " ".repeat(padding);
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
      `<< /Length ${String(content.length).padStart(10, "0")} >>\nstream\n${content}\nendstream`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ];
    let pdf = "%PDF-1.4\n";
    const entries = ["0000000000 65535 f \n"];
    objects.forEach((body, index) => {
      entries.push(`${String(pdf.length).padStart(10, "0")} 00000 n \n`);
      pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });
    return Buffer.from(pdf + `xref\n0 6\n${entries.join("")}trailer\n<< /Size 6 /Root 1 0 R >>\n` +
      `startxref\n${String(pdf.length).padStart(10, "0")}\n%%EOF\n`);
  }
  return render(exactSize ? exactSize - render(0).byteLength : 0);
}

function chunked(bytes: Buffer, extraByte = false): ReadableStream<Uint8Array> {
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset < bytes.length) {
        const chunk = bytes.subarray(offset, offset + 65_536);
        offset += chunk.length;
        controller.enqueue(chunk);
      } else if (extraByte && offset === bytes.length) {
        controller.enqueue(Uint8Array.of(32));
        offset++;
      } else {
        controller.close();
      }
    },
  });
}

async function readHttpResponse(incoming: IncomingMessage): Promise<Response> {
  const headers = new Headers();
  for (let index = 0; index < incoming.rawHeaders.length; index += 2) {
    headers.append(incoming.rawHeaders[index], incoming.rawHeaders[index + 1]);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of incoming) chunks.push(chunk);
  return new Response(Buffer.concat(chunks), { status: incoming.statusCode, headers });
}

test("FR-COURSE-03/04 private upload and original download preserve bytes and enforce current access", async () => {
  const app = localAppOrigin();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("Private file fixtures require the isolated service-role key.");
  const service = createClient<Database>(origin, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const bucket = service.storage.from("private-course-files");

  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount }) => {
    const ownerId = z.uuid().parse(owner.id);
    if (!isRunOwnedFixture(runId, owner.email.split("@")[0])) throw new Error("Unexpected test owner.");
    const filename = `${runId}-Leçon.pdf`;
    const exactFilename = `${runId}-exact-limit.pdf`;
    const other = await createAccount("other-professor", "professor");
    const student = await createAccount("student", "student");

    async function credentials(client: typeof owner.client) {
      const session = (await client.auth.getSession()).data.session;
      if (!session) throw new Error("Expected a live test session.");
      const cookie = `${authCookieName(origin)}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
      const direct = createClient(origin, publishableKey, { accessToken: async () => session.access_token });
      return { cookie, direct };
    }

    const [professor, foreign, learner] = await Promise.all(
      [owner, other, student].map((identity) => credentials(identity.client)),
    );
    const draft = fixtureRow(await owner.client.rpc("create_course_draft", { p_title: runId }),
      z.object({ id: z.uuid(), draft_revision: z.number().int() }));
    const uploadUrl = `${app}${API_PATHS.FILES.UPLOAD_DOCUMENT(draft.id)}`;

    function upload(body: BodyInit, cookie: string, name = filename, requestOrigin = app, mime = "application/pdf") {
      const init = {
        method: "POST",
        duplex: "half",
        body,
        headers: { Cookie: cookie, Origin: requestOrigin, "Content-Type": mime, "X-File-Name": encodeURIComponent(name) },
        redirect: "error" as const,
        signal: AbortSignal.timeout(90_000),
      };
      return fetch(uploadUrl, init);
    }

    function openUpload(name: string) {
      return httpRequest(uploadUrl, {
        method: "POST",
        headers: {
          Cookie: professor.cookie,
          Origin: app,
          "Content-Type": "application/pdf",
          "X-File-Name": encodeURIComponent(name),
          "Transfer-Encoding": "chunked",
          Connection: "keep-alive",
        },
        agent: false,
        signal: AbortSignal.timeout(30_000),
      });
    }

    function download(fileId: string, cookie: string) {
      return fetch(`${app}${API_PATHS.FILES.DOWNLOAD(fileId)}`, {
        headers: { Cookie: cookie },
        redirect: "error",
        signal: AbortSignal.timeout(55_000),
      });
    }

    async function expectError(response: Response, status: number, code: string) {
      expect(response.status).toBe(status);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("content-disposition")).toBeNull();
      expect(response.headers.get("location")).toBeNull();
      expect(await response.json()).toEqual({
        status: "error", code, message: expect.any(String), request_id: expect.any(String),
        ...([413, 415, 422].includes(status) ? { field_errors: { file: expect.any(String) } } : {}),
      });
    }

    async function fixtureSql(sql: string) {
      const ref = new URL(origin).hostname.split(".")[0];
      await execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
        ["db", "query", `--remote=${ref}`, "--yes", `
          do $fixture$
          begin
            if not exists (select 1 from auth.users where id = '${ownerId}'
              and starts_with(split_part(email, '@', 1), '${runId}-')) then
              raise exception 'Unexpected private file fixture owner';
            end if;
            ${sql}
          end
          $fixture$;
        `], { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
    }

    const smallPdf = fixturePdf(runId);
    const exactPdf = fixturePdf(runId, MAX_BYTES);
    expect(exactPdf.byteLength).toBe(MAX_BYTES);
    try {
      await expectError(await upload("not consumed", "", filename), 401, "AUTHENTICATION_REQUIRED");
      await expectError(await upload("not consumed", professor.cookie, filename, "https://other.example"), 403, "PERMISSION_DENIED");
      await expectError(await upload("not consumed", foreign.cookie), 404, "PERMISSION_DENIED");
      await expectError(await upload("not consumed", learner.cookie), 403, "PERMISSION_DENIED");

      const receipt = await upload(smallPdf, professor.cookie);
      expect(receipt.status).toBe(201);
      expect(receipt.headers.get("cache-control")).toBe("private, no-store");
      const file = projection.parse(await receipt.json());
      expect(file).toMatchObject({ original_filename: filename, byte_size: smallPdf.byteLength });

      const replay = await upload(smallPdf, professor.cookie);
      expect(replay.status).toBe(201);
      expect(projection.parse(await replay.json())).toEqual(file);

      const interruptedBytes = fixturePdf(runId.replace("-test-", "-lost-"));
      expect(interruptedBytes.byteLength).toBe(smallPdf.byteLength);
      const sessionId = z.uuid().parse((await owner.client.auth.getClaims()).data?.claims.session_id);
      const reservation = fixtureRow(await service.rpc("begin_course_file_upload", {
        p_owner_id: ownerId, p_session_id: sessionId, p_version_id: draft.id,
        p_kind: "document", p_original_filename: filename, p_media_type: "application/pdf",
        p_byte_size: interruptedBytes.byteLength,
        p_content_sha256: createHash("sha256").update(interruptedBytes).digest("hex"),
      }), z.object({ file_id: z.uuid(), object_key: z.string(), committed: z.literal(false) }));
      expect(reservation.file_id).not.toBe(file.id);
      expect(reservation.object_key).toBe(`${ownerId}/${reservation.file_id}`);
      expect((await bucket.upload(reservation.object_key, interruptedBytes, { contentType: "application/pdf", upsert: false })).error)
        .toBeNull();

      // Roll back the sweep probe so it cannot retire another test run's receipts.
      await fixtureSql(`
        begin
          update private.course_file_uploads set expires_at = '-infinity', next_cleanup_at = '-infinity'
            where owner_id = '${ownerId}' and id in ('${reservation.file_id}', '${file.id}');
          if (select count(*) filter (where object_key = '${reservation.object_key}') <> 1
              or count(*) filter (where object_key = '${ownerId}/${file.id}') <> 0
              from public.claim_expired_course_file_uploads()) then
            raise exception 'Sweep did not select exactly the interrupted fixture object and preserve the committed one';
          end if;
          begin
            perform public.finalize_source_file(id, owner_id, '${sessionId}', course_version_id,
                kind, original_filename, media_type, byte_size)
              from private.course_file_uploads where id = '${reservation.file_id}';
            raise exception 'Retired fixture received a late commit';
          exception when sqlstate 'PT409' then null;
          end;
          raise sqlstate 'Z9001' using message = 'Rollback reconciliation fixture probe';
        exception when sqlstate 'Z9001' then null;
        end;
      `);
      expect((await bucket.remove([reservation.object_key])).error).toBeNull();

      const exactReceipt = await upload(chunked(exactPdf), professor.cookie, exactFilename);
      expect(exactReceipt.status).toBe(201);
      const exactFile = projection.parse(await exactReceipt.json());
      expect(exactFile).toMatchObject({ original_filename: exactFilename, byte_size: MAX_BYTES });
      await expectError(await upload(chunked(exactPdf, true), professor.cookie), 413, "INVALID_INPUT");

      const oversized = openUpload(`${runId}-open-oversize.pdf`);
      try {
        const reply = once(oversized, "response");
        oversized.write(exactPdf);
        oversized.write(" ");
        const [incoming] = await reply;
        expect(oversized.writableEnded).toBe(false);
        await expectError(await readHttpResponse(incoming), 413, "INVALID_INPUT");
      } finally {
        oversized.destroy();
      }

      await new Promise<void>((resolve, reject) => {
        const interrupted = openUpload(`${runId}-disconnected.pdf`);
        let disconnected = false;
        interrupted.on("error", (error) => {
          if (!disconnected) reject(error);
        });
        interrupted.once("close", () => {
          if (disconnected) resolve();
          else reject(new Error("The upload closed before the partial PDF was sent."));
        });
        interrupted.once("response", (response) => {
          response.destroy();
          interrupted.destroy();
          reject(new Error("The server responded before the partial upload disconnected."));
        });
        interrupted.write(exactPdf.subarray(0, -8), (error) => {
          if (error) {
            reject(error);
            interrupted.destroy();
            return;
          }
          disconnected = true;
          interrupted.destroy();
        });
      });

      await expectError(await upload(smallPdf, professor.cookie, filename, app, "text/plain"), 415, "INVALID_INPUT");
      await expectError(await upload(smallPdf, professor.cookie, `${runId}.txt`), 415, "INVALID_INPUT");
      await expectError(await upload("plain text", professor.cookie), 422, "INVALID_INPUT");
      await expectError(await upload(smallPdf.subarray(0, smallPdf.length - 8), professor.cookie), 422, "INVALID_INPUT");
      expect(await owner.client.from("course_versions").select("draft_revision").eq("id", draft.id).single())
        .toMatchObject({ data: { draft_revision: draft.draft_revision }, error: null });

      for (const [original, bytes] of [[file, smallPdf], [exactFile, exactPdf]] as const) {
        const response = await download(original.id, professor.cookie);
        expect(response.status).toBe(200);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        expect(response.headers.get("x-content-type-options")).toBe("nosniff");
        expect(response.headers.get("content-type")).toBe("application/pdf");
        expect(response.headers.get("x-original-byte-size")).toBe(String(bytes.length));
        expect(response.headers.get("content-disposition")).toBe(
          `attachment; filename="original.pdf"; filename*=UTF-8''${encodeURIComponent(original.original_filename)}`,
        );
        expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
      }

      await expectError(await download(file.id, foreign.cookie), 404, "PERMISSION_DENIED");
      await expectError(await download(file.id, learner.cookie), 403, "PERMISSION_DENIED");
      await expectError(await download(file.id, ""), 401, "AUTHENTICATION_REQUIRED");
      async function expectDirectDenial(client: typeof professor.direct) {
        const storage = client.storage.from("private-course-files");
        const key = `${ownerId}/${file.id}`;
        const download = await storage.download(key);
        const signed = await storage.createSignedUrl(key, 10);
        expect(download.error !== null && download.data === null).toBe(true);
        expect(signed.error !== null && signed.data === null).toBe(true);
      }
      for (const identity of [professor, foreign, learner]) await expectDirectDenial(identity.direct);
      await expectDirectDenial(createClient(origin, publishableKey, { accessToken: async () => null }));

      for (const state of ["suspended", "deactivated", "active"] as const) {
        await fixtureSql(`update private.account_access set account_status = '${state}' where profile_id = '${ownerId}';`);
        if (state === "active") break;
        await expectError(await download(file.id, professor.cookie), 401, "AUTHENTICATION_REQUIRED");
        await expectError(await upload(smallPdf, professor.cookie), 401, "AUTHENTICATION_REQUIRED");
        await expectDirectDenial(professor.direct);
      }
      const restored = await download(file.id, professor.cookie);
      expect(restored.status).toBe(200);
      expect(Buffer.from(await restored.arrayBuffer()).equals(smallPdf)).toBe(true);
      expect((await owner.client.auth.signOut({ scope: "local" })).error).toBeNull();
      await expectError(await download(file.id, professor.cookie), 401, "AUTHENTICATION_REQUIRED");
      await expectError(await upload(smallPdf, professor.cookie), 401, "AUTHENTICATION_REQUIRED");
      await expectDirectDenial(professor.direct);
      expect(await service.from("source_files").select("id", { count: "exact", head: true }).eq("owner_id", ownerId))
        .toMatchObject({ count: 2, error: null });
      const objects = await bucket.list(ownerId);
      expect(objects.error).toBeNull();
      expect(objects.data?.length).toBe(2);
      expect(objects.data?.every((object) => [file.id, exactFile.id].includes(object.name))).toBe(true);
    } finally {
      await fixtureSql(`delete from public.source_files where owner_id = '${ownerId}'
        and starts_with(original_filename, '${runId}-');`);
      const objects = await bucket.list(ownerId);
      if (objects.error) throw new Error("Could not list this run's private file fixtures.");
      const keys = objects.data.map((object) => `${ownerId}/${z.uuid().parse(object.name)}`);
      if (keys.length > 0 && (await bucket.remove(keys)).error) {
        throw new Error("Could not remove this run's private file fixtures.");
      }
    }
  });
}, 240_000);

test("FR-COURSE-02 authorizes exact lesson media and enrollment pins before serving verified bytes", async () => {
  const app = localAppOrigin();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("Private media fixtures require the isolated service-role key.");
  const service = createClient<Database>(origin, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const bucket = service.storage.from("private-course-files");
  const mediaKey = z.string().regex(/^media\/[0-9a-f-]{36}$/);

  const [video, captions, revisedVideo, revisedCaptions] = await Promise.all(
    ["signal-1.mp4", "signal-1.vtt", "signal-2.mp4", "signal-2.vtt"].map(
      (file) => readFile(new URL(`../fixtures/phase-03/media/${file}`, import.meta.url)),
    ),
  );
  const maxVideoBytes = 26_214_400;
  const padding = Buffer.alloc(maxVideoBytes - video.byteLength);
  padding.writeUInt32BE(padding.byteLength);
  padding.write("free", 4);
  const exactVideo = Buffer.concat([video, padding]);
  expect(exactVideo.byteLength).toBe(maxVideoBytes);

  await withCourseAuthoringFixtures(async ({ runId, owner, createAccount, setCourseAvailability }) => {
    const [other, student, laterStudent] = await Promise.all([
      createAccount("foreign-professor", "professor"),
      createAccount("earlier-student", "student"),
      createAccount("later-student", "student"),
    ]);
    const scope = z.uuid().parse(owner.id);
    const revision = z.object({ id: z.uuid(), course_id: z.uuid(), draft_revision: z.number().int(), format: z.string() });
    const assessmentRevision = revision.pick({ id: true, draft_revision: true });
    const pin = z.object({ id: z.uuid(), course_version_id: z.uuid() });
    const receipt = projection.omit({ media_type: true, kind: true }).extend({
      media_type: z.enum(["video/mp4", "text/vtt"]), kind: z.enum(["video", "caption"]),
    });
    const { client } = owner;

    async function sessionFor(account: typeof owner) {
      const { data: { session } } = await account.client.auth.getSession();
      if (!session) throw new Error("Expected a live media fixture session.");
      return {
        cookie: `${authCookieName(origin)}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`,
        direct: createClient<Database>(origin, publishableKey, { accessToken: async () => session.access_token }),
      };
    }

    const [professor, foreign, learner, later] = await Promise.all([owner, other, student, laterStudent].map(sessionFor));

    async function storedMedia(fileId: string) {
      return fixtureRow(await service.from("source_files").select("object_key, media_version_id")
        .eq("id", fileId).eq("owner_id", scope).single(),
      z.object({ object_key: mediaKey, media_version_id: z.uuid() }));
    }

    async function checkMediaCatalog() {
      const target = new URL(origin).hostname.split(".")[0];
      const { stdout } = await execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase", [
        "db", "query", `--remote=${target}`, "--read-only", "--output-format", "json", `
          select (
            select count(*) = 2 and bool_and(convalidated) from pg_constraint
            where conrelid = 'public.source_files'::regclass
              and conname in ('source_files_media_version_scope', 'source_files_object_key_by_kind')
          ) as validated_media,
          (
            select bool_and(has_function_privilege('authenticated', fn, 'EXECUTE')
              and not has_function_privilege('anon', fn, 'EXECUTE'))
            from unnest(array[
              'public.create_course_draft(text)', 'public.create_course_draft(text,text)',
              'private.create_course_draft(text)', 'private.create_course_draft(text,text)',
              'public.authorized_lesson_media(uuid,uuid,uuid)', 'private.authorized_lesson_media(uuid,uuid,uuid)'
            ]::regprocedure[]) as routines(fn)
          ) as scoped_workflow,
          (
            select bool_and(has_function_privilege('service_role', fn, 'EXECUTE')
              and not has_function_privilege('authenticated', fn, 'EXECUTE')
              and not has_function_privilege('anon', fn, 'EXECUTE'))
            from unnest(array[
              'public.finalize_source_file(uuid,uuid,uuid,uuid,text,text,text,integer)',
              'public.finalize_lesson_media(uuid,uuid,uuid,uuid,text,text,text,integer,text)'
            ]::regprocedure[]) as routines(fn)
          ) as scoped_finalizers,
          not has_column_privilege('authenticated', 'public.source_files', 'object_key', 'SELECT')
            and not has_column_privilege('anon', 'public.source_files', 'object_key', 'SELECT') as key_private;
        `,
      ], { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
      const rows = z.tuple([z.object({
        validated_media: z.literal(true), scoped_workflow: z.literal(true),
        scoped_finalizers: z.literal(true), key_private: z.literal(true),
      })]);
      expect(z.union([rows, z.object({ rows })]).safeParse(JSON.parse(stdout)).success).toBe(true);
    }

    async function upload(draft: string, cookie: string, file: string, body: BodyInit, requestOrigin = app) {
      const type = file.endsWith(".mp4") ? "video/mp4" : "text/vtt";
      const init = {
        method: "POST",
        body,
        duplex: "half",
        headers: { Cookie: cookie, Origin: requestOrigin, "Content-Type": type, "X-File-Name": `${runId}-${file}` },
        redirect: "error" as const,
        signal: AbortSignal.timeout(90_000),
      };
      return fetch(`${app}${API_PATHS.FILES.UPLOAD_MEDIA(draft)}`, init);
    }

    async function accepted(response: Response, mediaType: "video/mp4" | "text/vtt", size: number) {
      expect(response.status).toBe(201);
      const file = receipt.parse(await response.json());
      expect(file).toMatchObject({ byte_size: size, media_type: mediaType, kind: mediaType === "video/mp4" ? "video" : "caption" });
      return file.id;
    }

    function readFileRoute(fileId: string, lessonId: string, cookie: string, enrollmentId?: string, range?: string) {
      return fetch(`${app}${API_PATHS.FILES.MEDIA(fileId, lessonId, enrollmentId)}`, {
        headers: { Cookie: cookie, ...(range ? { Range: range } : {}) },
        redirect: "error",
        signal: AbortSignal.timeout(55_000),
      });
    }

    async function assertBytes(response: Response, status: 200 | 206, type: string, bytes: Buffer, range?: string) {
      expect(response.status).toBe(status);
      expect(response.headers.get("accept-ranges")).toBe("bytes");
      expect(response.headers.get("cache-control")).toBe("private, no-store, no-transform");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("content-type")).toBe(type);
      expect(response.headers.get("content-disposition")).toBe("inline");
      expect(response.headers.get("content-range")).toBe(range ?? null);
      expect(response.headers.get("location")).toBeNull();
      // The installed Next.js adapter may use chunked transfer for a streamed body.
      expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
    }

    async function assertDenied(response: Response, status: number) {
      expect(response.status).toBe(status);
      expect(response.headers.get("content-range")).toBeNull();
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(await response.json()).toMatchObject({ status: "error", request_id: expect.any(String) });
    }

    async function fixtureSql(sql: string) {
      const ref = new URL(origin).hostname.split(".")[0];
      await execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
        ["db", "query", `--remote=${ref}`, "--yes", `
          do $fixture$
          begin
            if not exists (select 1 from auth.users where id = '${scope}'
              and starts_with(split_part(email, '@', 1), '${runId}-')) then
              raise exception 'Unexpected private media fixture owner';
            end if;
            ${sql}
          end
          $fixture$;
        `], { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
    }

    const revisionArgs = (draft: z.infer<typeof assessmentRevision>) => ({
      p_version_id: draft.id, p_expected_revision: draft.draft_revision,
    });
    async function assess(draft: z.infer<typeof revision>, lessonId: string) {
      let assessment = fixtureRow(await client.rpc("create_assessment_draft", {
        p_course_version_id: draft.id, p_expected_revision: draft.draft_revision,
        p_request_key: randomUUID(),
      }), assessmentRevision);
      const correct = { id: randomUUID(), position: 1, text: "True" };
      assessment = fixtureRow(await client.rpc("save_assessment_draft", {
        ...revisionArgs(assessment),
        p_changes: {
          title: "Read the signal", required_for_completion: true,
          policy: { version: 1, passing_percentage: 100, feedback: "immediate", attempt_limit: 2 },
          questions: [{
            id: randomUUID(), position: 1, type: "true_false", prompt: "Did the signal change?",
            options: [correct, { id: randomUUID(), position: 2, text: "False" }],
            correct_option_id: correct.id, explanation: "The labelled signal changed.", lesson_ids: [lessonId],
          }],
        },
      }), assessmentRevision);
      return fixtureRow(await client.rpc("review_assessment_draft", revisionArgs(assessment)), assessmentRevision);
    }

    try {
      await checkMediaCatalog();
      const legacy = fixtureRow(await client.rpc("create_course_draft", { p_title: `${runId}-legacy` }), revision);
      expect(legacy.format).toBe("text");
      let draft = fixtureRow(await client.rpc("create_course_draft", { p_title: `${runId}-video`, p_format: "video" }), revision);
      expect(draft.format).toBe("video");
      const unrelatedDraft = fixtureRow(await client.rpc("create_course_draft", {
        p_title: `${runId}-unrelated`, p_format: "video",
      }), revision);

      await assertDenied(await upload(legacy.id, professor.cookie, "lesson.mp4", video), 404);
      await assertDenied(await upload(draft.id, "", "lesson.mp4", video), 401);
      await assertDenied(await upload(draft.id, foreign.cookie, "lesson.mp4", video), 404);
      await assertDenied(await upload(draft.id, learner.cookie, "lesson.mp4", video), 403);
      await assertDenied(await upload(draft.id, professor.cookie, "lesson.mp4", video, "https://other.example"), 403);
      await assertDenied(await upload(draft.id, professor.cookie, "lesson.mp4", video.subarray(0, -1)), 422);
      await assertDenied(await upload(draft.id, professor.cookie, "caption.vtt", "WEBVTT\n\n00:02.000 --> 00:01.000\nInvalid."), 422);
      await assertDenied(await upload(draft.id, professor.cookie, "lesson.mp4", chunked(exactVideo, true)), 413);

      const pendingOverage = httpRequest(`${app}${API_PATHS.FILES.UPLOAD_MEDIA(draft.id)}`, {
        method: "POST",
        headers: {
          Cookie: professor.cookie,
          Origin: app,
          "Content-Type": "video/mp4",
          "X-File-Name": `${runId}-open-oversize.mp4`,
          "Transfer-Encoding": "chunked",
          Connection: "keep-alive",
        },
        agent: false,
        signal: AbortSignal.timeout(30_000),
      });
      try {
        const reply = once(pendingOverage, "response");
        pendingOverage.write(exactVideo);
        pendingOverage.write(Buffer.of(0));
        const [incoming] = await reply;
        expect(pendingOverage.writableEnded).toBe(false);
        await assertDenied(await readHttpResponse(incoming), 413);
      } finally {
        pendingOverage.destroy();
      }

      const exactFile = await accepted(await upload(draft.id, professor.cookie, "exact-limit.mp4", chunked(exactVideo)),
        "video/mp4", maxVideoBytes);
      const videoId = await accepted(await upload(draft.id, professor.cookie, "lesson.mp4", video), "video/mp4", video.length);
      const captionId = await accepted(await upload(draft.id, professor.cookie, "caption.vtt", captions), "text/vtt", captions.length);
      const videoRow = await storedMedia(videoId);
      const captionRow = await storedMedia(captionId);
      expect(videoRow.media_version_id).toBe(draft.id);
      expect(captionRow.media_version_id).toBe(draft.id);
      expect(videoRow.object_key).not.toContain(scope);
      expect(videoRow.object_key).not.toContain(videoId);
      expect(videoRow.object_key).not.toBe(captionRow.object_key);
      const claims = await client.auth.getClaims();
      const sessionId = z.uuid().parse(claims.data?.claims.session_id);
      const videoFinalize = {
        p_id: videoId, p_owner_id: scope, p_session_id: sessionId, p_version_id: draft.id,
        p_kind: "video", p_original_filename: `${runId}-lesson.mp4`, p_media_type: "video/mp4",
        p_byte_size: video.length, p_object_key: videoRow.object_key,
      };
      expect(await service.rpc("finalize_lesson_media", videoFinalize)).toMatchObject({ data: videoId, error: null });
      expect((await service.rpc("finalize_lesson_media", { ...videoFinalize, p_version_id: unrelatedDraft.id })).error?.code)
        .toBe("PT409");
      const legacyArgs = {
        p_id: videoId, p_owner_id: scope, p_session_id: sessionId, p_version_id: draft.id, p_kind: "video",
        p_original_filename: `${runId}-lesson.mp4`, p_media_type: "video/mp4", p_byte_size: video.length,
      };
      expect((await service.rpc("finalize_source_file", legacyArgs)).error?.code).toBe("22023");

      const detachableDraft = fixtureRow(await client.rpc("create_course_draft", {
        p_title: `${runId}-deletable-video`, p_format: "video",
      }), revision);
      const detachedId = await accepted(await upload(detachableDraft.id, professor.cookie, "detached.vtt", captions),
        "text/vtt", captions.length);
      const detached = await storedMedia(detachedId);
      expect(await client.rpc("delete_course_draft", {
        ...revisionArgs(detachableDraft), p_expected_assessment_revisions: {},
      })).toMatchObject({ data: detachableDraft.id, error: null });
      expect((await storedMedia(detachedId)).media_version_id).toBe(detachableDraft.id);
      expect(await service.rpc("finalize_lesson_media", {
        ...videoFinalize, p_id: detachedId, p_version_id: detachableDraft.id, p_kind: "caption",
        p_original_filename: `${runId}-detached.vtt`, p_media_type: "text/vtt",
        p_byte_size: captions.length, p_object_key: detached.object_key,
      })).toMatchObject({ data: detachedId, error: null });

      const originalLesson = {
        id: randomUUID(), position: 1, title: "Signal 1", body_markdown: null, required_for_completion: true,
        video_file_id: videoId, caption_file_id: captionId,
        transcript_markdown: `\t\u00a0${"The signal changes from blue to yellow. ".repeat(6)}\ufeff\n`,
      };
      await assertDenied(await readFileRoute(videoId, originalLesson.id, professor.cookie), 404);
      expect((await client.rpc("save_course_draft", {
        ...revisionArgs(unrelatedDraft), p_changes: { lessons: [{ ...originalLesson, id: randomUUID() }] },
      })).error?.code).toBe("23514");
      const save = (changes: Database["public"]["Functions"]["save_course_draft"]["Args"]["p_changes"]) =>
        client.rpc("save_course_draft", { ...revisionArgs(draft), p_changes: changes });
      draft = fixtureRow(await save({ summary: "A labelled video fixture.", lessons: [{
        ...originalLesson, caption_file_id: null,
      }] }), revision);
      expect((await client.rpc("review_course_draft", revisionArgs(draft))).error?.code).toBe("23514");
      draft = fixtureRow(await save({ lessons: [{ ...originalLesson, transcript_markdown: "\ufeff\u00a0\n" }] }), revision);
      expect.soft((await client.rpc("review_course_draft", revisionArgs(draft))).error?.code,
        "video transcript has only whitespace despite both media files being present").toBe("23514");
      draft = fixtureRow(await save({ lessons: [originalLesson] }), revision);

      await assertBytes(await readFileRoute(videoId, originalLesson.id, professor.cookie), 200, "video/mp4", video);
      await assertBytes(await readFileRoute(captionId, originalLesson.id, professor.cookie), 200, "text/vtt; charset=utf-8", captions);
      await assertDenied(await readFileRoute(exactFile, originalLesson.id, professor.cookie), 404);
      await assertDenied(await readFileRoute(videoId, originalLesson.id, foreign.cookie, undefined, "bytes=99999999-"), 404);
      await assertDenied(await readFileRoute(videoId, originalLesson.id, learner.cookie, randomUUID(), "bytes=0-7"), 404);
      await assertDenied(await readFileRoute(videoId, randomUUID(), professor.cookie, undefined, "bytes=0-7"), 404);

      const sameVersionLessonId = randomUUID();
      draft = fixtureRow(await save({ lessons: [originalLesson, {
        ...originalLesson, id: sameVersionLessonId, position: 2, video_file_id: null, caption_file_id: null,
      }] }), revision);
      const authorize = { p_file_id: videoId, p_lesson_id: originalLesson.id };
      expect(await client.rpc("authorized_lesson_media", authorize)).toEqual(expect.objectContaining({
        data: { id: videoId, kind: "video", media_type: "video/mp4", byte_size: video.length },
        error: null,
      }));
      expect(await client.rpc("authorized_lesson_media", { ...authorize, p_lesson_id: sameVersionLessonId }))
        .toMatchObject({ data: null, error: null });
      expect(await client.rpc("authorized_source_file", authorize)).toMatchObject({ data: null, error: null });
      expect(await other.client.rpc("authorized_lesson_media", authorize)).toMatchObject({ data: null, error: null });
      const anonymous = createClient<Database>(origin, publishableKey, { accessToken: async () => null });
      expect((await anonymous.rpc("authorized_lesson_media", authorize)).error).not.toBeNull();
      expect((await client.rpc("finalize_lesson_media", videoFinalize)).error).not.toBeNull();
      expect((await client.from("source_files").select("object_key").eq("id", videoId)).error).not.toBeNull();
      expect((await save({ lessons: [{ ...originalLesson, video_file_id: captionId }] })).error?.code).toBe("23514");
      draft = fixtureRow(await save({ lessons: [originalLesson] }), revision);

      fixtureRow(await client.rpc("review_course_draft", revisionArgs(draft)), revision);
      let assessment = await assess(draft, originalLesson.id);
      const publish = () => client.rpc("publish_course", {
        ...revisionArgs(draft), p_expected_assessment_revisions: { [assessment.id]: assessment.draft_revision },
      });
      expect((await publish()).error?.message).toContain("completion policy");
      draft = fixtureRow(await save({ completion_policy: { version: 1, lesson_confirmation: "student" } }), revision);
      expect((await publish()).error?.message).toContain("current course review");
      fixtureRow(await client.rpc("review_course_draft", revisionArgs(draft)), revision);
      fixtureRow(await publish(), revision);
      const earlier = fixtureRow(await student.client.rpc("enroll_in_course", { p_course_id: draft.course_id }), pin);
      expect(earlier.course_version_id).toBe(draft.id);
      expect(await student.client.from("lessons").select("transcript_markdown").eq("id", originalLesson.id).single())
        .toMatchObject({ data: { transcript_markdown: originalLesson.transcript_markdown }, error: null });
      const oldId = draft.id;
      await assertBytes(await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id), 200, "video/mp4", video);
      await assertBytes(await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id, `bytes=${video.length - 8}-`),
        206, "video/mp4", video.subarray(-8), `bytes ${video.length - 8}-${video.length - 1}/${video.length}`);
      await assertBytes(await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id, "bytes=8-31"),
        206, "video/mp4", video.subarray(8, 32), `bytes 8-31/${video.length}`);
      const invalidRange = await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id, `bytes=${video.length}-`);
      expect(invalidRange.status).toBe(416);
      expect(invalidRange.headers.get("content-range")).toBe(`bytes */${video.length}`);
      expect(invalidRange.headers.get("cache-control")).toBe("private, no-store, no-transform");
      expect((await invalidRange.arrayBuffer()).byteLength).toBe(0);
      await assertDenied(await readFileRoute(videoId, originalLesson.id, professor.cookie), 404);
      await assertDenied(await readFileRoute(videoId, originalLesson.id, later.cookie, earlier.id), 404);

      for (const { direct } of [professor, foreign, learner]) {
        const storage = direct.storage.from("private-course-files");
        expect((await storage.download(videoRow.object_key)).error).not.toBeNull();
        expect((await storage.createSignedUrl(captionRow.object_key, 10)).error).not.toBeNull();
      }

      draft = fixtureRow(await client.rpc("revise_course", {
        p_course_id: draft.course_id, p_expected_published_version_id: oldId,
      }), revision);
      const copied = fixtureRow(await client.from("lessons").select("id, video_file_id, caption_file_id, transcript_markdown")
        .eq("course_version_id", draft.id).single(), z.object({
          id: z.uuid(), video_file_id: z.uuid(), caption_file_id: z.uuid(), transcript_markdown: z.string(),
        }));
      expect(copied.id).not.toBe(originalLesson.id);
      expect(copied).toMatchObject({ video_file_id: videoId, caption_file_id: captionId, transcript_markdown: originalLesson.transcript_markdown });
      await assertBytes(await readFileRoute(videoId, copied.id, professor.cookie, undefined, "bytes=-8"),
        206, "video/mp4", video.subarray(-8), `bytes ${video.length - 8}-${video.length - 1}/${video.length}`);
      const copiedAssessment = await client.from("assessment_versions").select("id, policy, required_for_completion")
        .eq("course_version_id", draft.id).single();
      expect(copiedAssessment).toMatchObject({ error: null, data: {
        policy: { version: 1, passing_percentage: 100, feedback: "immediate", attempt_limit: 2 },
        required_for_completion: true,
      } });
      const copiedAssessmentId = z.uuid().parse(copiedAssessment.data?.id);
      expect(await client.rpc("assessment_author_keys", { p_version_id: copiedAssessmentId })).toMatchObject({
        error: null, data: [expect.objectContaining({ explanation: "The labelled signal changed." })],
      });
      expect(await client.from("question_lesson_refs").select("lesson_id").eq("assessment_version_id", copiedAssessmentId))
        .toMatchObject({ error: null, data: [{ lesson_id: copied.id }] });
      const newVideoId = await accepted(await upload(draft.id, professor.cookie, "revision.mp4", revisedVideo), "video/mp4", revisedVideo.length);
      const newCaptionId = await accepted(await upload(draft.id, professor.cookie, "revision.vtt", revisedCaptions), "text/vtt", revisedCaptions.length);
      fixtureRow(await client.rpc("review_course_draft", revisionArgs(draft)), revision);
      draft = fixtureRow(await save({ lessons: [{
        ...originalLesson, id: copied.id, video_file_id: newVideoId, caption_file_id: newCaptionId,
      }] }), revision);
      assessment = fixtureRow(await client.from("assessment_versions").select("id, draft_revision")
        .eq("course_version_id", draft.id).single(), assessmentRevision);
      expect(assessment.draft_revision).toBe(2);
      expect((await publish()).error?.message).toContain("current course review");
      fixtureRow(await client.rpc("review_course_draft", revisionArgs(draft)), revision);
      expect((await publish()).error?.message).toContain("every assessment");
      fixtureRow(await client.rpc("review_assessment_draft", revisionArgs(assessment)), assessmentRevision);
      fixtureRow(await publish(), revision);

      const newer = fixtureRow(await laterStudent.client.rpc("enroll_in_course", { p_course_id: draft.course_id }), pin);
      expect(newer.course_version_id).toBe(draft.id);
      await assertDenied(await readFileRoute(newVideoId, copied.id, learner.cookie, earlier.id, "bytes=0-7"), 404);
      await assertDenied(await readFileRoute(videoId, originalLesson.id, later.cookie, newer.id, "bytes=0-7"), 404);
      await assertBytes(await readFileRoute(captionId, originalLesson.id, learner.cookie, earlier.id), 200, "text/vtt; charset=utf-8", captions);
      await assertBytes(await readFileRoute(newCaptionId, copied.id, later.cookie, newer.id), 200, "text/vtt; charset=utf-8", revisedCaptions);
      await assertBytes(await readFileRoute(newVideoId, copied.id, later.cookie, newer.id, "bytes=0-7"),
        206, "video/mp4", revisedVideo.subarray(0, 8), `bytes 0-7/${revisedVideo.length}`);

      await setCourseAvailability(draft.course_id, "archived");
      await assertBytes(await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id, "bytes=0-7"),
        206, "video/mp4", video.subarray(0, 8), `bytes 0-7/${video.length}`);
      const studentId = z.uuid().parse(student.id);
      await fixtureSql(`update private.account_access set account_status = 'suspended' where profile_id = '${studentId}';`);
      await assertDenied(await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id, "bytes=0-7"), 401);
      await fixtureSql(`update private.account_access set account_status = 'active' where profile_id = '${studentId}';`);
      await assertBytes(await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id, "bytes=0-7"),
        206, "video/mp4", video.subarray(0, 8), `bytes 0-7/${video.length}`);
      expect((await student.client.auth.signOut({ scope: "local" })).error).toBeNull();
      await assertDenied(await readFileRoute(videoId, originalLesson.id, learner.cookie, earlier.id, "bytes=0-7"), 401);
      await setCourseAvailability(draft.course_id, "unpublished");
      await assertDenied(await readFileRoute(newVideoId, copied.id, later.cookie, newer.id, "bytes=0-7"), 404);
      expect(await laterStudent.client.from("lessons").select("transcript_markdown").eq("id", copied.id))
        .toMatchObject({ data: [], error: null });
    } finally {
      await removeFixtureCourses(runId, scope);
      const objects = await service.from("source_files").select("object_key").eq("owner_id", scope)
        .in("kind", ["video", "caption"]).like("original_filename", `${runId}-%`);
      if (objects.error) throw new Error("Could not list this run's verified media fixtures.");
      const keys = objects.data.map(({ object_key }) => mediaKey.parse(object_key));
      if (keys.length && (await bucket.remove(keys)).error) throw new Error("Could not remove this run's private media fixtures.");
      await fixtureSql(`delete from public.source_files where owner_id = '${scope}'
        and kind in ('video', 'caption') and starts_with(original_filename, '${runId}-');`);
    }
  });
}, 300_000);
