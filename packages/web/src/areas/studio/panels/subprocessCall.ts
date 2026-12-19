import type { VersionSummary } from "../../../api/types.js";
import { t, type CatalogKey } from "../catalog.js";
import { bodyKey, type BodyState, type CallsState } from "../draft/callFetch";
import { bindingStatus, boundVersion } from "../draft/callVersions";
import { planAdoption, type AdoptionPlan, type ContractBody } from "../draft/adoptContract";
import type { DraftSubprocessSpec } from "../draft/subprocessSpec";
import type { Draft } from "../draft/types";
import { fill } from "./shared/optionText";

/** The binding line: its sentence and whether it stands in the warning callout. */
export interface BindingLine {
  text: string;
  warning: boolean;
}

/** The command under the binding line. `ready` carries what a press adopts. */
export type CallCommand =
  | { state: "ready"; version: number; from: ContractBody | undefined; to: ContractBody; contractRef: string }
  | { state: "waiting"; version: number }
  | { state: "failed"; version: number };

export interface CallView {
  line: BindingLine;
  /** Absent for the status newest, an uncontracted newest version and a failed list. */
  command: CallCommand | undefined;
}

const newestOf = (versions: readonly VersionSummary[]) =>
  versions.reduce<VersionSummary | undefined>((best, v) => (best === undefined || v.version > best.version ? v : best), undefined);

const line = (key: CatalogKey, slots: Record<string, string>, warning = false): BindingLine => ({ text: fill(t(key), slots), warning });

/**
 * What a `latest-at-spawn` call shows under the binding select: the binding
 * line and the command. A pinned binding, a step with no process and a process
 * the picker does not list show neither.
 */
export function callView(spec: DraftSubprocessSpec | undefined, calls: CallsState | undefined, processLabel: string | undefined): CallView | undefined {
  const processId = spec?.processId;
  if (!spec || !processId || spec.versionBinding !== "latest-at-spawn" || processLabel === undefined) return undefined;
  const process = { process: processLabel };
  const list = calls?.versions[processId];
  if (list?.status === "failed") return { line: line("subprocess.bindingFailed", process), command: undefined };
  if (list?.status !== "ready") return { line: line("subprocess.bindingReading", process), command: undefined };
  const status = bindingStatus(spec, list.versions);
  if (!status) return undefined;
  if (status.kind === "newest") return { line: line("subprocess.bindingNewest", { ...process, version: String(status.version) }), command: undefined };

  const newest = status.newest === undefined ? undefined : list.versions.find((v) => v.version === status.newest);
  const newestSignature = newest?.contractSignature;
  const none = status.kind === "none";
  const uncontracted = newest !== undefined && newestSignature === undefined;
  let text: BindingLine;
  if (none) text = line("subprocess.bindingNone", process, true);
  else if (uncontracted) text = line("subprocess.bindingNewestUncontracted", { ...process, version: String(status.version), newest: String(status.newest) });
  else text = line("subprocess.bindingOlder", { ...process, version: String(status.version), newest: String(status.newest) });
  if (newest === undefined || newestSignature === undefined) return { line: text, command: undefined };

  // The bound body first, then the newest: the first one not loaded names the wait.
  const needed: { version: number; state: BodyState | undefined }[] = [];
  if (!none) needed.push({ version: status.version, state: calls?.bodies[bodyKey(processId, status.version)] });
  needed.push({ version: newest.version, state: calls?.bodies[bodyKey(processId, newest.version)] });
  const open = needed.find((n) => n.state?.status !== "ready");
  if (open) return { line: text, command: { state: open.state?.status === "failed" ? "failed" : "waiting", version: open.version } };
  const bodyOf = (n: (typeof needed)[number]) => (n.state as { status: "ready"; body: unknown }).body as ContractBody;
  return {
    line: text,
    command: {
      state: "ready",
      version: newest.version,
      from: none ? undefined : bodyOf(needed[0]!),
      to: bodyOf(needed[needed.length - 1]!),
      contractRef: newestSignature,
    },
  };
}

/** The sentence under a waiting or failed command. */
export function commandNote(command: CallCommand): string | undefined {
  if (command.state === "ready") return undefined;
  return fill(t(command.state === "waiting" ? "subprocess.callNewestWaiting" : "subprocess.callNewestFailed"), { version: String(command.version) });
}

/**
 * The result region's text after a press. A `none` adoption maps no key, so it
 * prints the bare sentence and no count. Otherwise it counts the moved
 * expressions, then adds the stale count when it is 1 or more.
 */
export function adoptionSentence(version: number, plan: AdoptionPlan, fromNone: boolean): string {
  const v = String(version);
  const parts: string[] = [];
  if (fromNone) parts.push(fill(t("subprocess.callNewestBare"), { version: v }));
  else if (plan.moved === 0) parts.push(fill(t("subprocess.callNewestZero"), { version: v }));
  else if (plan.moved === 1) parts.push(fill(t("subprocess.callNewestOne"), { version: v }));
  else parts.push(fill(t("subprocess.callNewestMany"), { version: v, count: String(plan.moved) }));
  if (plan.stale >= 1) parts.push(fill(t(plan.stale === 1 ? "subprocess.callNewestStaleOne" : "subprocess.callNewestStaleMany"), { version: v, count: String(plan.stale) }));
  return parts.join(" ");
}

/** The plan and sentence of a press, read from the draft before the write. */
export function planCommand(draft: Draft, stepId: string, command: Extract<CallCommand, { state: "ready" }>): { plan: AdoptionPlan; text: string } {
  const plan = planAdoption(draft, stepId, command.from, command.to, command.contractRef);
  return { plan, text: adoptionSentence(command.version, plan, command.from === undefined) };
}

/**
 * The fields a switch to `to` writes (design D10). Pinned to latest-at-spawn
 * keeps the pinned version's signature, `""` when the list is not ready or
 * that version declares no contract. The other way keeps the version the
 * binding resolves, else the newest listed, else 1 while the list is not ready.
 */
export function bindingSwitch(
  spec: DraftSubprocessSpec,
  to: "pinned" | "latest-at-spawn",
  versions: readonly VersionSummary[] | undefined,
): Pick<DraftSubprocessSpec, "versionBinding" | "pinnedVersion" | "contractRef"> {
  if (to === "latest-at-spawn") {
    const pinned = versions?.find((v) => v.version === spec.pinnedVersion);
    return { versionBinding: to, pinnedVersion: undefined, contractRef: pinned?.contractSignature ?? "" };
  }
  const bound = boundVersion(spec, versions);
  const pinnedVersion = bound ?? (versions ? newestOf(versions)?.version : undefined) ?? 1;
  return { versionBinding: to, pinnedVersion, contractRef: undefined };
}
