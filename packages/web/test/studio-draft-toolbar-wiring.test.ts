import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";

/**
 * `useDraftToolbarActions` in `DraftToolbar.tsx` carries four lines of the
 * layout half of the dirty state, and `studio-draftToolbarState.test.ts` calls
 * none of them: it restates the sequences by hand. Each line passes that test
 * when deleted.
 *
 * 1. `doSave` advances the saved layout on the success branch. Without it, a
 *    layout-only save reads "Unsaved changes" for the rest of the session.
 * 2. The save-state update receives an updater that passes `landed.layout`, the
 *    layout that reached the server, to `applySaveResult`. A plain value, or the
 *    state read when the answer arrives, drops a drag made during the request.
 *    The sent layout drops a drag whose send answered 409 over a lost send that
 *    landed. `onSaveState` is a `Dispatch<SetStateAction<...>>`, so a plain value
 *    still type-checks.
 * 3. `publish` flushes on `dirty`, built from `isDraftDirty`. The body-only
 *    `isDirty` lets a layout-only difference publish without landing. `runPublish`
 *    holds no save of its own.
 * 4. `adoptDraft` hands `onSavedLayoutChange` the layout it hands `applyReload`,
 *    so a reloaded draft reads clean.
 * 5. `adoptDraft` checks the fetched body with `checkDraftShape` before `replace`.
 *    A failing body calls `drop()`, then `onMalformedDraft`, and answers `false`.
 *    `reload` and the save point restore stop on `false`: a reload sets no failure
 *    and reads no permission, and a restore never reaches `onRestored`.
 *
 * A source test in the idiom `studio-stash-wiring.test.ts` uses: no harness in
 * this package can click a control or run a request. `scan` returns one name
 * per violation. The first test asserts the real file has none. The rest apply
 * one in-memory mutation to the real file and assert the matching violation
 * appears, so each pin is proved to fire. The working tree is never touched.
 */
const DRAFT_TOOLBAR = "src/areas/studio/panels/DraftToolbar.tsx";

/** Block comments first, then line comments, as `studio-leave-guard.test.ts`
 * strips: a name in a comment is not wiring. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/** The text between the brace at `open` and its matching close brace. */
function braced(code: string, open: number): string | undefined {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === "{") depth++;
    else if (code[i] === "}" && --depth === 0) return code.slice(open + 1, i);
  }
  return undefined;
}

/** The body of the first brace pair after `const name =`. For `doSave` and
 * `adoptDraft` that is its own arrow function. For `runPublish` it is the callback
 * handed to `withUnauthorized`. */
function bodyAfter(code: string, name: string): string | undefined {
  const m = new RegExp(`\\bconst\\s+${name}\\s*=`).exec(code);
  if (!m) return undefined;
  const open = code.indexOf("{", m.index);
  return open < 0 ? undefined : braced(code, open);
}

