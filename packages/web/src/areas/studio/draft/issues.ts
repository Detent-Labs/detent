import type { Draft } from "./types";
import type { DraftField } from "./fields";

/** Depth-first search by id, mirroring the engine's `collectFieldsDeep` — a
 * field id is unique process-wide regardless of nesting depth, so a
 * `["fields", fieldId, ...]` path (used by the authored-content-localization
 * invariant) resolves to the right field whether it's top-level or nested
 * inside a `group`, without needing its positional index. */
function findFieldById(fields: DraftField[] | undefined, id: string): DraftField | undefined {
  for (const f of fields ?? []) {
    if (f.id === id) return f;
    const nested = findFieldById(f.fields, id);
    if (nested) return nested;
  }
  return undefined;
}

/** The deepest id-carrying field an index chain `fields[i].fields[j]`
 * reaches. The walk skips an id-less field on the chain. It stops at the
 * first index the tree does not hold. */
function fieldAtPath(fields: DraftField[] | undefined, path: readonly number[]): DraftField | undefined {
  let list = fields;
  let found: DraftField | undefined;
  for (const i of path) {
    const f = list?.[i];
    if (f === undefined) break;
    if (f.id) found = f;
    list = f.fields;
  }
  return found;
}

// "structural" covers src/schema/compile.ts's CompileValidationError — the
// seven harden-publish-validation write-path checks (unknown keys, the
// reserved action prefix, uncompilable/over-long patterns, unresolved
// outputMapping/contract field ids, non-identifier field keys, over-long
// authored strings, technical-field misuse), all reported in the same
// {loc, value, message} shape as "duration".
// "view" covers checkViewFlags (draft/view-flags.ts) — the studio's own
// findings over view.fields[], not an engine validator. It never blocks a
// publish; see studio-checks-rail's "The all-clear state stands only with no
// open issue" requirement.
export type IssueSource = "zod" | "cel" | "registry" | "duration" | "structural" | "view";
export type EntityType = "process" | "field" | "dataSource" | "step" | "path" | "timer" | "action" | "contract";

export interface EditorIssue {
  entityType: EntityType;
  entityId: string;
  message: string;
  source: IssueSource;
  /** The check's own location in the body, in the dotted-and-bracketed form
   * `tokenize` reads: `fields[0].validation.pattern`. `resolveLoc` collapses a
   * location to the entity it names, which is all the rails need; a surface
   * placing a check inside one entity needs the part that resolution drops.
   * The Fields view's zones read it through `panels/fieldCheckZone.ts`. */
  loc: string;
  /** The check has a place of its own: `checkPlace` answered a surface that
   * prints it, not the JSON surface and not nothing. The structural banner
   * (`showsStructuralBanner`) does not stand for a placed Zod issue. */
  placed?: true;
  /** One sentence an author can act on (`draft/checkSentence.ts`). `runValidation`
   * fills it for every issue; a hand-built issue may omit it. */
  sentence?: string;
}

/** The text a reader prints for an issue: its sentence, else its raw message. */
export function issueText(issue: Pick<EditorIssue, "sentence" | "message">): string {
  return issue.sentence ?? issue.message;
}

export interface Token {
  key: string;
  idx: number | undefined;
}

export function tokenize(loc: string): Token[] {
  return loc
    .split(".")
    .filter((s) => s.length > 0)
    .map((seg) => {
      const m = seg.match(/^([A-Za-z_][A-Za-z0-9_]*)(\[(\d+)\])?$/);
      if (!m) return { key: seg, idx: undefined };
      return { key: m[1], idx: m[3] !== undefined ? Number(m[3]) : undefined };
    });
}

/**
 * The key names past the field a location names. The walk starts at the first
 * `fields` token and follows the chain while it holds: `fields[i].fields[j]`
 * nests by index, and `fields.<id>` names its field by the token after it. The
 * first other key ends it, so a column key `fields` under `columnMapping` stays
 * in the tail. A location with no `fields` token has none.
 */
export function tailAfterField(tokens: readonly Token[]): string[] {
  let at = tokens.findIndex((token) => token.key === "fields");
  if (at === -1) return [];
  while (tokens[at]?.key === "fields") at += tokens[at]!.idx === undefined ? 2 : 1;
  return tokens.slice(at).map((token) => token.key);
}

