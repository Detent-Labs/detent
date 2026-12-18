import type { EditorIssue, IssueSource } from "./issues";
import type { ValidationResult } from "./validation";

/** Group display order, which is no run order. Zod comes first, since every
 * other group holds back without it. The four engine groups follow, and
 * view comes last as the studio's own findings. The run order differs:
 * `compileProcessBody` runs durations before the structural checks.
 * Likewise, `validateReferences` runs registry before CEL. */
export const CHECK_SOURCES: IssueSource[] = ["zod", "structural", "cel", "registry", "duration", "view"];

export interface CheckGroup {
  source: IssueSource;
  issues: EditorIssue[];
  /** True when this group's checks did not run for the loaded draft — never
   * "empty" and never "passing". See `studio-checks-rail`'s "The held-back
   * reading follows what ran" requirement. */
  heldBack: boolean;
  /** Set on the registry group alone, always `true`: the studio holds no
   * live plugin registry, so the config-validation half, who-acts config apart, stays held back
   * for the whole session, independent of `heldBack` — the type-resolution
   * half can read clear or issue-carrying at the same time. A who-acts config
   * is the one position the studio checks (`assignmentConfigGaps`); actions and
   * data sources keep this flag true. */
  registryConfigHeldBack?: boolean;
  /** Set on the structural group alone, always `true`: `checkUnknownKeys`
   * needs the raw authored body, and the studio holds only the Zod-parsed,
   * already-stripped one — independent of `heldBack`, the same shape as
   * `registryConfigHeldBack`. */
  unknownKeysHeldBack?: boolean;
}

/** Per-group held-back state (studio-checks-rail spec, design.md's
 * "Duration and structural checks keep running before the Zod gate"
 * section):
 * - `zod` never holds back — it is the first check and always runs.
 * - `structural` holds back on `dimensions.structural !== "ran"`. A
 *   duration failure stops `compileProcessBody` before the structural
 *   checks. A Zod-invalid draft whose compile pass raised nothing reports
 *   `structural` as `not-run` (`src/validate.ts:134`).
 * - `cel`/`registry` hold back when `dimensions.structural !== "ran"`, OR
 *   the structural group's own issue list is non-empty — `dimensions.structural`
 *   alone reads "ran" both when the twelve structural checks pass cleanly and
 *   when they run and raise a `CompileValidationError`, so the issue-list
 *   check is what tells "compiled cleanly" apart from "ran and failed."
 *   `registry` additionally holds back when `dimensions.actionType !==
 *   "ran"` — the three type-resolution dimensions run together off one
 *   `registryDescription` input, so any one of them stands in for whether
 *   that input has resolved.
 * - `duration`/`view` hold back on `!validation.zodValid` alone —
 *   `validateDurations` and `checkViewFlags` both read the Zod-parsed body
 *   directly, needing no compiled one.
 */
function heldBackFor(
  source: IssueSource,
  validation: Pick<ValidationResult, "zodValid" | "dimensions">,
  structuralIssueCount: number,
): boolean {
  switch (source) {
    case "zod":
      return false;
    case "structural":
      return validation.dimensions.structural !== "ran";
    case "cel":
      return validation.dimensions.structural !== "ran" || structuralIssueCount > 0;
    case "registry":
      return validation.dimensions.structural !== "ran" || structuralIssueCount > 0 || validation.dimensions.actionType !== "ran";
    case "duration":
    case "view":
      return !validation.zodValid;
  }
}

/** What the line's Developer view lists as not run yet: each held-back source
 * that printed no row of its own. `shown` is the rows the rail prints, so a
 * narrowed list keeps a source whose row stands on another step. */
export function heldBackKinds(groups: readonly CheckGroup[], shown: readonly Pick<EditorIssue, "source">[]): IssueSource[] {
  return groups.filter((g) => g.heldBack && !shown.some((issue) => issue.source === g.source)).map((g) => g.source);
}

/** The checks rail's one read of `validation`: every source in display
 * order, each carrying its own issues and held-back state. */
export function groupChecksBySource(validation: ValidationResult): CheckGroup[] {
  const structuralIssueCount = validation.issues.filter((i) => i.source === "structural").length;
  return CHECK_SOURCES.map((source) => {
    const group: CheckGroup = {
      source,
      issues: validation.issues.filter((i) => i.source === source),
      heldBack: heldBackFor(source, validation, structuralIssueCount),
    };
    if (source === "registry") group.registryConfigHeldBack = true;
    if (source === "structural") group.unknownKeysHeldBack = true;
    return group;
  });
}