function scan(source: string): string[] {
  const code = stripComments(source);
  const violations: string[] = [];

  const save = bodyAfter(code, "doSave");
  if (save === undefined) violations.push("doSave not found");
  else {
    const success = /\bif\s*\(\s*result\s*\)\s*\{/.exec(save);
    const successBlock = success ? braced(save, success.index + success[0].length - 1) : undefined;
    if (successBlock === undefined || !/\bonSavedLayoutChange\s*\(\s*result\.layout\s*\)/.test(successBlock)) {
      violations.push("doSave success branch does not call onSavedLayoutChange(result.layout)");
    }
    if (!/\bsaveDraft\s*\([^;]*\blayout:\s*sentLayout\b/.test(save)) violations.push("doSave does not send sentLayout");
    if (!/\bonSaveState\s*\(\s*\(\s*(\w+)\s*\)\s*=>\s*applySaveResult\s*\(\s*\1\s*,\s*result\s*,\s*landed\.layout\s*\)\s*\)/.test(save)) {
      violations.push("doSave does not hand onSaveState an updater that passes the landed layout to applySaveResult");
    }
  }

  const dirty = /\bconst\s+dirty\s*=\s*useMemo\s*\(\s*\(\)\s*=>\s*([^,]*(?:,[^,]*){0,3})\s*,\s*\[/.exec(code)?.[1] ?? "";
  if (!/\bisDraftDirty\s*\(\s*draft\s*,\s*savedBody\s*,\s*saveState\.layout\s*,\s*savedLayout\s*\)/.test(dirty)) {
    violations.push("dirty does not read isDraftDirty(draft, savedBody, saveState.layout, savedLayout)");
  }
  if (/\bisDirty\s*\(/.test(dirty)) violations.push("dirty reads the body-only isDirty");

  const open = bodyAfter(code, "publish");
  if (open === undefined) violations.push("publish not found");
  else if (!/\bif\s*\(\s*!dirty\s*&&\s*!saving\s*\)\s*return;[\s\S]*\bflush\s*\(\s*\)/.test(open)) {
    violations.push("publish does not hurry a dirty draft through flush");
  }

  const publish = bodyAfter(code, "runPublish");
  if (publish === undefined) violations.push("runPublish not found");
  else {
    if (/\bdoSave\b/.test(publish)) violations.push("runPublish holds a doSave");
    if (!/^\s*clearError\(\);/.test(publish)) violations.push("runPublish does not clear the last refusal first");
  }

  const discard = bodyAfter(code, "runDiscard");
  if (discard === undefined) violations.push("runDiscard not found");
  else if (!/^\s*clearError\(\);/.test(discard)) violations.push("runDiscard does not clear the last refusal first");

  const adopt = bodyAfter(code, "adoptDraft");
  if (adopt === undefined) violations.push("adoptDraft not found");
  else {
    const handed = /\bapplyReload\s*\(\s*\{[^}]*\blayout:\s*([\w.]+)/.exec(adopt)?.[1];
    const saved = /\bonSavedLayoutChange\s*\(\s*([\w.]+)\s*\)/.exec(adopt)?.[1];
    if (handed !== "record.layout" || saved !== handed) {
      violations.push("adoptDraft does not hand onSavedLayoutChange the record.layout it hands applyReload");
    }
  }

  if (adopt !== undefined) {
    const check = adopt.search(/\bcheckDraftShape\s*\(\s*record\.body\s*\)/);
    const replaceAt = adopt.search(/\breplace\s*\(/);
    if (check < 0 || replaceAt < 0 || check > replaceAt) violations.push("adoptDraft does not check the shape before replace");
    const refusal = /\bif\s*\(\s*issues\.length\s*>\s*0\s*\)\s*\{/.exec(adopt);
    const block = refusal ? braced(adopt, refusal.index + refusal[0].length - 1) : undefined;
    const dropAt = block?.search(/\bdrop\s*\(\s*\)/) ?? -1;
    const callAt = block?.search(/\bonMalformedDraft\s*\(\s*record\s*,\s*issues\s*\)/) ?? -1;
    const returnAt = block?.search(/\breturn\s+false\b/) ?? -1;
    if (dropAt < 0 || callAt < dropAt || returnAt < callAt) {
      violations.push("adoptDraft does not drop, call onMalformedDraft and return false, in that order, on a failing body");
    }
  }

  const reloadBody = bodyAfter(code, "reload");
  if (reloadBody === undefined) violations.push("reload not found");
  else {
    const stop = reloadBody.search(/\bif\s*\(\s*!adoptDraft\s*\(\s*record\s*\)\s*\)\s*return;/);
    const after = reloadBody.search(/\bsetFailure\s*\(\s*undefined\s*\)/);
    if (stop < 0 || after < stop) violations.push("reload does not stop on an adoptDraft that answers false");
  }

  // `restoreSavePoint`'s first brace pair is a type argument, so the whole file is read.
  if (!/\bif\s*\(\s*adoptDraft\s*\(\s*record\s*\)\s*\)\s*onRestored\?\.\(\s*record\s*\)/.test(code)) {
    violations.push("restoreSavePoint calls onRestored whether or not adoptDraft adopted");
  }

  return violations;
}

/** Replaces the first match in `code`. It fails when nothing matches, so a
 * mutation that drifted from the source cannot pass as a clean scan. */
function mutate(code: string, from: RegExp, to: string): string {
  const out = code.replace(from, to);
  expect(out, `the mutation ${String(from)} matched nothing in DraftToolbar.tsx`).not.toBe(code);
  return out;
}

const real = stripComments(readFileSync(new URL(`../${DRAFT_TOOLBAR}`, import.meta.url).pathname, "utf8"));

describe("DraftToolbar.tsx wires the saved layout", () => {
  it("the real DraftToolbar.tsx has no violation", () => {
    expect(scan(real)).toEqual([]);
  });

  it("a retry that keeps the last refusal is flagged, since it neither scrolls nor announces again", () => {
    const publish = mutate(real, /(const runPublish = [^{]*\{)\s*clearError\(\);/, "$1");
    expect(scan(publish)).toEqual(["runPublish does not clear the last refusal first"]);
    const discard = mutate(real, /(const runDiscard = [^{]*\{)\s*clearError\(\);/, "$1");
    expect(scan(discard)).toEqual(["runDiscard does not clear the last refusal first"]);
  });

  it("a save that leaves the saved layout behind is flagged", () => {
    const dropped = mutate(real, /\s*onSavedLayoutChange\(result\.layout\);/, "");
    expect(scan(dropped)).toEqual(["doSave success branch does not call onSavedLayoutChange(result.layout)"]);
  });

  it("a saved layout advanced outside the success branch is flagged", () => {
    const dropped = mutate(real, /\s*onSavedLayoutChange\(result\.layout\);/, "");
    const outside = mutate(dropped, /(\n\s*setFailure\(undefined\);)/, "\nonSavedLayoutChange(saveState.layout);$1");
    expect(scan(outside)).toEqual(["doSave success branch does not call onSavedLayoutChange(result.layout)"]);
  });

  it("a layout advance in a comment is not wiring", () => {
    const commented = mutate(real, /onSavedLayoutChange\(result\.layout\);/, "// onSavedLayoutChange(result.layout);");
    expect(scan(commented)).toEqual(["doSave success branch does not call onSavedLayoutChange(result.layout)"]);
  });

  it("a save state that takes a plain value is flagged", () => {
    const plain = mutate(real, /onSaveState\(\(current\) => applySaveResult\(current, result, landed\.layout\)\)/, "onSaveState(applySaveResult(saveState, result, landed.layout))");
    expect(scan(plain)).toEqual(["doSave does not hand onSaveState an updater that passes the landed layout to applySaveResult"]);
  });

  it("an updater that drops the landed layout is flagged", () => {
    const dropped = mutate(real, /applySaveResult\(current, result, landed\.layout\)/, "applySaveResult(current, result)");
    expect(scan(dropped)).toEqual(["doSave does not hand onSaveState an updater that passes the landed layout to applySaveResult"]);
  });

  it("an updater that passes the sent layout is flagged, since a landed lost send would overwrite a newer drag", () => {
    const sent = mutate(real, /applySaveResult\(current, result, landed\.layout\)/, "applySaveResult(current, result, sentLayout)");
    expect(scan(sent)).toEqual(["doSave does not hand onSaveState an updater that passes the landed layout to applySaveResult"]);
  });

  it("an updater that reads another state than its own parameter is flagged", () => {
    const other = mutate(real, /applySaveResult\(current, result, landed\.layout\)/, "applySaveResult(saveState, result, landed.layout)");
    expect(scan(other)).toEqual(["doSave does not hand onSaveState an updater that passes the landed layout to applySaveResult"]);
  });

  it("a save request that sends another layout than sentLayout is flagged", () => {
    const other = mutate(real, /layout: sentLayout,/, "layout: saveState.layout,");
    expect(scan(other)).toEqual(["doSave does not send sentLayout"]);
  });

  it("a dirty state built on the body-only isDirty is flagged", () => {
    const bodyOnly = mutate(real, /isDraftDirty\(draft, savedBody, saveState\.layout, savedLayout\)/, "isDirty(draft, savedBody)");
    expect(scan(bodyOnly)).toEqual([
      "dirty does not read isDraftDirty(draft, savedBody, saveState.layout, savedLayout)",
      "dirty reads the body-only isDirty",
    ]);
  });

  it("a dirty state that compares against the wrong saved layout is flagged", () => {
    const wrong = mutate(real, /isDraftDirty\(draft, savedBody, saveState\.layout, savedLayout\)/, "isDraftDirty(draft, savedBody, saveState.layout, saveState.layout)");
    expect(scan(wrong)).toEqual(["dirty does not read isDraftDirty(draft, savedBody, saveState.layout, savedLayout)"]);
  });

  it("a publish that saves on its own again is flagged", () => {
    const chained = mutate(real, /(const runPublish = [^{]*\{\s*clearError\(\);)/, "$1\nawait doSave();");
    expect(scan(chained)).toEqual(["runPublish holds a doSave"]);
  });

  it("a publish that leaves a dirty draft unhurried is flagged", () => {
    const unhurried = mutate(real, /if \(!dirty && !saving\) return;[\s\S]*?\}\);(\s*\};)/, "$1");
    expect(scan(unhurried)).toEqual(["publish does not hurry a dirty draft through flush"]);
  });

  it("an adopted draft that leaves the saved layout behind is flagged", () => {
    const dropped = mutate(real, /\s*onSavedLayoutChange\(record\.layout\);/, "");
    expect(scan(dropped)).toEqual(["adoptDraft does not hand onSavedLayoutChange the record.layout it hands applyReload"]);
  });

  it("an adopted draft that saves another layout than it applies is flagged", () => {
    const other = mutate(real, /onSavedLayoutChange\(record\.layout\);/, "onSavedLayoutChange(saveState.layout);");
    expect(scan(other)).toEqual(["adoptDraft does not hand onSavedLayoutChange the record.layout it hands applyReload"]);
    const copy = mutate(real, /onSavedLayoutChange\(record\.layout\);/, "onSavedLayoutChange({ ...record.layout });");
    expect(scan(copy)).toEqual(["adoptDraft does not hand onSavedLayoutChange the record.layout it hands applyReload"]);
  });

  it("an adoption that replaces before it checks the shape is flagged", () => {
    const unchecked = mutate(real, /\bcheckDraftShape\(record\.body\)/, "[]");
    expect(scan(unchecked)).toEqual(["adoptDraft does not check the shape before replace"]);
  });

  it("a refusal that calls the callback before drop(), so the unmount would keep a copy, is flagged", () => {
    const swapped = mutate(real, /drop\(\);(\s*)onMalformedDraft\(record, issues\);/, "onMalformedDraft(record, issues);$1drop();");
    expect(scan(swapped)).toEqual(["adoptDraft does not drop, call onMalformedDraft and return false, in that order, on a failing body"]);
  });

  it("a refusal that answers true is flagged", () => {
    const adopted = mutate(real, /(onMalformedDraft\(record, issues\);\s*)return false;/, "$1return true;");
    expect(scan(adopted)).toContain("adoptDraft does not drop, call onMalformedDraft and return false, in that order, on a failing body");
  });

  it("a reload that goes on after a refused adoption is flagged", () => {
    const goes = mutate(real, /if \(!adoptDraft\(record\)\) return;/, "adoptDraft(record);");
    expect(scan(goes)).toEqual(["reload does not stop on an adoptDraft that answers false"]);
  });

  it("a save point restore that reports a refused adoption is flagged", () => {
    const reports = mutate(real, /if \(adoptDraft\(record\)\) onRestored\?\.\(record\);/, "adoptDraft(record);\nonRestored?.(record);");
    expect(scan(reports)).toEqual(["restoreSavePoint calls onRestored whether or not adoptDraft adopted"]);
  });

  it("whitespace and line breaks inside a call change no verdict", () => {
    const spread = mutate(real, /onSavedLayoutChange\(result\.layout\);/, "onSavedLayoutChange(\n  result.layout\n);");
    expect(scan(spread)).toEqual([]);
  });
});

describe("EditScreen.tsx opens the repair screen for a malformed fetch", () => {
  const screen = stripComments(readFileSync(new URL("../src/areas/studio/screens/EditScreen.tsx", import.meta.url).pathname, "utf8"));

  it("builds the record with malformedRecord from the last load and the surface's permission report", () => {
    expect(screen).toMatch(/onMalformedDraft=\{\(record, surfaceCanPublish, issues\) => openRepair\(malformedRecord\(state\.record, surfaceCanPublish, record\), issues\)\}/);
  });

  it("hands the surface's own permission report along with the fetched record", () => {
    expect(screen).toMatch(/onMalformedDraft: \(record, issues\) => onMalformedDraft\(record, canPublish, issues\)/);
  });
});
