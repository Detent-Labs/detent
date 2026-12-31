import { describe, expect, it } from "bun:test";
import { describeError } from "../src/areas/app/errors.js";
import { parseErrorBody } from "../src/api/client.js";
import { describeError as describeAdminError } from "../src/areas/admin/errors.js";
import { describeError as describeStudioError } from "../src/areas/studio/errors.js";

describe("describeError", () => {
  it("maps already-claimed to refresh-and-remove", () => {
    expect(describeError({ type: "already-claimed", message: "x" }, "en").kind).toBe("refresh-and-remove");
  });

  it("maps not-a-candidate to explain", () => {
    expect(describeError({ type: "not-a-candidate", message: "x" }, "en").kind).toBe("explain");
  });

  it("maps not-claimant to prompt-claim", () => {
    expect(describeError({ type: "not-claimant", message: "x" }, "en").kind).toBe("prompt-claim");
  });

  it("maps not-claimed to claim-lost", () => {
    expect(describeError({ type: "not-claimed", message: "x" }, "en").kind).toBe("claim-lost");
  });

  it("maps a concurrency conflict to reload-moved-on", () => {
    expect(describeError({ type: "concurrency-conflict" }, "en").kind).toBe("reload-moved-on");
  });

  it("maps collaboration-disabled to reload-moved-on", () => {
    expect(describeError({ type: "collaboration-disabled", message: "x" }, "en").kind).toBe("reload-moved-on");
  });

  it("falls back to a localized generic message when the server sent none", () => {
    expect(describeError({ type: "internal", message: "" }, "de").message).toBe("Etwas ist schiefgelaufen.");
  });

  it("prefers the server's own message when present", () => {
    expect(describeError({ type: "guard-refused", message: "path no longer available" }, "en").message).toBe("path no longer available");
  });

  it("maps authorization to explain with a friendly message, not the server's technical one", () => {
    const described = describeError({ type: "authorization", message: "actor 'user_1' may not cancel instance 'inst_x'" }, "en");
    expect(described.kind).toBe("explain");
    expect(described.message).toBe("You're not allowed to do that.");
  });

  it("maps the per-file attachment limit refusal to explain in en and de", () => {
    const error = { type: "request-shape", message: "attachment exceeds the 5242880-byte limit once decoded" } as const;
    expect(describeError(error, "en")).toEqual({
      kind: "explain",
      message: "This file is too large to attach. Choose a smaller file.",
    });
    expect(describeError(error, "de")).toEqual({
      kind: "explain",
      message: "Diese Datei ist zu groß zum Anhängen. Wählen Sie eine kleinere Datei.",
    });
  });

  it("maps the per-instance attachment ceiling refusal to explain in en and de", () => {
    const error = { type: "request-shape", message: "attachments on instance 'inst_42' would exceed the 52428800-byte instance limit" } as const;
    expect(describeError(error, "en")).toEqual({
      kind: "explain",
      message: "This file exceeds the attachment limit for this case. Try a smaller file.",
    });
    expect(describeError(error, "de")).toEqual({
      kind: "explain",
      message: "Diese Datei überschreitet das Anhangslimit dieses Vorgangs. Versuchen Sie es mit einer kleineren Datei.",
    });
  });

  it("falls back to the localized generic message for any other request-shape message", () => {
    const error = { type: "request-shape", message: "request body is not valid JSON" } as const;
    expect(describeError(error, "en")).toEqual({
      kind: "explain",
      message: "Something went wrong.",
    });
    expect(describeError(error, "de")).toEqual({
      kind: "explain",
      message: "Etwas ist schiefgelaufen.",
    });
  });
});

/**
 * A server error type reaches an operator through three sites that each carry
 * their own closed switch: `parseErrorBody`, the `ClientError` union, and the
 * area's `describeError`. Miss one and the text silently degrades to the
 * generic fallback — which is what happened to `self-role-strip` between the
 * union and the parser, caught in a browser rather than by a test.
 */
