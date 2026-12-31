import { useCallback, useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { layout, colors, fonts, space } from "form-ui/tokens.stylex";
import { listVersions, getVersionBody, getDraft, listProcesses } from "../api/client.js";
import type { DraftRecord, VersionSummary } from "../api/types.js";
import type { ProcessBody } from "workflow-engine/schema";
import { stripCompiledContent } from "workflow-engine/schema/strip-compiled";
import { canDiff, describeVersionsHeader, resolveVersionsProcessName, type VersionSelection } from "./versionDiffLogic.js";
import { buildPromotionFile, promotionFilename } from "./promotionExportLogic.js";
import type { Route } from "../routing.js";
import { describeCaughtError } from "../errors.js";
import { useFail } from "../../../shell/useFail.js";
import { t } from "../catalog.js";
import { describeChanges, type ChangeRow } from "../draft/changeSet.js";
import { ChangeList } from "../panels/ChangeList.js";
import { ghost } from "../panels/shared/btn.js";

const styles = stylex.create({
  studioScreen: {
    maxWidth: layout.capWide,
    marginInline: "auto",
    marginBlock: 0,
    paddingTop: space.s4,
    paddingInline: space.s3,
    paddingBottom: space.s6,
  },
  studioBack: {
    display: "block",
    paddingLeft: 0,
    marginBottom: space.s3,
  },
  errorBanner: {
    display: "flex",
    alignItems: "baseline",
    gap: space.s3,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: colors.refusal,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    marginBlock: space.s3,
    marginInline: 0,
  },
  errorBannerStamp: {
    flex: "none",
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: colors.refusal,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: "currentcolor",
    paddingBlock: 2,
    paddingInline: 7,
    transform: "rotate(-2deg)",
  },
  errorBannerMessage: {
    flex: 1,
    color: colors.text,
  },
  studioEmpty: {
    color: colors.textMuted,
    paddingBlock: space.s4,
    paddingInline: 0,
  },
  studioTable: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "0.9rem",
  },
  studioTableHeadCell: {
    textAlign: "left",
    fontFamily: fonts.body,
    fontSize: "11px",
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: colors.textMuted,
    padding: space.s2,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: colors.divider,
  },
  studioTableCell: {
    padding: space.s2,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
    verticalAlign: "top",
  },
  studioControls: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.s2,
    marginBottom: space.s3,
    alignItems: "center",
  },
});

interface VersionsScreenProps {
  processId: string;
  token: string;
  navigate: (route: Route) => void;
  onUnauthorized: () => void;
}

/**
 * Hands a JSON file to the browser with no dependency: `Blob` plus
 * `URL.createObjectURL` are native. The revoke waits one macrotask — revoking
 * in the same tick as the click has historically cancelled the download before
 * it starts, and an object URL held for one tick costs nothing.
 */
