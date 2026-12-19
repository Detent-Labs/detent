import type { VersionSummary } from "../../../api/types.js";
import type { ProcessBody } from "workflow-engine/schema";
import { bindingStatus, boundVersion, collectCallSites, type CallSite } from "./callVersions";
import type { Draft } from "./types";

export type VersionsState = { status: "loading" } | { status: "failed" } | { status: "ready"; versions: VersionSummary[] };
export type BodyState = { status: "loading" } | { status: "failed" } | { status: "ready"; body: unknown };

/** What the studio knows of the called processes: lists by process id, bodies by `processId@version`. */
export interface CallsState {
  versions: Record<string, VersionsState>;
  bodies: Record<string, BodyState>;
}

export interface CallFetchIO {
  listVersions: (processId: string, token: string) => Promise<VersionSummary[]>;
  getVersionBody: (processId: string, version: number, token: string) => Promise<unknown>;
}

/** One mount's reads. An absent entry has not been requested. */
export interface CallStore {
  versions: Map<string, VersionsState>;
  bodies: Map<string, BodyState>;
}

export const bodyKey = (processId: string, version: number) => `${processId}@${version}`;

/**
 * The loaded body of the version each subprocess step's binding resolves, by
 * step id. A step whose list or bound body is not ready has no entry.
 */
export function boundChildrenOf(draft: Draft, calls: CallsState): Record<string, ProcessBody> {
  const out: Record<string, ProcessBody> = {};
  for (const site of collectCallSites(draft)) {
    const list = calls.versions[site.processId];
    const version = boundVersion(site.spec, list?.status === "ready" ? list.versions : undefined);
    const body = version === undefined ? undefined : calls.bodies[bodyKey(site.processId, version)];
    if (body?.status === "ready") out[site.stepId] = body.body as ProcessBody;
  }
  return out;
}

/**
 * The body keys one site needs now. A pinned site needs its `pinnedVersion`,
 * with no list. A `latest-at-spawn` site needs, once its list is ready, the
 * bound version and, while the status reads older or none, the newest.
 */
function neededBodies(site: CallSite, store: CallStore): [string, number][] {
  const { spec, processId } = site;
  if (spec.versionBinding === "pinned") return spec.pinnedVersion === undefined ? [] : [[processId, spec.pinnedVersion]];
  const list = store.versions.get(processId);
  if (spec.versionBinding !== "latest-at-spawn" || list?.status !== "ready") return [];
  const out: [string, number][] = [];
  const bound = boundVersion(spec, list.versions);
  if (bound !== undefined) out.push([processId, bound]);
  const status = bindingStatus(spec, list.versions);
  if (status && (status.kind === "older" || status.kind === "none") && status.newest !== undefined) out.push([processId, status.newest]);
  return out;
}

function startBodies(sites: readonly CallSite[], token: string, store: CallStore, io: CallFetchIO, onSettled: () => void): void {
  for (const site of sites) {
    for (const [processId, version] of neededBodies(site, store)) {
      const key = bodyKey(processId, version);
      if (store.bodies.has(key)) continue;
      store.bodies.set(key, { status: "loading" });
      io.getVersionBody(processId, version, token).then(
        (body) => {
          store.bodies.set(key, { status: "ready", body });
          onSettled();
        },
        () => {
          store.bodies.set(key, { status: "failed" });
          onSettled();
        },
      );
    }
  }
}

/**
 * Starts the reads `sites` need and none already seen. Each distinct process
 * has one version list read, pinned sites included. Each `processId@version`
 * has one body read, however many sites share it. A pinned site's body read
 * starts at once. A `latest-at-spawn` site's waits for its list, then
 * `latest()` supplies the sites of the draft as it stands.
 *
 * A failed read keeps a `failed` entry for display. The next call clears the
 * failed entries first, so each draft change retries them once.
 *
 * `onSettled()` fires after every read this call started, success or failure.
 *
 * ponytail: a failed read has no backoff. The ceiling is one retry per draft
 * change while the server is down. Upgrade: a retry timer, or a failure
 * counter in `store`.
 */
export function resolveCalls(
  sites: readonly CallSite[],
  token: string,
  store: CallStore,
  io: CallFetchIO,
  onSettled: () => void,
  latest: () => readonly CallSite[] = () => sites,
): void {
  for (const map of [store.versions, store.bodies] as Map<string, { status: string }>[]) {
    for (const [key, state] of map) if (state.status === "failed") map.delete(key);
  }
  for (const processId of new Set(sites.map((s) => s.processId))) {
    if (store.versions.has(processId)) continue;
    store.versions.set(processId, { status: "loading" });
    io.listVersions(processId, token).then(
      (versions) => {
        store.versions.set(processId, { status: "ready", versions });
        startBodies(latest(), token, store, io, onSettled);
        onSettled();
      },
      () => {
        store.versions.set(processId, { status: "failed" });
        onSettled();
      },
    );
  }
  startBodies(sites, token, store, io, onSettled);
}

/** The store as plain records. Returns `prev` when no entry changed. */
export function snapshotCalls(store: CallStore, prev?: CallsState): CallsState {
  const next: CallsState = { versions: Object.fromEntries(store.versions), bodies: Object.fromEntries(store.bodies) };
  if (prev === undefined) return next;
  const same = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
  return same(prev.versions, next.versions) && same(prev.bodies, next.bodies) ? prev : next;
}