/**
 * All four validators (`authoredProcessBody`'s Zod issues, `validateProcessBody`'s
 * `CelIssue[]`, `checkActionRegistry`'s `RegistryIssue[]`, `validateDurations`'s
 * `DurationIssue[]`) locate an issue with their own ad-hoc `loc`/`path`
 * convention, and the three non-Zod ones don't even agree with each other (e.g.
 * a step-level action is `onEntry.actions[i]` in `check.ts`'s CEL collector but
 * `onEntry[i]` in `registry-check.ts` and `compile.ts`). This walks tokens
 * tolerantly rather than pattern-matching one exact shape, and resolves to the
 * DEEPEST entity actually found — an id, since ids are the sole reference
 * anchor (.claude/rules/process-contract.md "Identity"), never an array position that array edits can
 * invalidate.
 */
export function resolveLoc(
  body: Draft,
  loc: (string | number)[] | string,
): { entityType: EntityType; entityId: string } {
  const tokens: Token[] = Array.isArray(loc)
    ? loc.reduce<Token[]>((acc, seg) => {
        if (typeof seg === "number") {
          if (acc.length > 0) acc[acc.length - 1].idx = seg;
          return acc;
        }
        acc.push({ key: seg, idx: undefined });
        return acc;
      }, [])
    : tokenize(loc);

  let stepIdx: number | undefined;
  const fieldPath: number[] = [];
  let fieldIdRef: string | undefined;
  let dataSourceIdx: number | undefined;
  let pathIdx: number | undefined;
  let timerIdx: number | undefined;
  let actionListKey: "onEntry" | "onExit" | "onCancel" | "onPath" | "onFire" | undefined;
  let actionIdx: number | undefined;
  let sawContract = false;
  let prevKey: string | undefined;

  for (const t of tokens) {
    switch (t.key) {
      case "workflow":
        break;
      case "steps":
        stepIdx = t.idx;
        break;
      case "fields":
        if (fieldIdRef === undefined && t.idx !== undefined && (fieldPath.length === 0 || prevKey === "fields")) fieldPath.push(t.idx);
        break;
      case "dataSources":
        dataSourceIdx = t.idx;
        break;
      case "paths":
        pathIdx = t.idx;
        break;
      case "timers":
        timerIdx = t.idx;
        break;
      case "onEntry":
      case "onExit":
      case "onCancel":
      case "onPath":
        actionListKey = t.key;
        if (t.idx !== undefined) actionIdx = t.idx;
        break;
      case "onFire":
        actionListKey = "onFire";
        break;
      case "actions":
        if (t.idx !== undefined) actionIdx = t.idx;
        break;
      case "contract":
        sawContract = true;
        break;
      default:
        // A field id appearing right after a BARE "fields" token (e.g. the
        // authored-content-localization invariant's `["fields", fieldId,
        // "label"]`), never after one that already carried its own bracketed
        // index (e.g. `checkPatterns`' string-form
        // "fields[0].validation.pattern") — there the next segment
        // ("validation") is a path segment, not a field id, and `fieldPath`
        // already holds an entry from the "fields[0]" token itself.
        if (prevKey === "fields" && fieldPath.length === 0 && fieldIdRef === undefined) fieldIdRef = t.key;
        break;
    }
    prevKey = t.key;
  }

  const step = stepIdx !== undefined ? body.workflow?.steps?.[stepIdx] : undefined;

  if (step && actionListKey && actionIdx !== undefined) {
    const list =
      actionListKey === "onFire"
        ? timerIdx !== undefined
          ? step.timers?.[timerIdx]?.onFire?.actions
          : undefined
        : actionListKey === "onPath"
          ? pathIdx !== undefined
            ? step.paths?.[pathIdx]?.onPath
            : undefined
          : step[actionListKey];
    const action = list?.[actionIdx];
    if (action?.id) return { entityType: "action", entityId: action.id };
  }

  if (step && timerIdx !== undefined) {
    const timer = step.timers?.[timerIdx];
    if (timer?.id) return { entityType: "timer", entityId: timer.id };
  }

  if (step && pathIdx !== undefined) {
    const path = step.paths?.[pathIdx];
    if (path?.id) return { entityType: "path", entityId: path.id };
  }

  if (step?.id) return { entityType: "step", entityId: step.id };

  const field = fieldIdRef !== undefined ? findFieldById(body.fields, fieldIdRef) : fieldAtPath(body.fields, fieldPath);
  if (field?.id) return { entityType: "field", entityId: field.id };

  const dataSource = dataSourceIdx !== undefined ? body.dataSources?.[dataSourceIdx] : undefined;
  if (dataSource?.id) return { entityType: "dataSource", entityId: dataSource.id };

  if (sawContract) return { entityType: "contract", entityId: "contract" };

  return { entityType: "process", entityId: "process" };
}