function downloadJson(filename: string, payload: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** process-version-inspection spec: list published versions, diff any two (or a draft against its base_version). */
export function VersionsScreen({ processId, token, navigate, onUnauthorized }: VersionsScreenProps) {
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [hasDraft, setHasDraft] = useState(false);
  const [processName, setProcessName] = useState<string | undefined>(undefined);
  const [baseVersion, setBaseVersion] = useState<number | null>(null);
  /**
   * Whether to offer the control leading to the migration screen, from the
   * loaded draft's own `canPlanMigration` (process-drafts spec) — the
   * server's `can(actor, "migrate", processId, db)`, not a role read
   * client-side. The migration screen itself now admits any author; this
   * is what decides whether the actor can use it for this process.
   */
  const [canPlanMigration, setCanPlanMigration] = useState(false);
  const [selection, setSelection] = useState<VersionSelection>({});
  const [comparison, setComparison] = useState<{ key: string; heading: string; rows: ChangeRow[] } | undefined>(undefined);
  // Drives the waiting line while both compared bodies are in flight. Cleared
  // in the same branch that either sets the comparison or calls `fail`, so it
  // never stands beside the result it precedes.
  const [waiting, setWaiting] = useState(false);
  // Each compare press takes the next number. Only the response carrying the
  // latest number writes the comparison, the waiting line or the failure, so
  // an earlier press answering late neither replaces a newer result nor
  // clears the waiting line under a compare still in flight.
  const latestCompare = useRef(0);
  const [loading, setLoading] = useState(true);
  // Diff-action failures (shown next to the diff controls) — distinct from
  // loadError below (the versions list itself failed to load), since
  // conflating the two would gate the list's empty state on an unrelated
  // diff failure and vice versa.
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);
  // The version currently being fetched for export, so only its own row's
  // button reports the wait instead of every row going busy at once.
  const [exporting, setExporting] = useState<number | null>(null);
  const failLoad = useFail(onUnauthorized, (e) => setLoadError(describeCaughtError(e)));
  const fail = useFail(onUnauthorized, (e) => setError(describeCaughtError(e)));

  /**
   * Compares the saved draft with the published version it sits on. The load
   * passes the draft record it already read; the control's press reads it
   * afresh. `fail` keeps one identity, so this callback changes only with the
   * process or the token.
   */
  const compareWithBase = useCallback(
    async (version: number, loadedDraft?: DraftRecord) => {
      const compare = ++latestCompare.current;
      setError(null);
      setComparison(undefined);
      setWaiting(true);
      try {
        const [draft, baseBody] = await Promise.all([
          loadedDraft ?? getDraft(processId, token),
          getVersionBody(processId, version, token),
        ]);
        if (compare !== latestCompare.current) return;
        // A draft is authored-shape, a published body compiled. Comparing them
        // raw reports the compile pass's cancel-sink injection as a change the
        // author neither made nor can act on — it is re-injected at the next
        // publish. Strip the base so both sides are the same kind of artifact.
        // The base reads as before, the draft as after (D7).
        const rows = describeChanges(stripCompiledContent(baseBody as ProcessBody), draft?.body);
        setWaiting(false);
        setComparison({
          key: `base-${version}`,
          heading: t("changeList.heading.draft").replace("{version}", () => String(version)),
          rows,
        });
      } catch (e) {
        if (compare !== latestCompare.current) return;
        setWaiting(false);
        fail(e);
      }
    },
    [processId, token, fail],
  );

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(undefined);
    setHasDraft(false);
    setProcessName(undefined);
    Promise.all([listVersions(processId, token), getDraft(processId, token), listProcesses(token)])
      .then(([vs, draft, processes]) => {
        if (cancelled) return;
        setVersions(vs);
        setHasDraft(draft !== undefined);
        setProcessName(resolveVersionsProcessName(processId, draft, processes));
        setBaseVersion(draft?.baseVersion ?? null);
        setCanPlanMigration(draft?.canPlanMigration ?? false);
        // The draft's changes stand under the table as soon as the screen
        // opens (process-version-inspection, D11).
        if (draft && draft.baseVersion !== null) void compareWithBase(draft.baseVersion, draft);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        failLoad(e);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      // The compare this load started belongs to the same process and token:
      // taking the next number drops its late answer, and the waiting line
      // it raised goes with it.
      latestCompare.current++;
      setWaiting(false);
    };
  }, [processId, token, failLoad, compareWithBase]);

  useEffect(() => load(), [load]);

  /**
   * Both published bodies are compiled, so each loses the compile pass's
   * injected content before they compare (D7) — otherwise the cancel sink
   * would read as a change neither developer made.
   */
  const diffSelected = async () => {
    if (!canDiff(selection)) return;
    const compare = ++latestCompare.current;
    setError(null);
    setComparison(undefined);
    setWaiting(true);
    try {
      const [bodyA, bodyB] = await Promise.all([getVersionBody(processId, selection.a, token), getVersionBody(processId, selection.b, token)]);
      if (compare !== latestCompare.current) return;
      const rows = describeChanges(stripCompiledContent(bodyA as ProcessBody), stripCompiledContent(bodyB as ProcessBody));
      setWaiting(false);
      setComparison({
        key: `${selection.a}-${selection.b}`,
        // Side A reads as before and side B as after (D7).
        heading: t("changeList.heading.versions")
          .replace("{after}", () => String(selection.b))
          .replace("{before}", () => String(selection.a)),
        rows,
      });
    } catch (e) {
      if (compare !== latestCompare.current) return;
      setWaiting(false);
      fail(e);
    }
  };

  const diffAgainstBase = () => {
    if (baseVersion !== null) void compareWithBase(baseVersion);
  };

  /**
   * environment-promotion spec: writes the version out as a file another
   * environment's Studio can import. The body goes into the file exactly as
   * `getVersionBody` returned it — compiled, cancel sink included. See
   * `promotionExportLogic` for why it must not be stripped first.
   */
  const exportVersion = async (v: VersionSummary) => {
    setError(null);
    setExporting(v.version);
    try {
      const body = await getVersionBody(processId, v.version, token);
      downloadJson(promotionFilename(body, v.version, processId), buildPromotionFile(processId, v, body));
    } catch (e) {
      fail(e);
    } finally {
      setExporting(null);
    }
  };

  const header = describeVersionsHeader({ processId, loading, loadError, hasDraft, processName });

  return (
    <main {...stylex.props(styles.studioScreen)}>
      <button type="button" {...ghost(styles.studioBack)} onClick={() => navigate(header.backRoute)}>
        {header.backLabel}
      </button>
      <h1>{header.heading}</h1>
      {loadError && (
        <div {...stylex.props(styles.errorBanner)} role="alert">
          <span {...stylex.props(styles.errorBannerStamp)}>{t("error.failed")}</span>
          <span {...stylex.props(styles.errorBannerMessage)}>{loadError}</span>
          <button type="button" className="btn btn-secondary" onClick={() => load()} disabled={loading}>
            {t("error.retry")}
          </button>
        </div>
      )}
      {loading ? (
        <p {...stylex.props(styles.studioEmpty)}>{t("versionsScreen.loading")}</p>
      ) : versions.length === 0 ? (
        !loadError && <p {...stylex.props(styles.studioEmpty)}>{t("versionsScreen.empty")}</p>
      ) : (
        <>
          <table {...stylex.props(styles.studioTable)}>
            <thead>
              <tr>
                <th {...stylex.props(styles.studioTableHeadCell)}>{t("versionsScreen.colVersion")}</th>
                <th {...stylex.props(styles.studioTableHeadCell)}>{t("versionsScreen.colHash")}</th>
                <th {...stylex.props(styles.studioTableHeadCell)}>{t("versionsScreen.colPublished")}</th>
                <th {...stylex.props(styles.studioTableHeadCell)}>{t("versionsScreen.colSideA")}</th>
                <th {...stylex.props(styles.studioTableHeadCell)}>{t("versionsScreen.colSideB")}</th>
                <th {...stylex.props(styles.studioTableHeadCell)}>{t("versionsScreen.colPromote")}</th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.version}>
                  <td {...stylex.props(styles.studioTableCell)}>v{v.version}</td>
                  <td {...stylex.props(styles.studioTableCell)}>{v.definitionHash.slice(0, 12)}</td>
                  <td {...stylex.props(styles.studioTableCell)}>{new Date(v.publishedAt).toLocaleString()}</td>
                  <td {...stylex.props(styles.studioTableCell)}>
                    <input
                      type="radio"
                      name="diff-a"
                      aria-label={t("versionsScreen.diffSideA").replace("{version}", () => String(v.version))}
                      checked={selection.a === v.version}
                      onChange={() => setSelection((s) => ({ ...s, a: v.version }))}
                    />
                  </td>
                  <td {...stylex.props(styles.studioTableCell)}>
                    <input
                      type="radio"
                      name="diff-b"
                      aria-label={t("versionsScreen.diffSideB").replace("{version}", () => String(v.version))}
                      checked={selection.b === v.version}
                      onChange={() => setSelection((s) => ({ ...s, b: v.version }))}
                    />
                  </td>
                  <td {...stylex.props(styles.studioTableCell)}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      aria-label={t("versionsScreen.exportAria").replace("{version}", () => String(v.version))}
                      disabled={exporting !== null}
                      onClick={() => void exportVersion(v)}
                    >
                      {exporting === v.version ? t("versionsScreen.exporting") : t("versionsScreen.export")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div {...stylex.props(styles.studioControls)}>
            <button type="button" className="btn btn-secondary" disabled={!canDiff(selection)} onClick={() => void diffSelected()}>
              {t("versionsScreen.diffSelected")}
            </button>
            {canPlanMigration && canDiff(selection) && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate({ name: "migrate", processId, from: String(selection.a), to: String(selection.b) })}
              >
                {t("versionsScreen.planMigration")
                  .replace("{from}", () => String(selection.a))
                  .replace("{to}", () => String(selection.b))}
              </button>
            )}
            <button type="button" className="btn btn-secondary" disabled={baseVersion === null} onClick={() => void diffAgainstBase()}>
              {baseVersion !== null
                ? t("versionsScreen.diffAgainstBaseVersion").replace("{version}", () => String(baseVersion))
                : t("versionsScreen.diffAgainstBase")}
            </button>
          </div>
        </>
      )}
      {/* A diff or export failure reports where the change list would appear. */}
      {error && (
        <div {...stylex.props(styles.errorBanner)} role="alert">
          <span {...stylex.props(styles.errorBannerStamp)}>{t("error.failed")}</span>
          <span {...stylex.props(styles.errorBannerMessage)}>{error}</span>
        </div>
      )}
      {waiting && <p {...stylex.props(styles.studioEmpty)}>{t("versionsScreen.waiting")}</p>}
      {comparison &&
        (comparison.rows.length === 0 ? (
          <p {...stylex.props(styles.studioEmpty)}>{t("versionsScreen.noDifferences")}</p>
        ) : (
          <ChangeList key={comparison.key} rows={comparison.rows} heading={comparison.heading} />
        ))}
    </main>
  );
}
