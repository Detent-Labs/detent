import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import type { ActionId, ProcessBody } from "workflow-engine/schema";
import type { Draft } from "./types";
import { runValidation, type ValidationResult } from "./validation";
import { collectUsedLocales } from "./localized-text";
import { listProcesses, listVersions, getVersionBody } from "../api/client.js";
import { collectCallSites, boundVersion } from "./callVersions";
import { resolveCalls, snapshotCalls, bodyKey, type CallStore, type CallsState } from "./callFetch";
import { useRegistry } from "../panels/shared/useRegistry.js";
import type { RegistryInfo } from "../api/types.js";
import { collectChainingActionSites, resolveChainingTargets, syncLoadedTargets, type ChainingListing } from "./chainingFetch";

const EMPTY_DRAFT: Draft = {};

export type Mutate = (recipe: (draft: Draft) => void) => void;

export interface DraftContextValue {
  draft: Draft;
  mutate: Mutate;
  replace: (next: Draft) => void;
  validation: ValidationResult;
  loadedChildren: Record<string, ProcessBody>;
  setChildForStep: (stepId: string, childBody: ProcessBody | undefined) => void;
  /** The running server's registered plugin type names, fetched once per
   * mount via `useRegistry`. `undefined` until it resolves, and after a
   * failed fetch — `runValidation` treats that the same as any other
   * caller-supplied-input absence: the registry group's type-resolution half
   * reads not-run rather than a false pass. */
  registry: RegistryInfo | undefined;
  /** Loaded `process.start` chaining target bodies, keyed by the triggering
   * action's own id — never by site `loc`, which an edit ahead of a site in
   * the same action array can shift (design.md's "loadedChainingTargets and
   * chainingSiteStatus key by the action's own id" decision). */
  loadedChainingTargets: Record<ActionId, ProcessBody>;
  /** The version lists and bodies of the processes subprocess steps call,
   * read once per mount. Absent reads as nothing loaded, which keeps every
   * hand-built context literal in the tests valid. */
  calls?: CallsState;
  /** Which of the *authored process content* (label/description
   * text) is currently shown/edited — independent of the app's own
   * fixed-English UI-chrome text. Ephemeral editor
   * state, not persisted with the Draft. */
  contentLocale: string;
  setContentLocale: (locale: string) => void;
  usedLocales: string[];
  /** Increments only on `replace` (Load/Import), never on `mutate` — the
   * signal `GraphView` uses to re-fit after a load, since a reload of an
   * unchanged process doesn't otherwise produce any other observable state
   * change (see editor-graph-edge-routing design.md). */
  loadGeneration: number;
}

// Exported so a test can supply a synthetic DraftContextValue directly
// (<DraftContext.Provider value={...}>), bypassing DraftProvider's own
// registry/chaining-fetch effects entirely — never `mock.module`, whose
// module-registry replacement outlives the test file that registers it for
// the rest of a `bun test` process (confirmed: `mock.restore()` does not
// undo it), corrupting every later file's own `useDraft` calls.
export const DraftContext = createContext<DraftContextValue | null>(null);

type Action = { kind: "mutate"; recipe: (draft: Draft) => void } | { kind: "replace"; next: Draft };

interface ReducerState {
  draft: Draft;
  loadGeneration: number;
}

function reducer(state: ReducerState, action: Action): ReducerState {
  switch (action.kind) {
    case "mutate": {
      // ponytail: structuredClone copies the whole draft on every mutate,
      // where produce() shared every subtree the recipe left alone. A
      // component keyed on an untouched subtree now re-renders on every
      // keystroke. Restore produce()/immer if canvas render cost rises
      // measurably.
      const next = structuredClone(state.draft);
      action.recipe(next);
      return { ...state, draft: next };
    }
    case "replace":
      return { draft: action.next, loadGeneration: state.loadGeneration + 1 };
  }
}