describe("a server error type maps through every layer", () => {
  const parse = async (status: number, type: string, message: string) =>
    parseErrorBody(new Response(JSON.stringify({ error: { type, message } }), { status }));

  it("carries self-role-strip through the parser rather than collapsing it to internal", async () => {
    const parsed = await parse(409, "self-role-strip", "an actor cannot remove system:admin from its own account");
    expect(parsed.type).toBe("self-role-strip");
  });

  it("gives self-role-strip its own operator-facing text, not the generic fallback", async () => {
    const parsed = await parse(409, "self-role-strip", "an actor cannot remove system:admin from its own account");
    const text = describeAdminError(parsed, "en");
    expect(text).toContain("your own account");
    expect(text).not.toBe("Something went wrong.");
    expect(text).not.toBe("The server hit an error. Try again.");
  });

  // The same gap the comment above describes, found the same way: a browser
  // check on `admin-user-onboarding` showed "The server hit an error" where the
  // duplicate-email refusal belongs. `self-manager` and `unknown-manager` were
  // sitting in the union and in `describeError` with no parser case either, so
  // the manager editor's two 400s had never reached an operator as their own
  // text.
  it("carries email-in-use through the parser rather than collapsing it to internal", async () => {
    const parsed = await parse(409, "email-in-use", "an account already holds jane@co.test");
    expect(parsed.type).toBe("email-in-use");
  });

  it("gives email-in-use its own operator-facing text, not the generic fallback", async () => {
    const parsed = await parse(409, "email-in-use", "an account already holds jane@co.test");
    const text = describeAdminError(parsed, "en");
    expect(text).toContain("email address");
    expect(text).not.toBe("Something went wrong.");
    expect(text).not.toBe("The server hit an error. Try again.");
  });

  it("carries the manager editor's two refusals through the parser", async () => {
    expect((await parse(400, "self-manager", "a user cannot be their own manager")).type).toBe("self-manager");
    expect((await parse(400, "unknown-manager", "no user: user_x")).type).toBe("unknown-manager");
  });

  it("gives each manager refusal its own operator-facing text", async () => {
    expect(describeAdminError(await parse(400, "self-manager", "x"), "en")).toContain("their own manager");
    expect(describeAdminError(await parse(400, "unknown-manager", "x"), "en")).toContain("no longer exists");
  });

  // Proactive coverage for the same defect class as the two admin pairs
  // above, for the app area's own new type: `collaboration-disabled` was
  // added to all three layers (PASSTHROUGH, the ClientError union,
  // describeError's switch) in the same change, so this pair pins that it
  // stays that way rather than waiting for a fourth manual-browser catch.
  it("carries collaboration-disabled through the parser rather than collapsing it to internal", async () => {
    const parsed = await parse(409, "collaboration-disabled", "this step no longer accepts comments");
    expect(parsed.type).toBe("collaboration-disabled");
  });

  it("gives collaboration-disabled its own reload-and-report outcome, not the generic fallback", () => {
    const described = describeError({ type: "collaboration-disabled", message: "x" }, "en");
    expect(described.kind).toBe("reload-moved-on");
    expect(described.message).not.toBe("Something went wrong.");
  });

  it("still collapses a type no layer knows into internal", async () => {
    const parsed = await parse(500, "type-from-the-future", "x");
    expect(parsed.type).toBe("internal");
    expect(describeAdminError(parsed, "en")).toBe("The server hit an error. Try again.");
  });
});

/**
 * `request()` (`api/client.ts`) tags a fetch that never reached the server as
 * `{ type: "network" }`, distinct on purpose from `"internal"` (the server
 * answering with a failure). Each area's `describeError` predates that split
 * and has no `case "network"`, so it fell to the generic fallback instead of
 * the dedicated "could not reach the server" text every catalog already
 * carries — the same defect class as `self-role-strip`/`email-in-use` above,
 * just against a client-originated union member instead of a server one.
 */
describe("a network failure keeps its own message, not the generic fallback", () => {
  it("studio: does not collapse network into the generic default", () => {
    const text = describeStudioError({ type: "network", message: "fetch failed" });
    expect(text).not.toBe("Something went wrong.");
    expect(text).toContain("reach the server");
  });

  it("app: does not collapse network into the generic fallback", () => {
    const described = describeError({ type: "network", message: "fetch failed" }, "en");
    expect(described.message).not.toBe("Something went wrong.");
    expect(described.message).toContain("reach the server");
  });

  it("admin: does not collapse network into the generic fallback", () => {
    const text = describeAdminError({ type: "network", message: "fetch failed" }, "en");
    expect(text).not.toBe("Something went wrong.");
    expect(text).toContain("reach the server");
  });
});

/**
 * The admin area's text now comes from a catalog, so a German operator reads
 * German. `describeError` still never reads `error.message`: the server sends
 * that string in English, and no catalog reaches it.
 */
describe("the admin area's error text follows the locale", () => {
  it("answers German for an operator reading German", () => {
    const error = { type: "network", message: "fetch failed" } as const;
    expect(describeAdminError(error, "de")).not.toBe(describeAdminError(error, "en"));
    expect(describeAdminError(error, "de")).toContain("Server");
  });

  it("never returns the server's own message, in either locale", () => {
    const error = { type: "internal", message: "stack trace from the server" } as const;
    for (const locale of ["en", "de"] as const) {
      expect(describeAdminError(error, locale), locale).not.toContain("stack trace");
    }
  });
});

describe("a password-policy refusal keeps its issues through the parser", () => {
  const body = {
    error: {
      type: "password-policy",
      message: "password refused",
      issues: [{ rule: "min-length", min: 15 }, { rule: "classes", required: 3, found: 1 }, { rule: "from-a-newer-server" }],
    },
  };

  it("decodes the 422 body and drops a rule this client does not know", async () => {
    const parsed = await parseErrorBody(new Response(JSON.stringify(body), { status: 422 }));
    expect(parsed).toEqual({
      type: "password-policy",
      issues: [
        { rule: "min-length", min: 15 },
        { rule: "classes", required: 3, found: 1 },
      ],
    });
  });

  it("drops an issue whose value is missing", async () => {
    const parsed = await parseErrorBody(
      new Response(JSON.stringify({ error: { type: "password-policy", issues: [{ rule: "min-length" }, { rule: "history", count: 3 }, { rule: "common" }] } }), { status: 422 }),
    );
    expect(parsed).toEqual({ type: "password-policy", issues: [{ rule: "history", count: 3 }, { rule: "common" }] });
  });

  it("decodes a body with no issues to an empty list rather than internal", async () => {
    const parsed = await parseErrorBody(new Response(JSON.stringify({ error: { type: "password-policy" } }), { status: 422 }));
    expect(parsed).toEqual({ type: "password-policy", issues: [] });
  });
});
