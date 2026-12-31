/**
 * Cross-layer drift pin between the server's two attachment size refusals
 * (`handleUploadAttachment` in `src/http/routes.ts` and `uploadAttachment` in
 * `src/runtime/attachments.ts`) and the participant error mapper
 * (`describeError` in `packages/web/src/areas/app/errors.ts`).
 *
 * `http-wrapper` pins both refusals to HTTP 400 with `error.type`
 * `"request-shape"`, so the UI distinguishes them by matching the server
 * message text. Driving the real server functions through `mapError`,
 * `parseErrorBody`, and `describeError` ensures either side changing its
 * wording breaks this test immediately.
 */
import { beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { sql, initSchema } from "../../../src/engine/store.js";
import { publishBody } from "../../../src/engine/definitions.js";
import { createRegistry, createDataSourceRegistry } from "../../../src/engine/registry.js";
import { createProcessInstance } from "../../../src/runtime/api.js";
import { uploadAttachment } from "../../../src/runtime/attachments.js";
import { handleUploadAttachment, parseMaxAttachmentBytes } from "../../../src/http/routes.js";
import { mapError } from "../../../src/http/errors.js";
import { devHeaderResolver } from "../../../src/auth/resolve.js";
import type { ProcessBody, ProcessId } from "../../../src/schema/definition.js";
import type { Actor } from "../../../src/cel/eval.js";
import { clearInstanceAudit } from "../../../test/audit-cleanup.js";
import { parseErrorBody } from "../src/api/client.js";
import { describeError } from "../src/areas/app/errors.js";
import { en, de } from "../src/i18n/catalogs/app.js";

const DB = !!process.env.DATABASE_URL;
const starter: Actor = { id: "user_attachment_drift", roles: [] };
const reg = createRegistry();
const dataSourceReg = createDataSourceRegistry();
const PID = "proc_attachment_limits_drift" as ProcessId;

const minimalBody = (): ProcessBody =>
  ({
    key: "attachment_limits_drift",
    label: { en: "Attachment Limits Drift" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [{ id: "step_a", key: "a", label: { en: "A" }, type: "task", terminal: true }],
    },
  }) as unknown as ProcessBody;

function makeFile(text: string): { filename: string; contentType: string; data: Uint8Array; sizeBytes: number } {
  const data = new TextEncoder().encode(text);
  return { filename: "receipt.txt", contentType: "text/plain", data, sizeBytes: data.length };
}

describe("attachment size limit messages do not drift across server and web", () => {
  beforeAll(async () => {
    if (DB) await initSchema();
  });

  beforeEach(async () => {
    if (DB) await sql`TRUNCATE outbox, instances, history_entries, instance_events, instance_attachments, definitions`;
    if (DB) await clearInstanceAudit();
  });

  it("maps the real handleUploadAttachment per-file refusal to error.attachmentTooLarge in en and de", async () => {
    const oversized = Buffer.alloc(parseMaxAttachmentBytes() + 1);
    const req = new Request("http://x/instances/inst_drift/attachments", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Actor-Id": starter.id,
      },
      body: JSON.stringify({
        filename: "big.bin",
        contentType: "application/octet-stream",
        dataBase64: oversized.toString("base64"),
      }),
    });

    const result = await handleUploadAttachment("inst_drift", req, devHeaderResolver, sql);
    expect(result.status).toBe(400);

    const parsed = await parseErrorBody(new Response(JSON.stringify(result.body), { status: result.status }));
    expect(parsed.type).toBe("request-shape");
    if (parsed.type === "validation") throw new Error("unexpected validation error");

    expect(describeError(parsed, "en")).toEqual({
      kind: "explain",
      message: en["error.attachmentTooLarge"],
    });
    expect(describeError(parsed, "de")).toEqual({
      kind: "explain",
      message: de["error.attachmentTooLarge"],
    });
  });

  it.skipIf(!DB)("maps the real uploadAttachment ceiling refusal to error.caseAttachmentLimit in en and de", async () => {
    await publishBody(PID, minimalBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, starter, dataSourceReg);
    await uploadAttachment(inst.instanceId, starter, makeFile("123456789"), sql, 10);

    let thrown: unknown;
    try {
      await uploadAttachment(inst.instanceId, starter, makeFile("ab"), sql, 10);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeDefined();

    const mapped = mapError(thrown, { method: "POST", path: `/instances/${inst.instanceId}/attachments` });
    expect(mapped.status).toBe(400);

    const parsed = await parseErrorBody(new Response(JSON.stringify(mapped.body), { status: mapped.status }));
    expect(parsed.type).toBe("request-shape");
    if (parsed.type === "validation") throw new Error("unexpected validation error");

    expect(describeError(parsed, "en")).toEqual({
      kind: "explain",
      message: en["error.caseAttachmentLimit"],
    });
    expect(describeError(parsed, "de")).toEqual({
      kind: "explain",
      message: de["error.caseAttachmentLimit"],
    });
  });
});
