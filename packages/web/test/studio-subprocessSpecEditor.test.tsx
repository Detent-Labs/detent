/**
 * `panels/SubprocessSpecEditor.tsx`: the process picker and the version
 * binding pair (`studio-guided-vocabulary`, tasks 1.8, 1.9).
 *
 * Read off the markup the editor renders, the way
 * `studio-fieldMatrixPanel-legend.test.tsx` reads its legend.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";
import { adoptionSentence, bindingSwitch } from "../src/areas/studio/panels/subprocessCall.js";
import { renderToStaticMarkup } from "react-dom/server";
import { SubprocessSpecEditor } from "../src/areas/studio/panels/SubprocessSpecEditor.js";
import { studioCatalog, type CatalogKey } from "../src/i18n/catalogs/studio.js";
import type { ChildInputFields } from "../src/areas/studio/panels/shared/useChildInputFields.js";
import type { ProcessSummary } from "../src/areas/studio/api/types.js";

const PROCESSES: ProcessSummary[] = [
  {
    processId: "proc_11111111-1111-4111-8111-111111111111",
    version: 3,
    definitionHash: "hash-a",
    key: "credit-check",
    label: { en: "Credit check", de: "Bonitätsprüfung" },
    baseLocale: "en",
    publishedAt: "2026-07-01T00:00:00.000Z",
  },
  {
    processId: "proc_22222222-2222-4222-8222-222222222222",
    version: 1,
    definitionHash: "hash-b",
    key: "vendor-onboarding",
    label: { en: "Vendor onboarding" },
    baseLocale: "en",
    publishedAt: "2026-07-02T00:00:00.000Z",
  },
];

function render(spec: Parameters<typeof SubprocessSpecEditor>[0]["value"], locale = "en"): string {
  return renderToStaticMarkup(
    <SubprocessSpecEditor
      value={spec}
      fields={[]}
      childInputs={{ status: "idle", fields: [] }}
      onChange={() => {}}
      processes={PROCESSES}
      contentLocale={locale}
      baseLocale="en"
    />,
  );
}

describe("the process picker", () => {
  it("prints one entry per process, each by its label", () => {
    const html = render(undefined);
    expect(html).toContain("Credit check");
    expect(html).toContain("Vendor onboarding");
    expect(html).toContain(studioCatalog.en["subprocess.selectProcess"]);
  });

  it("prints no raw proc_ id in any entry's own text", () => {
    const html = render({ processId: PROCESSES[0]!.processId as never });
    // The id is the option's value, which is what the draft stores. No entry
    // shows one to the author.
    for (const text of [...html.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1]!)) {
      expect(text).not.toContain("proc_");
    }
  });

  it("reads a process's label in the content locale", () => {
    expect(render(undefined, "de")).toContain("Bonitätsprüfung");
  });

  it("keeps a stored id the list does not carry, without printing it", () => {
    const html = render({ processId: "proc_absent" as never });
    expect(html).toContain(studioCatalog.en["subprocess.unknownProcess"]);
    expect(html).toContain('value="proc_absent"');
    expect(html).not.toContain(">proc_absent<");
  });
});

describe("the version binding pair", () => {
  it("carries both plain strings, and neither schema enum as its own word", () => {
    const html = render({ processId: PROCESSES[0]!.processId as never });
    expect(html).toContain(studioCatalog.en["subprocess.bindingPinned"]);
    expect(html).toContain(studioCatalog.en["subprocess.bindingLatest"]);
    expect(html).not.toContain(">pinned<");
    expect(html).not.toContain(">latest-at-spawn<");
  });

  it("states that a contract change holds the binding back, on the latest choice", () => {
    const pinned = render({ processId: PROCESSES[0]!.processId as never, versionBinding: "pinned" });
    expect(pinned).not.toContain(studioCatalog.en["subprocess.bindingNote"]);
    const latest = render({
      processId: PROCESSES[0]!.processId as never,
      versionBinding: "latest-at-spawn",
      contractRef: "ref",
    });
    expect(latest).toContain(studioCatalog.en["subprocess.bindingNote"]);
  });
});

const CHILD = PROCESSES[0]!.processId;
const CHILD_FIELDS = [
  { id: "fld_amount", key: "amount", label: "Amount" },
  { id: "fld_applicant", key: "applicant", label: "Applicant" },
];
const PARENT_FIELDS = [{ id: "fld_parent_only", key: "parent_only", type: "string", label: { en: "Parent only" } }] as never;

function renderWith(
  spec: Parameters<typeof SubprocessSpecEditor>[0]["value"],
  childInputs: Parameters<typeof SubprocessSpecEditor>[0]["childInputs"],
): string {
  return renderToStaticMarkup(
    <SubprocessSpecEditor
      value={spec}
      fields={PARENT_FIELDS}
      childInputs={childInputs}
      onChange={() => {}}
      processes={PROCESSES}
      contentLocale="en"
      baseLocale="en"
    />,
  );
}

const PINNED = {
  processId: CHILD as never,
  versionBinding: "pinned" as const,
  pinnedVersion: 2,
  inputMapping: {},
  outputMapping: {},
};
const CEL = (src: string) => ({ lang: "cel" as const, src });

describe("a step with no spec", () => {
  it("shows the process select alone", () => {
    const html = renderWith(undefined, { status: "idle", fields: [] });
    expect(html).toContain(studioCatalog.en["subprocess.processLabel"]);
    expect(html).not.toContain(studioCatalog.en["subprocess.bindingLegend"]);
    expect(html).not.toContain(studioCatalog.en["subprocess.pinnedVersionLabel"]);
    expect(html).not.toContain(studioCatalog.en["subprocess.inputMappingLegend"]);
    expect(html).not.toContain(studioCatalog.en["subprocess.outputMappingLegend"]);
    expect(html).not.toContain(studioCatalog.en["subprocess.addInputMapping"]);
  });
});

describe("the inputMapping editor", () => {
  const addInput = studioCatalog.en["subprocess.addInputMapping"];
  const inputLegend = studioCatalog.en["subprocess.inputMappingLegend"];
  const outputLegend = studioCatalog.en["subprocess.outputMappingLegend"];
  const addDisabled = (html: string) =>
    new RegExp(`<button[^>]*disabled=""[^>]*>${addInput.replace(/\W/g, "\\$&")}</button>`).test(html);

  it("offers the child's input fields by label and none of the parent's", () => {
    const html = renderWith(
      { ...PINNED, inputMapping: { fld_amount: CEL("data.x") } as never },
      { status: "ready", fields: CHILD_FIELDS },
    );
    expect(html).toContain('<option value="fld_amount" selected="">Amount</option>');
    expect(html).toContain('<option value="fld_applicant">Applicant</option>');
    expect(html).not.toContain(">amount</option>");
    expect(html).not.toContain(">applicant</option>");
    const inputFieldset = html.slice(html.indexOf(inputLegend), html.indexOf(outputLegend));
    expect(inputFieldset).not.toContain("parent_only");
    expect(inputFieldset).not.toContain("Parent only");
  });

  it("offers no group the child's contract names", () => {
    const withGroup = [...CHILD_FIELDS, { id: "fld_group", key: "applicant_group", label: "Applicant details", type: "group" }];
    const mapping = { fld_amount: CEL("a"), fld_applicant: CEL("b") } as never;
    const html = renderWith({ ...PINNED, inputMapping: mapping }, { status: "ready", fields: withGroup });
    const inputFieldset = html.slice(html.indexOf(inputLegend), html.indexOf(outputLegend));
    expect(inputFieldset).not.toContain('value="fld_group"');
    expect(inputFieldset).not.toContain("Applicant details");
    // The note reads the same list: with the group left out, every field has a row.
    expect(addDisabled(html)).toBe(true);
    expect(html).toContain(studioCatalog.en["subprocess.noteAllMapped"]);
  });

  it("keeps the parent's fields as the outputMapping targets, by label", () => {
    const html = renderWith(
      { ...PINNED, outputMapping: { fld_parent_only: CEL("child.data.x") } as never },
      { status: "ready", fields: CHILD_FIELDS },
    );
    const outputFieldset = html.slice(html.indexOf(outputLegend));
    expect(outputFieldset).toContain(">Parent only</option>");
    expect(outputFieldset).not.toContain(">parent_only</option>");
  });

  it("enables + add when the child is ready and lists a free field", () => {
    expect(addDisabled(renderWith(PINNED, { status: "ready", fields: CHILD_FIELDS }))).toBe(false);
  });

  it("disables + add and prints the loading note while the read runs", () => {
    const html = renderWith(PINNED, { status: "loading", fields: [] });
    expect(addDisabled(html)).toBe(true);
    expect(html).toContain(studioCatalog.en["subprocess.childInputsLoading"]);
  });

  it("disables + add and prints the failed note after a failed read", () => {
    const html = renderWith({ ...PINNED, inputMapping: { fld_amount: CEL("data.x") } as never }, { status: "failed", fields: [] });
    expect(addDisabled(html)).toBe(true);
    expect(html).toContain(studioCatalog.en["subprocess.childInputsFailed"]);
    // The list is unknown, so the stored row stays as stored and carries no marker.
    expect(html).toContain('<option value="fld_amount" selected="">fld_amount</option>');
    expect(html).not.toContain(studioCatalog.en["mapping.unlistedKey"]);
  });

  it("carries no unlisted marker on a stored key while the read loads", () => {
    const html = renderWith({ ...PINNED, inputMapping: { fld_amount: CEL("data.x") } as never }, { status: "loading", fields: [] });
    expect(html).toContain('<option value="fld_amount" selected="">fld_amount</option>');
    expect(html).not.toContain(studioCatalog.en["mapping.unlistedKey"]);
  });

  it("prints the no-input-fields note for a ready child that lists none", () => {
    const html = renderWith(PINNED, { status: "ready", fields: [] });
    expect(addDisabled(html)).toBe(true);
    expect(html).toContain(studioCatalog.en["subprocess.childInputsNone"]);
  });

  it("disables + add once every child field has a row", () => {
    const mapping = { fld_amount: CEL("a"), fld_applicant: CEL("b") } as never;
    const html = renderWith({ ...PINNED, inputMapping: mapping }, { status: "ready", fields: CHILD_FIELDS });
    expect(addDisabled(html)).toBe(true);
    expect(html).not.toContain(studioCatalog.en["subprocess.childInputsNone"]);
    expect(html).toContain(studioCatalog.en["subprocess.noteAllMapped"]);
  });

  it("marks a stored key the child no longer lists", () => {
    const html = renderWith(
      { ...PINNED, inputMapping: { fld_gone: CEL("data.x") } as never },
      { status: "ready", fields: CHILD_FIELDS },
    );
    expect(html).toContain(`fld_gone ${studioCatalog.en["mapping.unlistedKey"]}`);
    expect(html).toContain('<option value="fld_gone" selected="">');
  });

  it("prints no note while the child is idle or ready with fields", () => {
    for (const childInputs of [{ status: "idle" as const, fields: [] }, { status: "ready" as const, fields: CHILD_FIELDS }]) {
      const html = renderWith(PINNED, childInputs);
      expect(html).not.toContain(studioCatalog.en["subprocess.childInputsLoading"]);
      expect(html).not.toContain(studioCatalog.en["subprocess.childInputsFailed"]);
      expect(html).not.toContain(studioCatalog.en["subprocess.childInputsNone"]);
      expect(html).not.toContain(studioCatalog.en["subprocess.noteAllMapped"]);
    }
  });

  it("prints no all-mapped note while a child field is still free", () => {
    const html = renderWith(
      { ...PINNED, inputMapping: { fld_amount: CEL("a") } as never },
      { status: "ready", fields: CHILD_FIELDS },
    );
    expect(html).not.toContain(studioCatalog.en["subprocess.noteAllMapped"]);
  });
});

describe("the note as a live region", () => {
  const addTag = (html: string) => html.match(/<button[^>]*>\+ Add input mapping<\/button>/)?.[0] ?? "";
  const statusId = (html: string) => html.match(/<div[^>]*role="status"[^>]*>/)?.[0].match(/id="([^"]*)"/)?.[1];

  it("wraps each note in role=status and points the disabled + add at it", () => {
    const cases: [ChildInputFields, CatalogKey][] = [
      [{ status: "loading", fields: [] }, "subprocess.childInputsLoading"],
      [{ status: "failed", fields: [] }, "subprocess.childInputsFailed"],
      [{ status: "ready", fields: [] }, "subprocess.childInputsNone"],
      [{ status: "unmatched", fields: [] }, "subprocess.childInputsNoVersion"],
    ];
    for (const [childInputs, key] of cases) {
      const html = renderWith(PINNED, childInputs);
      const id = statusId(html);
      expect(id).toBeTruthy();
      expect(html).toContain(`>${studioCatalog.en[key]}</p>`);
      expect(addTag(html)).toContain(`aria-describedby="${id}"`);
      if (childInputs.status === "unmatched") expect(addTag(html)).toContain("disabled");
    }
  });

  it("reads a loading list of a latest-at-spawn step as the loading note, with + add disabled", () => {
    const latest = { ...PINNED, versionBinding: "latest-at-spawn" as const, pinnedVersion: undefined, contractRef: "ref" };
    const html = renderWith(latest, { status: "loading", fields: [] });
    expect(html).toContain(`>${studioCatalog.en["subprocess.childInputsLoading"]}</p>`);
    expect(addTag(html)).toContain("disabled");
  });

  it("reads a pinned binding with no version as idle: no note, + add disabled", () => {
    const html = renderWith({ ...PINNED, pinnedVersion: undefined }, { status: "idle", fields: [] });
    expect(html).not.toContain(studioCatalog.en["subprocess.childInputsLoading"]);
    expect(html).not.toContain(studioCatalog.en["subprocess.childInputsNoVersion"]);
    expect(addTag(html)).toContain("disabled");
  });

  it("points the disabled + add at the all-mapped note", () => {
    const mapping = { fld_amount: CEL("a"), fld_applicant: CEL("b") } as never;
    const html = renderWith({ ...PINNED, inputMapping: mapping }, { status: "ready", fields: CHILD_FIELDS });
    const id = statusId(html);
    expect(id).toBeTruthy();
    expect(addTag(html)).toContain(`aria-describedby="${id}"`);
  });

  it("keeps the status region in the DOM, empty, when no note shows", () => {
    const html = renderWith(PINNED, { status: "ready", fields: CHILD_FIELDS });
    expect(statusId(html)).toBeTruthy();
    expect(html).not.toContain("aria-describedby");
  });
});

// The binding line, the command and the Developer view
// (`contract-signature-covers-reads`, `studio-step-page`).
const SIG = (v: number) => `sig_v${v}`;
const versionOf = (version: number, signed = true) => ({
  version,
  definitionHash: `h${version}`,
  status: "published",
  publishedAt: "2026-07-01T00:00:00.000Z",
  ...(signed ? { contractSignature: SIG(version) } : {}),
});
const LATEST = (contractRef: string) => ({
  processId: CHILD as never,
  versionBinding: "latest-at-spawn" as const,
  contractRef,
  inputMapping: {},
  outputMapping: {},
});
type Calls = NonNullable<Parameters<typeof SubprocessSpecEditor>[0]["calls"]>;
const callsOf = (versions: Calls["versions"][string], bodies: Calls["bodies"] = {}): Calls => ({ versions: { [CHILD]: versions }, bodies });
const READY = (...vs: ReturnType<typeof versionOf>[]) => ({ status: "ready" as const, versions: vs });
const BODY = { status: "ready" as const, body: { fields: [], contract: { outputFields: [] } } };

function renderCalls(spec: Parameters<typeof SubprocessSpecEditor>[0]["value"], calls: Calls | undefined, adoption?: { text: string; write: number; processId: string; contractRef: string }): string {
  return renderToStaticMarkup(
    <SubprocessSpecEditor
      value={spec}
      fields={PARENT_FIELDS}
      childInputs={{ status: "idle", fields: [] }}
      onChange={() => {}}
      onAdopt={() => {}}
      processes={PROCESSES}
      contentLocale="en"
      baseLocale="en"
      calls={calls}
      adoption={adoption}
    />,
  );
}
const en = studioCatalog.en;
const lineOf = (html: string) => html.match(/<p class="[^"]*">((?:Calls|No version of|Reading the versions|The versions of)[^<]*)<\/p>/)?.[1];
const commandTag = (html: string) => html.match(/<button[^>]*>Call the newest version<\/button>/)?.[0];

describe("the binding line", () => {
  it("names the newest version", () => {
    const html = renderCalls(LATEST(SIG(5)), callsOf(READY(versionOf(3), versionOf(5))));
    expect(lineOf(html)).toBe("Calls version 5, the newest version of “Credit check”.");
    expect(commandTag(html)).toBeUndefined();
  });

  it("names an older version and the newest", () => {
    const html = renderCalls(LATEST(SIG(3)), callsOf(READY(versionOf(3), versionOf(5))));
    expect(lineOf(html)).toBe("Calls version 3 of “Credit check”. Version 5 changed what it takes in or gives back.");
  });

  it("stands a none line in the warning callout", () => {
    const html = renderCalls(LATEST("typed"), callsOf(READY(versionOf(3), versionOf(5))));
    expect(lineOf(html)).toBe("No version of “Credit check” takes in and gives back what this step expects.");
    const none = html.match(/<p class="([^"]*)">No version of/)![1]!;
    const older = renderCalls(LATEST(SIG(3)), callsOf(READY(versionOf(3), versionOf(5)))).match(/<p class="([^"]*)">Calls version/)![1]!;
    expect(none).not.toBe(older);
    expect(none.split(" ").length).toBeGreaterThan(older.split(" ").length);
  });

  it("says the step stays when the newest version declares no contract", () => {
    const html = renderCalls(LATEST(SIG(3)), callsOf(READY(versionOf(3), versionOf(5, false))));
    expect(lineOf(html)).toBe("Calls version 3 of “Credit check”. Version 5 takes in and gives back nothing, so this step stays here.");
    expect(commandTag(html)).toBeUndefined();
  });

  it("reads loading, absent and failed lists", () => {
    const loading = renderCalls(LATEST(SIG(3)), callsOf({ status: "loading" }));
    const absent = renderCalls(LATEST(SIG(3)), undefined);
    const failed = renderCalls(LATEST(SIG(3)), callsOf({ status: "failed" }));
    expect(lineOf(loading)).toBe("Reading the versions of “Credit check”.");
    expect(lineOf(absent)).toBe("Reading the versions of “Credit check”.");
    expect(lineOf(failed)).toBe("The versions of “Credit check” could not load.");
    expect(commandTag(loading)).toBeUndefined();
    expect(commandTag(absent)).toBeUndefined();
    expect(commandTag(failed)).toBeUndefined();
  });

  it("shows no line for a pinned binding or a process the picker does not list", () => {
    expect(lineOf(renderCalls({ ...PINNED }, callsOf(READY(versionOf(3)))))).toBeUndefined();
    const html = renderCalls({ ...LATEST(SIG(3)), processId: "proc_99999999-9999-4999-8999-999999999999" as never }, callsOf(READY(versionOf(3))));
    expect(lineOf(html)).toBeUndefined();
  });

  it("moves with a typed signature", () => {
    const calls = callsOf(READY(versionOf(3), versionOf(5)));
    expect(lineOf(renderCalls(LATEST(SIG(3)), calls))).toContain("Calls version 3");
    expect(lineOf(renderCalls(LATEST(SIG(5)), calls))).toContain("Calls version 5");
  });
});

describe("the Call the newest version command", () => {
  const list = READY(versionOf(3), versionOf(5));

  it("is enabled once the bound and the newest body are loaded", () => {
    const html = renderCalls(LATEST(SIG(3)), callsOf(list, { "proc_11111111-1111-4111-8111-111111111111@3": BODY, "proc_11111111-1111-4111-8111-111111111111@5": BODY }));
    expect(commandTag(html)).toBeDefined();
    expect(commandTag(html)).not.toContain("disabled");
  });

  it("waits for the newest body and points at the waiting sentence", () => {
    const html = renderCalls(LATEST(SIG(3)), callsOf(list, { [`${CHILD}@3`]: BODY }));
    expect(commandTag(html)).toContain("disabled");
    const id = commandTag(html)!.match(/aria-describedby="([^"]*)"/)![1];
    expect(html).toContain(`<p id="${id}"`);
    expect(html).toContain(">Reading version 5…</p>");
  });

  it("waits for the bound body", () => {
    const html = renderCalls(LATEST(SIG(3)), callsOf(list, { [`${CHILD}@5`]: BODY }));
    expect(commandTag(html)).toContain("disabled");
    expect(html).toContain(">Reading version 3…</p>");
  });

  it("stays disabled after a failed body read and says so", () => {
    const html = renderCalls(LATEST(SIG(3)), callsOf(list, { [`${CHILD}@3`]: BODY, [`${CHILD}@5`]: { status: "failed" } }));
    expect(commandTag(html)).toContain("disabled");
    expect(html).toContain(">Version 5 could not load. A change to the draft tries again.</p>");
  });

  it("needs only the newest body from none", () => {
    const html = renderCalls(LATEST("typed"), callsOf(list, { [`${CHILD}@5`]: BODY }));
    expect(commandTag(html)).toBeDefined();
    expect(commandTag(html)).not.toContain("disabled");
  });

  it("is absent for a pinned binding", () => {
    expect(commandTag(renderCalls({ ...PINNED }, callsOf(list, { [`${CHILD}@5`]: BODY })))).toBeUndefined();
  });
});

describe("the result region", () => {
  it("stands in the DOM, empty, until a press, and prints the sentence after it", () => {
    const calls = callsOf(READY(versionOf(5)));
    const empty = renderCalls(LATEST(SIG(5)), calls);
    expect(empty).toMatch(/<p role="status" aria-live="polite"[^>]*><\/p>/);
    const full = renderCalls(LATEST(SIG(5)), calls, { text: "This step now calls version 5. Updated 1 condition.", write: 1, processId: CHILD, contractRef: SIG(5) });
    expect(full).toMatch(/<p role="status" aria-live="polite"[^>]*><span>This step now calls version 5\. Updated 1 condition\.<\/span><\/p>/);
  });
});

describe("a result sentence that no longer holds", () => {
  const calls = callsOf(READY(versionOf(5)));
  const said = { text: "This step now calls version 5.", write: 1, processId: CHILD, contractRef: SIG(5) };
  const region = /<p role="status" aria-live="polite"[^>]*><\/p>/;

  it("stays for the process and signature the press wrote", () => {
    expect(renderCalls(LATEST(SIG(5)), calls, said)).toContain("This step now calls version 5.");
  });

  it("empties, with the region still in the DOM, once the signature changes", () => {
    expect(renderCalls(LATEST("typed"), calls, said)).toMatch(region);
  });

  it("empties once another process is called", () => {
    const other = PROCESSES[1]!.processId;
    expect(renderCalls({ ...LATEST(SIG(5)), processId: other as never }, calls, said)).toMatch(region);
  });
});

describe("the adoption sentence", () => {
  const plan = (moved: number, stale: number) => ({ moved, stale, contractRef: "x", sources: [] });
  const rows: [string, boolean, number, number, string][] = [
    ["moved 0", false, 0, 0, "This step now calls version 5. No condition needed a change."],
    ["moved 1", false, 1, 0, "This step now calls version 5. Updated 1 condition."],
    ["moved 2", false, 2, 0, "This step now calls version 5. Updated 2 conditions."],
    ["from none", true, 0, 0, "This step now calls version 5."],
    ["from none, count ignored", true, 3, 0, "This step now calls version 5."],
    ["stale 1", false, 0, 1, "This step now calls version 5. No condition needed a change. 1 condition reads a value version 5 does not give back."],
    ["moved 2, stale 2", false, 2, 2, "This step now calls version 5. Updated 2 conditions. 2 conditions read a value version 5 does not give back."],
    ["from none, stale 1", true, 0, 1, "This step now calls version 5. 1 condition reads a value version 5 does not give back."],
  ];
  for (const [name, fromNone, moved, stale, expected] of rows) {
    it(`reads ${name}`, () => {
      expect(adoptionSentence(5, plan(moved, stale), fromNone)).toBe(expected);
    });
  }
});

describe("the Developer view", () => {
  it("holds the signature alone, closed on open, and no other control prints it", () => {
    const html = renderCalls(LATEST("sig_unique_digest"), callsOf(READY(versionOf(3))));
    const at = html.indexOf("<details");
    expect(at).toBeGreaterThan(-1);
    expect(html.slice(at)).toContain('value="sig_unique_digest"');
    expect(html.slice(0, at)).not.toContain("sig_unique_digest");
    expect(html.slice(at, html.indexOf(">", at))).not.toContain("open");
    expect(html.slice(at)).toContain(en["subprocess.developerView"]);
    expect(html.slice(at)).toContain(en["subprocess.contractRefCaption"]);
    expect(html.indexOf("</details>")).toBeGreaterThan(html.indexOf(en["subprocess.outputMappingLegend"]));
  });

  it("is absent for a pinned binding, which carries no signature", () => {
    expect(renderCalls({ ...PINNED }, undefined)).not.toContain("<details");
  });
});

describe("the binding switch", () => {
  const spec = (over: object) => ({ processId: CHILD as never, inputMapping: {}, outputMapping: {}, ...over }) as never;
  const vs = [versionOf(3), versionOf(4), versionOf(5, false)];

  it("takes the pinned version's signature, or an empty one without a list or a contract", () => {
    expect(bindingSwitch(spec({ versionBinding: "pinned", pinnedVersion: 3 }), "latest-at-spawn", vs).contractRef).toBe(SIG(3));
    expect(bindingSwitch(spec({ versionBinding: "pinned", pinnedVersion: 3 }), "latest-at-spawn", undefined).contractRef).toBe("");
    expect(bindingSwitch(spec({ versionBinding: "pinned", pinnedVersion: 5 }), "latest-at-spawn", vs).contractRef).toBe("");
  });

  it("takes the resolved version, else the newest listed, else 1", () => {
    expect(bindingSwitch(spec({ versionBinding: "latest-at-spawn", contractRef: SIG(4) }), "pinned", vs).pinnedVersion).toBe(4);
    expect(bindingSwitch(spec({ versionBinding: "latest-at-spawn", contractRef: "typed" }), "pinned", vs).pinnedVersion).toBe(5);
    expect(bindingSwitch(spec({ versionBinding: "latest-at-spawn", contractRef: "typed" }), "pinned", undefined).pinnedVersion).toBe(1);
  });
});

describe("the adoption wiring", () => {
  const source = readFileSync(new URL("../src/areas/studio/panels/StepPage.tsx", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const handler = source.slice(source.indexOf("const adoptNewest"), source.indexOf("const loadChildFile"));

  it("moves the focus to the binding select after the mutate", () => {
    expect(handler.indexOf("mutate(")).toBeGreaterThan(-1);
    expect(handler.indexOf("bindingRef.current?.focus()")).toBeGreaterThan(handler.indexOf("mutate("));
  });

  it("hands the editor the ref the focus returns to", () => {
    expect(source).toContain("bindingRef={bindingRef}");
    expect(readFileSync(new URL("../src/areas/studio/panels/SubprocessSpecEditor.tsx", import.meta.url), "utf8")).toContain("ref={bindingRef}");
  });
});