/** Whether the rail has nothing left to report: every group ran, and none of
 * them carries an open issue. `registryConfigHeldBack`/`unknownKeysHeldBack`
 * never factor in — both stay `true` in the studio session on purpose, and
 * neither blocks "all clear" (see `studio-checks-rail`'s "Publishing keeps two
 * checks the studio cannot run" requirement). This no
 * longer tracks publishability alone either: the `view` group's entries
 * never block a publish (they are the studio's own findings, not an engine
 * validator), so a draft can be publishable while this reads false, on a
 * `view`-only entry. */
export function allChecksClear(groups: readonly CheckGroup[]): boolean {
  return groups.every((g) => !g.heldBack && g.issues.length === 0);
}

/** What the Checks tab's colored count reads (`studio-process-tabs`): the
 * worst open issue, over three states and no fourth. */
export type ChecksDotState = "blocker" | "advisory" | "clear";

/**
 * The severity read of `groups`, consumed by the Checks tab's colored count
 * and by the publish-confirm dialog's own blocked state. The `view` group
 * holds the studio's own findings over a draft the engine would publish, so
 * its entries are advisory: they never refuse a publish. Every other group
 * is an engine validator, so one open entry there blocks.
 *
 * A held-back group takes the blocker state, never the clear one. Its checks
 * have not run, so nothing yet says the draft would publish. The one
 * exception is a draft with no step (`noStepYet`) and no open issue: nothing
 * has run because nothing exists to check, so the count reads clear.
 */
export function checksDotState(groups: readonly CheckGroup[], noStepYet = false): ChecksDotState {
  if (noStepYet && groups.every((g) => g.issues.length === 0)) return "clear";
  if (groups.some((g) => g.heldBack || (g.source !== "view" && g.issues.length > 0))) return "blocker";
  return groups.some((g) => g.issues.length > 0) ? "advisory" : "clear";
}

/** The Checks tab's three subjects, in display order. */
export type CheckSubjectName = "steps" | "fields" | "publishing";

export const CHECK_SUBJECTS: CheckSubjectName[] = ["steps", "fields", "publishing"];

export interface CheckSubject {
  subject: CheckSubjectName;
  issues: EditorIssue[];
}

/** The subject a process-level issue joins by the first segment of its `loc`:
 * a location under `workflow`, or the compile pass's `steps[i]`, is a step's,
 * one under `fields` or `dataSources` a field's. Anything else stands before
 * publishing. */
function processIssueSubject(loc: string): CheckSubjectName {
  const head = loc.match(/^[A-Za-z_][A-Za-z0-9_]*/)?.[0];
  if (head === "workflow" || head === "steps") return "steps";
  if (head === "fields" || head === "dataSources") return "fields";
  return "publishing";
}

function subjectOf(issue: EditorIssue): CheckSubjectName {
  switch (issue.entityType) {
    case "step":
    case "path":
    case "timer":
    case "action":
      return "steps";
    case "field":
    case "dataSource":
      return "fields";
    case "process":
      return processIssueSubject(issue.loc);
    default:
      return "publishing";
  }
}

/** The index in a `loc`'s `steps[i]` segment. A location naming no step
 * reads -1, so it stands above the step rows. */
function stepIndexOf(loc: string): number {
  const m = loc.match(/(?:^|\.)steps\[(\d+)\]/);
  return m ? Number(m[1]) : -1;
}

/** The Checks tab's rows by subject (`studio-checks-rail`): every subject in
 * display order, each with its issues. Inside Steps the rows follow the
 * draft's step order, and a stable sort keeps every other order. */
export function groupChecksBySubject(validation: Pick<ValidationResult, "issues">): CheckSubject[] {
  return CHECK_SUBJECTS.map((subject) => {
    const issues = validation.issues.filter((issue) => subjectOf(issue) === subject);
    if (subject === "steps") issues.sort((a, b) => stepIndexOf(a.loc) - stepIndexOf(b.loc));
    return { subject, issues };
  });
}

/** The severity word a row prints: the same rule as `checksDotState`, where a
 * `view` finding is advisory and every other source blocks. */
export function issueSeverity(issue: Pick<EditorIssue, "source">): "blocker" | "advisory" {
  return issue.source === "view" ? "advisory" : "blocker";
}

/** How many issues block a publish: the rows whose `issueSeverity` reads
 * `"blocker"`. A held-back check has no row, so it adds none. */
export function blockingRowCount(issues: readonly Pick<EditorIssue, "source">[]): number {
  return issues.filter((issue) => issueSeverity(issue) === "blocker").length;
}