export function DraftProvider({ children, initial, token }: { children: ReactNode; initial?: Draft; token: string }) {
  const [{ draft, loadGeneration }, dispatch] = useReducer(reducer, { draft: initial ?? EMPTY_DRAFT, loadGeneration: 0 });
  const [loadedChildren, setLoadedChildren] = useState<Record<string, ProcessBody>>({});
  // Seeded from the initially-loaded Draft's own baseLocale (falling back to
  // "en" for a brand-new Draft) rather than a hardcoded "en" — opening an
  // already-authored process should default to editing in its own base
  // locale, not one that may not even exist in it yet.
  const [contentLocale, setContentLocale] = useState<string>(() => initial?.baseLocale ?? "en");

  const registry = useRegistry(token);

  // Resolved process.start chaining target bodies, keyed by the triggering
  // action's own id. `chainingFetchState` dedupes the body fetch per target
  // processId (never per site); the process list is read once per mount
  // through the shared `chainingListing` below. It lives outside React state, so updating it
  // triggers no render of its own.
  // `chainingBodyCache` holds each resolved processId's body so a second
  // site targeting an already-"done" processId can read it with no fetch.
  const [loadedChainingTargets, setLoadedChainingTargets] = useState<Record<ActionId, ProcessBody>>({});
  const chainingFetchState = useRef<Map<string, "pending" | "done">>(new Map());
  const chainingBodyCache = useRef<Map<string, ProcessBody>>(new Map());
  // One process list per mount, shared by every target id the effect resolves.
  const chainingListing = useRef<ChainingListing>({});
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    const sites = collectChainingActionSites(draft);
    resolveChainingTargets(
      sites,
      token,
      chainingFetchState.current,
      chainingBodyCache.current,
      chainingListing.current,
      { listProcesses, getVersionBody },
      () => {
        const currentSites = collectChainingActionSites(draftRef.current);
        setLoadedChainingTargets((prev) => syncLoadedTargets(currentSites, chainingBodyCache.current, prev));
      },
    );
    // `prev` back when nothing changed: a fresh `{}` per keystroke would
    // rerun the validation memo below in a second render.
    setLoadedChainingTargets((prev) => syncLoadedTargets(sites, chainingBodyCache.current, prev));
  }, [draft, token]);

  // Version lists and bodies of called processes. The store lives outside
  // React state; `calls` is its snapshot, which keeps its identity while no
  // entry changes.
  const callStore = useRef<CallStore>({ versions: new Map(), bodies: new Map() });
  const [calls, setCalls] = useState<CallsState>({ versions: {}, bodies: {} });
  useEffect(() => {
    const sync = () => setCalls((prev) => snapshotCalls(callStore.current, prev));
    resolveCalls(
      collectCallSites(draft),
      token,
      callStore.current,
      { listVersions, getVersionBody },
      sync,
      () => collectCallSites(draftRef.current),
    );
    sync();
  }, [draft, token]);

  // The body of the version each subprocess step's binding resolves, by step id.
  const boundChildren = useMemo(() => {
    const out: Record<string, ProcessBody> = {};
    for (const site of collectCallSites(draft)) {
      const list = calls.versions[site.processId];
      const version = boundVersion(site.spec, list?.status === "ready" ? list.versions : undefined);
      const body = version === undefined ? undefined : calls.bodies[bodyKey(site.processId, version)];
      if (body?.status === "ready") out[site.stepId] = body.body as ProcessBody;
    }
    return out;
  }, [draft, calls]);

  const usedLocales = useMemo(() => collectUsedLocales(draft), [draft]);

  // A plain, synchronous recompute on every Draft/children/registry/chaining
  // change — no setTimeout debounce. Validating a document this size (dozens
  // of entities, not thousands) runs in low single-digit milliseconds, well
  // under a frame; debouncing would trade correctness (a stale result
  // briefly shown) for a performance problem that doesn't exist yet at this
  // scale. `registry` and `loadedChainingTargets` are both async state that
  // resolves after mount, so the memoized result must recompute once each
  // fetch resolves, not only when `draft`/`loadedChildren` change.
  const validation = useMemo(
    () => runValidation(draft, registry, loadedChildren, loadedChainingTargets, boundChildren),
    [draft, loadedChildren, registry, loadedChainingTargets, boundChildren],
  );

  const setChildForStep = (stepId: string, childBody: ProcessBody | undefined) => {
    setLoadedChildren((prev) => {
      if (childBody === undefined) {
        const { [stepId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [stepId]: childBody };
    });
  };

  const value = useMemo<DraftContextValue>(
    () => ({
      draft,
      mutate: (recipe) => dispatch({ kind: "mutate", recipe }),
      replace: (next) => dispatch({ kind: "replace", next }),
      validation,
      loadedChildren,
      setChildForStep,
      registry,
      loadedChainingTargets,
      calls,
      contentLocale,
      setContentLocale,
      usedLocales,
      loadGeneration,
    }),
    [draft, validation, loadedChildren, registry, loadedChainingTargets, calls, contentLocale, usedLocales, loadGeneration],
  );

  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

/**
 * The one way any panel is allowed to change the Draft (task 3.8): every
 * mutation goes through this hook's `mutate`, never through independent
 * component state that happens to shadow part of the Draft. Also the one
 * place `validation` is read from, so every panel sees the same issue list:
 * panels and the canvas read off one validation pass, not independently
 * derived ones.
 */
export function useDraft(): DraftContextValue {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error("useDraft must be used within a DraftProvider");
  return ctx;
}
