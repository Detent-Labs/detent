import * as stylex from "@stylexjs/stylex";
import { Users2 } from "lucide-react";
import { focus, space } from "form-ui/tokens.stylex";
import { t } from "../catalog.js";
import type { SettingsView, TabView } from "../routing.js";
import { areaHref, type NavigateOptions } from "../../../shell/routing.js";
import { AccessPanel } from "./AccessPanel.js";
import { ContractPanel } from "./ContractPanel.js";
import type { DraftToolbarActions } from "./DraftToolbar.js";
import { ProcessSettingsPanel } from "./ProcessSettingsPanel.js";
import { SavePointsPanel } from "./SavePointsPanel.js";
import { SubRow } from "../../../shell/SubRow.js";
import { subTabDomId, subTabPanelDomId } from "./subTabIds.js";

const styles = stylex.create({
  // The sub-row, then one view body growing into the height the tab body
  // leaves.
  column: {
    display: "flex",
    flexDirection: "column",
    flex: "1 1 auto",
    minHeight: 0,
  },
  // A view body: a column flex that scrolls on its own. A scroll box clips at
  // its padding edge, so it pads the focus ring's reach and keeps that room
  // when a focus scroll stops short of either end
  // (`studio-focus-ring-clipping`).
  view: {
    display: "flex",
    flexDirection: "column",
    flex: "1 1 auto",
    minHeight: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    padding: focus.reach,
    scrollPadding: focus.reach,
  },
  // `hidden` alone loses against the compiled `display` above, since an
  // author sheet beats the UA one, so the hidden state picks its own style.
  viewHidden: {
    display: "none",
  },
  // The assignment-groups link under the access lists: icon and label flush
  // left, at the width of its own text.
  groupsLink: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-start",
    alignSelf: "flex-start",
    gap: space.s2,
    textAlign: "left",
  },
});

interface Props {
  view: SettingsView;
  onOpenView: (view: TabView) => void;
  token: string;
  /** The calling actor's own roles, for the access lists' add and delete
   * gating. */
  roles: readonly string[];
  processId: string;
  /** The draft's current revision, for the Process view's Developer view. */
  revision: number;
  /** The last publish of this session, or absent before one. */
  lastPublish?: { version: number; definitionHash: string };
  /** Cross-area navigation, for the assignment-groups link. */
  go: (href: string, opts?: NavigateOptions) => void;
  onUnauthorized: () => void;
  /** True while the tab stands open and the JSON surface does not. The Save points
   * view fetches on its first visible commit. */
  visible: boolean;
  /** The hook's save point acts, for the Save points view. */
  savePointActions: Pick<DraftToolbarActions, "createSavePoint" | "restoreSavePoint" | "removeSavePoint" | "saveFailed">;
  /** Counts the `⋮` menu's Save points presses. Each moves the focus into the view. */
  savePointsFocus: number;
}

/**
 * The Settings tab: a sub-row over the process's own settings, its
 * contract, its access lists and its save points (`studio-process-tabs`: "The
 * Settings tab gathers the process-wide settings"). Every view body stays mounted, and
 * `hidden` reveals one, so the contract editor keeps a half-typed outcome
 * name across a switch.
 */
export function SettingsTab({
  view,
  onOpenView,
  token,
  roles,
  processId,
  revision,
  lastPublish,
  go,
  onUnauthorized,
  visible,
  savePointActions,
  savePointsFocus,
}: Props) {
  const groupsLinkProps = stylex.props(styles.groupsLink);
  const body = (id: SettingsView) => {
    const hide = view !== id;
    return {
      id: subTabPanelDomId("settings", id),
      role: "tabpanel",
      "aria-labelledby": subTabDomId("settings", id),
      hidden: hide,
      ...stylex.props(styles.view, hide && styles.viewHidden),
    };
  };
  return (
    <div {...stylex.props(styles.column)}>
      <SubRow
        tabDomId={(v) => subTabDomId("settings", v)}
        panelDomId={(v) => subTabPanelDomId("settings", v)}
        views={[
          { id: "process", label: t("settings.process") },
          { id: "contract", label: t("settings.contract") },
          { id: "access", label: t("settings.access") },
          { id: "points", label: t("settings.points") },
        ]}
        open={view}
        onOpen={onOpenView}
        label={t("settings.rowLabel")}
      />
      <div {...body("process")}>
        <ProcessSettingsPanel processId={processId} revision={revision} lastPublish={lastPublish} />
      </div>
      <div {...body("contract")}>
        <ContractPanel />
      </div>
      <div {...body("access")}>
        <AccessPanel processId={processId} token={token} roles={roles} onUnauthorized={onUnauthorized} />
        {/* Pure navigation: it writes nothing to the draft. Following it
            without `system:admin` is the admin area's own gate to decide. */}
        <button
          type="button"
          className={`btn btn-secondary ${groupsLinkProps.className ?? ""}`}
          style={groupsLinkProps.style}
          onClick={() => go(`${areaHref("admin", "/groups")}?processId=${encodeURIComponent(processId)}`)}
        >
          <Users2 size={18} strokeWidth={1.75} aria-hidden="true" />
          {t("settings.manageGroups")}
        </button>
      </div>
      <div {...body("points")}>
        <SavePointsPanel
          processId={processId}
          token={token}
          visible={visible && view === "points"}
          focusRequest={savePointsFocus}
          actions={savePointActions}
          onUnauthorized={onUnauthorized}
        />
      </div>
    </div>
  );
}
