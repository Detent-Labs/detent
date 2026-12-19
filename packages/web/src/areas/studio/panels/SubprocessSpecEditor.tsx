import { useId, type Ref } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import type { Expression, FieldId, SubprocessSpec } from "workflow-engine/schema";

type VersionBinding = SubprocessSpec["versionBinding"];
import type { DraftOf } from "../draft/types";
import type { DraftField } from "../draft/fields";
import type { ProcessSummary } from "../api/types.js";
import { t } from "../catalog.js";
import { processLabel } from "../draft/guided-labels.js";
import { specForProcess } from "../draft/subprocessSpec";
import { FieldExpressionMapEditor } from "./shared/FieldExpressionMapEditor";
import { fieldTargets, nextUnusedTarget, refTargets, type MapTarget } from "./shared/fieldExpressionMapLogic";
import type { ChildInputFields } from "./shared/useChildInputFields";
import type { CallsState } from "../draft/callFetch";
import { bindingSwitch, callView, commandNote } from "./subprocessCall";

type DraftSpec = DraftOf<SubprocessSpec>;
type MappingKind = "inputMapping" | "outputMapping";

const styles = stylex.create({
  field: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
  },
  note: {
    color: colors.textMuted,
    fontSize: "0.8rem",
    marginBlock: space.s1,
    marginInline: 0,
  },
  // The binding line: one sentence in ink. The `none` state takes the warning
  // callout (`DESIGN.md`): refusal text beside a 3px rule in the advisory role.
  line: {
    marginBlock: space.s1,
    marginInline: 0,
  },
  warning: {
    color: colors.refusal,
    borderLeftWidth: 3,
    borderLeftStyle: "solid",
    borderLeftColor: colors.advisory,
    paddingLeft: space.s2,
  },
  command: {
    alignSelf: "flex-start",
  },
  result: {
    margin: 0,
  },
  resultShown: {
    marginBlock: space.s1,
  },
  developer: {
    marginBlockStart: space.s3,
  },
  developerSummary: {
    cursor: "pointer",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: colors.textMuted,
  },
  mono: {
    fontFamily: fonts.mono,
    fontSize: "0.8rem",
  },
});

interface Props {
  value: DraftSpec | undefined;
  /** The calling process's own fields: the `outputMapping` targets. */
  fields: DraftField[];
  /** The called process's input fields: the `inputMapping` targets. */
  childInputs: ChildInputFields;
  onChange: (next: DraftSpec) => void;
  /** The processes an author may call, from GET /processes. Empty until the
   * fetch resolves, and after a failed one. */
  processes: ProcessSummary[];
  /** The locale the studio is displaying authored content in, so a picker
   * entry reads the process's own label in that locale. */
  contentLocale: string;
  /** The draft's base locale: an output-mapping field label falls back to it. */
  baseLocale: string;
  /** What the studio knows of the called processes' versions and bodies. */
  calls?: CallsState;
  /** The result region's text after "Call the newest version", and the write that made it. */
  adoption?: { text: string; write: number; processId: string; contractRef: string };
  /** Runs "Call the newest version". Absent where the page cannot adopt. */
  onAdopt?: () => void;
  /** The binding select, where the focus lands after an adoption. */
  bindingRef?: Ref<HTMLSelectElement>;
}

/**
 * The note under the `inputMapping` editor, when "+ add" is disabled or the
 * child's fields are not a usable list. `targets` is the list the editor's
 * select offers, so the note and "+ add" agree.
 */
function childInputsNote(childInputs: ChildInputFields, targets: readonly MapTarget[], mappedKeys: readonly string[]) {
  switch (childInputs.status) {
    case "loading":
      return t("subprocess.childInputsLoading");
    case "failed":
      return t("subprocess.childInputsFailed");
    case "unmatched":
      return t("subprocess.childInputsNoVersion");
    case "ready":
      if (targets.length === 0) return t("subprocess.childInputsNone");
      return nextUnusedTarget(targets, mappedKeys) === undefined ? t("subprocess.noteAllMapped") : undefined;
    default:
      return undefined;
  }
}

/**
 * Call-and-return subprocess wiring on a `subprocess`-type step (design.md,
 * .claude/rules/process-contract.md "Subprocesses").
 */
export function SubprocessSpecEditor({ value, fields, childInputs, onChange, processes, contentLocale, baseLocale, calls, adoption, onAdopt, bindingRef }: Props) {
  const noteId = useId();
  const commandNoteId = useId();
  const processId = value?.processId ?? "";
  // A stored id the list does not carry still has to keep its place in the
  // picker, or selecting the step would silently clear the call. It reads as
  // a process the author cannot open rather than as the raw id.
  const unlisted = processId !== "" && !processes.some((p) => p.processId === processId);

  const processPicker = (
    <label {...stylex.props(styles.field)}>
      {t("subprocess.processLabel")}
      <select
        value={processId}
        onChange={(e) => {
          if (!value && e.target.value === "") return;
          onChange(specForProcess(e.target.value, processes, value));
        }}
      >
        <option value="">{t("subprocess.selectProcess")}</option>
        {unlisted && <option value={processId}>{t("subprocess.unknownProcess")}</option>}
        {processes.map((process) => (
          <option key={process.processId} value={process.processId}>
            {processLabel(process, contentLocale)}
          </option>
        ))}
      </select>
    </label>
  );

  // A step with no spec shows the process select alone. The first pick writes
  // the whole spec, so no later control shows a state the draft lacks.
  // The picker prints a process label, never a `proc_` id
  // (`studio-guided-vocabulary`). The id itself stays one disclosure away, in
  // the step's raw JSON.
  if (!value) {
    return (
      <fieldset className="subprocess-spec">
        <legend>
          {t("subprocess.legend")}
        </legend>
        {processPicker}
      </fieldset>
    );
  }

  const update = (patch: Partial<DraftSpec>) => onChange({ ...value, ...patch });
  const binding = value.versionBinding ?? "pinned";
  const updateMapping = (kind: MappingKind, next: Partial<Record<FieldId, DraftOf<Expression>>>) =>
    update({ [kind]: next } as Partial<DraftSpec>);
  const inputTargets = refTargets(childInputs.fields);
  const note = childInputsNote(childInputs, inputTargets, Object.keys(value.inputMapping ?? {}));
  const called = processes.find((p) => p.processId === processId);
  const view = callView(value, calls, called ? processLabel(called, contentLocale) : undefined);
  const command = view?.command;
  const waitNote = command ? commandNote(command) : undefined;
  const listState = calls?.versions[processId];
  // The sentence holds only while the step still calls what the press moved it onto.
  const current = adoption && adoption.processId === processId && adoption.contractRef === (value.contractRef ?? "") ? adoption : undefined;

  return (
    <fieldset className="subprocess-spec">
      <legend>
        {t("subprocess.legend")}
      </legend>
      {processPicker}

      <label {...stylex.props(styles.field)}>
        {t("subprocess.bindingLegend")}
        <select
          ref={bindingRef}
          value={binding}
          onChange={(e) => update(bindingSwitch(value, e.target.value as VersionBinding, listState?.status === "ready" ? listState.versions : undefined))}
        >
          <option value="pinned">{t("subprocess.bindingPinned")}</option>
          <option value="latest-at-spawn">{t("subprocess.bindingLatest")}</option>
        </select>
      </label>
      {binding === "latest-at-spawn" && <p {...stylex.props(styles.note)}>{t("subprocess.bindingNote")}</p>}
      {binding === "pinned" && (
        <label {...stylex.props(styles.field)}>
          {t("subprocess.pinnedVersionLabel")}
          <input
            type="number"
            value={value.pinnedVersion ?? ""}
            onChange={(e) => update({ pinnedVersion: e.target.value === "" ? undefined : Number(e.target.value) })}
          />
        </label>
      )}
      {view && <p {...stylex.props(styles.line, view.line.warning && styles.warning)}>{view.line.text}</p>}
      {command && (
        <>
          <button
            type="button"
            className={`btn btn-secondary ${stylex.props(styles.command).className ?? ""}`}
            disabled={command.state !== "ready"}
            aria-describedby={waitNote ? commandNoteId : undefined}
            onClick={onAdopt}
          >
            {t("subprocess.callNewest")}
          </button>
          {waitNote && (
            <p id={commandNoteId} {...stylex.props(styles.note)}>
              {waitNote}
            </p>
          )}
        </>
      )}
      {/* The region stays in the DOM, and its text sits in a child keyed on the write, so each press is announced. */}
      {binding === "latest-at-spawn" && (
        <p role="status" aria-live="polite" {...stylex.props(styles.result, current && styles.resultShown)}>
          {current && <span key={current.write}>{current.text}</span>}
        </p>
      )}

      <FieldExpressionMapEditor
        legend={t("subprocess.inputMappingLegend")}
        addLabel={t("subprocess.addInputMapping")}
        removeLabel={t("subprocess.removeMappingEntry")}
        mapping={value.inputMapping}
        targets={inputTargets}
        addDisabled={childInputs.status !== "ready" || inputTargets.length === 0}
        addDescribedBy={note ? noteId : undefined}
        targetsKnown={childInputs.status === "ready"}
        onChange={(next) => updateMapping("inputMapping", next)}
      />
      {/* The region stays in the DOM, so a change from loading to failed is announced. */}
      <div role="status" id={noteId}>
        {note && <p {...stylex.props(styles.note)}>{note}</p>}
      </div>
      <FieldExpressionMapEditor
        legend={t("subprocess.outputMappingLegend")}
        addLabel={t("subprocess.addOutputMapping")}
        removeLabel={t("subprocess.removeMappingEntry")}
        mapping={value.outputMapping}
        targets={fieldTargets(fields, contentLocale, baseLocale)}
        onChange={(next) => updateMapping("outputMapping", next)}
      />
      {binding === "latest-at-spawn" && (
        <details {...stylex.props(styles.developer)}>
          <summary {...stylex.props(styles.developerSummary)}>{t("subprocess.developerView")}</summary>
          <label {...stylex.props(styles.field)}>
            {t("subprocess.contractRefCaption")}
            <input
              type="text"
              {...stylex.props(styles.mono)}
              value={value.contractRef ?? ""}
              onChange={(e) => update({ contractRef: e.target.value })}
            />
          </label>
        </details>
      )}
    </fieldset>
  );
}
