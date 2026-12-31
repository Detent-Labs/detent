import { Fragment, useCallback, useEffect, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { layout, colors, fonts, space } from "form-ui/tokens.stylex";
import { listUsers, createUser, disableUser, enableUser, setUserRoles, setUserManager, setUserPassword, setPasswordState } from "../api/client.js";
import type { UserSummary } from "../api/types.js";
import type { PasswordIssue } from "../../../api/types.js";
import type { Route } from "../routing.js";
import { SubRow } from "../../../shell/SubRow.js";
import { PasswordPolicyView } from "./PasswordPolicyView.js";
import { PasswordRules, passwordDescribedBy, passwordInvalid } from "../../../shell/PasswordRules.js";
import { hintSentences, issueSentence } from "../../../shell/passwordSentences.js";
import { usePasswordPolicy } from "./usePasswordPolicy.js";
import { adminTranslate, passwordIssuesOf } from "./passwordPolicyLogic.js";
import { usersViewDomId, usersViewPanelDomId, type UsersView } from "./usersViews.js";
import { useRefresh } from "../useRefresh.js";
import { DIRECTORY_FOCUS_INTERVAL_MS } from "../refreshLogic.js";
import { describeCaughtError } from "../errors.js";
import { useFail } from "../../../shell/useFail.js";
import { ErrorBanner } from "../../../shell/ErrorBanner.js";
import {
  seedPasswordEditor,
  draftAfterPasswordSet,
  editorLocks,
  mustChangeToSend,
  stateChanges,
  isOwnRow,
  passwordStateLine,
  applyRowAnswer,
  NEW_ACCOUNT_MUST_CHANGE,
  type PasswordEditorDraft,
} from "./passwordEditorLogic.js";
import { parseRoles, appendRole, managerChoices, managerLabel, managerValueOf } from "./usersLogic.js";
import { t, tFill } from "../catalog.js";
import type { UiLocale } from "../../../i18n/locale.js";

interface UsersScreenProps {
  token: string;
  locale: UiLocale;
  /** The signed-in operator, for the own-row line. */
  actorId?: string;
  view: UsersView;
  navigate: (route: Route) => void;
  onUnauthorized: () => void;
}

/**
 * `MAX_LIST_LIMIT` from `src/engine/admin-queries.ts`. The screen asks for the
 * route's ceiling and walks the cursor from there, so an operator-scale
 * directory arrives in one request.
 */
const PAGE_LIMIT = 200;

/** The `busyId` a pending create holds. No account id collides with it: every `user_id` carries the `user_` prefix. */
const NEW_USER_ROW = "new-user";

/**
 * What the roles input shows when empty. Role names are values the engine
 * matches exactly, so this example stays as the engine spells it.
 *
 * The email input's `jane@example.com` stays a literal for the same kind of
 * reason: an address is a shape, not a word, and it reads alike in either
 * locale.
 */
const ROLES_PLACEHOLDER = "finance:approver, system:admin";

/**
 * The ten reserved roles, spelled the way `src/auth/authorize.ts` exports
 * them. Hardcoded here as the area's other screens hardcode theirs
 * (`root.tsx`, `routing.ts`): no route serves the list, and a role string is
 * otherwise free.
 */
const RESERVED_ROLES = [
  "system:admin",
  "system:publish",
  "system:cancel-any",
  "system:developer",
  "system:author",
  "system:reports",
  "system:datalists",
  "system:templates",
  "system:create",
  "system:owner",
];

const DISABLE_CONFIRM_KEYS = ["users.disableConfirm", "users.disableConfirmSessions", "users.disableConfirmAsk"] as const;
const LINE_KEYS = { marked: "users.lineMarked", exempt: "users.lineExempt", expired: "users.lineExpired" } as const;

/** `app.css`'s screen/controls/table/editor/role rules, as StyleX.
 * `roleInput` and `field` merge their two source declarations each
 * (design.md D12): `roleInput` shares its font-mono/0.8rem half with
 * `.admin-role-list`, kept here as its own unmerged `roleList` style. */
const styles = stylex.create({
  screen: {
    maxWidth: layout.capWide,
    marginInline: "auto",
    paddingTop: space.s4,
    paddingInline: space.s3,
    paddingBottom: space.s6,
  },
  controls: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.s2,
    marginBottom: space.s3,
    alignItems: "center",
  },
  empty: {
    color: colors.textMuted,
    paddingBlock: space.s4,
    paddingInline: 0,
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "0.9rem",
  },
  th: {
    textAlign: "left",
    fontFamily: fonts.body,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: colors.textMuted,
    padding: space.s2,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: colors.divider,
  },
  td: {
    padding: space.s2,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
    verticalAlign: "top",
  },
  tr: {
    backgroundColor: { default: "transparent", ":hover": colors.surfaceMuted },
  },
  roleEditor: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
    minWidth: "18rem",
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
  },
  fieldLabel: {
    fontSize: "0.7rem",
    color: colors.textMuted,
  },
  roleInput: {
    fontFamily: fonts.mono,
    fontSize: "0.8rem",
    width: "100%",
    paddingBlock: 4,
    paddingInline: 6,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  roleList: {
    fontFamily: fonts.mono,
    fontSize: "0.8rem",
  },
  roleCaveat: {
    margin: 0,
    fontSize: "0.7rem",
    color: colors.textMuted,
    maxWidth: "34rem",
  },
  roleHint: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.s1,
    margin: 0,
    fontSize: "0.7rem",
    color: colors.textMuted,
  },
  roleChip: {
    fontFamily: fonts.body,
    fontSize: "0.8rem",
    borderWidth: 1.5,
    borderStyle: { default: "dashed", ":hover": "solid" },
    borderColor: { default: colors.border, ":hover": colors.accent },
    paddingBlock: 2,
    paddingInline: 7,
    backgroundColor: "transparent",
    color: { default: colors.textMuted, ":hover": colors.accent },
    cursor: "pointer",
  },
  managerSelect: {
    width: "100%",
    paddingBlock: 4,
    paddingInline: 6,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: "0.85rem",
  },
  managerName: {
    fontSize: "0.85rem",
  },
  badge: {
    display: "inline-block",
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: "currentcolor",
    paddingBlock: 2,
    paddingInline: 7,
  },
  badgeSettled: {
    color: colors.text,
  },
  badgeRefusal: {
    color: colors.surface,
    backgroundColor: colors.refusal,
    borderColor: colors.refusal,
  },
  editorRowTd: {
    paddingBlock: space.s3,
  },
  // The cell spans the whole table, which can be wider than the viewport. The
  // sticky column keeps the editor's text inside the visible scroll area.
  editorColumn: {
    position: "sticky",
    left: space.s3,
    width: "min(34rem, calc(100vw - 3rem))",
    minWidth: 0,
    boxSizing: "border-box",
  },
  passwordInput: {
    maxWidth: "22rem",
  },
  editorActions: {
    display: "flex",
    gap: space.s2,
  },
  group: {
    display: "flex",
    flexDirection: "column",
    gap: space.s2,
    margin: 0,
    paddingBlock: space.s2,
    paddingInline: 0,
    borderWidth: 0,
    minWidth: 0,
  },
  legend: {
    padding: 0,
    fontWeight: 800,
    fontSize: "0.85rem",
  },
  checkRow: {
    display: "flex",
    alignItems: "center",
    gap: space.s2,
    fontSize: "0.85rem",
  },
  stateLine: {
    margin: 0,
    marginTop: space.s1,
    fontSize: 12,
    color: colors.textMuted,
  },
});

/** Column count of the Accounts table: Name, Email, Roles, Manager, Status and actions. */
export const USERS_COLUMN_COUNT = 6;

/** The Accounts table header: Name before Email, six columns in total. */
export function UsersTableHead({ locale }: { locale: UiLocale }) {
  return (
    <thead>
      <tr>
        <th {...stylex.props(styles.th)}>{t(locale, "users.colName")}</th>
        <th {...stylex.props(styles.th)}>{t(locale, "users.colEmail")}</th>
        <th {...stylex.props(styles.th)}>{t(locale, "users.colRoles")}</th>
        <th {...stylex.props(styles.th)}>{t(locale, "users.colManager")}</th>
        <th {...stylex.props(styles.th)}>{t(locale, "users.colStatus")}</th>
        <th {...stylex.props(styles.th)} />
      </tr>
    </thead>
  );
}

/** The session-end caveat of the password editor. It renders on the signed-in operator's own row only. */
export function OwnRowNote({ user, actorId, locale }: { user: Pick<UserSummary, "userId">; actorId: string | undefined; locale: UiLocale }) {
  if (!isOwnRow(user, actorId)) return null;
  return <p {...stylex.props(styles.roleCaveat)}>{t(locale, "users.ownRowCaveat")} {t(locale, "users.ownRowCaveatProfile")}</p>;
}

export function UsersScreen({ token, locale, actorId, view, navigate, onUnauthorized }: UsersScreenProps) {
  const [items, setItems] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [busyId, setBusyId] = useState<string | undefined>(undefined);
  // The open editor and its pending value are local state a reload must not
  // reset: `useRefresh` refetches on window focus, unasked. `field` keeps one
  // editor open per screen, so a row never shows two pending changes at once.
  const [editing, setEditing] = useState<{ userId: string; field: "roles" | "manager" | "password" } | undefined>(undefined);
  const [draftRoles, setDraftRoles] = useState("");
  const [draftManager, setDraftManager] = useState("");
  const [draftPassword, setDraftPassword] = useState("");
  const [pwDraft, setPwDraft] = useState<PasswordEditorDraft>({ setMustChange: true, stateMustChange: false, stateExempt: false });
  // The creation form is its own row rather than a per-row editor, so it keeps
  // its own drafts. A reload must not reset a half-typed account either.
  const [creating, setCreating] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRoles, setNewRoles] = useState("");
  const [newMustChange, setNewMustChange] = useState(NEW_ACCOUNT_MUST_CHANGE);
  const { reloadToken, refresh } = useRefresh({ minFocusIntervalMs: DIRECTORY_FOCUS_INTERVAL_MS });
  const fail = useFail(onUnauthorized, (err) => setError(describeCaughtError(err, locale)));
  const policy = usePasswordPolicy(token, locale, reloadToken, onUnauthorized);
  // The rules a refused password write broke, and the input they belong to:
  // `NEW_USER_ROW` or an account's `userId`. The input keeps what was typed.
  const [refusal, setRefusal] = useState<{ target: string; issues: PasswordIssue[] } | undefined>(undefined);
  const issuesFor = (target: string): PasswordIssue[] => (refusal?.target === target ? refusal.issues : []);

  const editingUser = editing?.field === "password" ? items.find((u) => u.userId === editing.userId) : undefined;
  const locks = editorLocks(editingUser ?? { passwordExempt: false }, pwDraft);

  const editingRoles = (userId: string) => editing?.userId === userId && editing.field === "roles";
  const editingManager = (userId: string) => editing?.userId === userId && editing.field === "manager";
  const editingPassword = (userId: string) => editing?.userId === userId && editing.field === "password";

  /**
   * The set-busy/await/clear-busy sequence every action on this screen runs.
   * `fail` is generic here, with no per-caller context — the three callers
   * whose failure means something specific (self-strip, a manager refusal,
   * a taken email) keep their explanatory comment at the call site instead.
   */
  const busy = useCallback(
    async (id: string, fn: () => Promise<void>) => {
      setBusyId(id);
      try {
        await fn();
      } catch (err) {
        fail(err);
      } finally {
        setBusyId(undefined);
      }
    },
    [fail],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      // Follows the cursor to the end rather than showing one page.
      // `managerChoices` and `managerLabel` below read this array as the whole
      // account directory: on a partial set an account past the first page
      // leaves the manager dropdown, and a row pointing at one renders its raw
      // `user_id` through `managerLabel`'s fallback.
      const all: UserSummary[] = [];
      let cursor: string | undefined = undefined;
      do {
        const page = await listUsers(token, { limit: PAGE_LIMIT, cursor });
        all.push(...page.items);
        cursor = page.cursor;
      } while (cursor);
      setItems(all);
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  }, [token, locale, fail]);

  useEffect(() => {
    void load();
  }, [load, reloadToken]);

  const toggle = async (user: UserSummary) => {
    if (!user.disabled && !window.confirm(DISABLE_CONFIRM_KEYS.map((key) => t(locale, key)).join(" "))) return;
    await busy(user.userId, async () => {
      if (user.disabled) await enableUser(user.userId, token);
      else await disableUser(user.userId, token);
      refresh();
    });
  };

  const startEditing = (user: UserSummary) => {
    setError(undefined);
    setEditing({ userId: user.userId, field: "roles" });
    setDraftRoles(user.roles.join(", "));
  };

  const startEditingManager = (user: UserSummary) => {
    setError(undefined);
    setEditing({ userId: user.userId, field: "manager" });
    setDraftManager(user.managerUserId ?? "");
  };

  const startEditingPassword = (user: UserSummary) => {
    setError(undefined);
    setRefusal(undefined);
    setEditing({ userId: user.userId, field: "password" });
    setDraftPassword("");
    setPwDraft(seedPasswordEditor(user, isOwnRow(user, actorId)));
  };

  const cancelEditing = () => {
    setRefusal(undefined);
    setEditing(undefined);
    setDraftRoles("");
    setDraftManager("");
    setDraftPassword("");
  };

  const startCreating = () => {
    setError(undefined);
    cancelEditing();
    setCreating(true);
    setNewEmail("");
    setNewPassword("");
    setNewRoles("");
    setNewMustChange(NEW_ACCOUNT_MUST_CHANGE);
  };

  const cancelCreating = () => {
    setRefusal(undefined);
    setCreating(false);
    setNewEmail("");
    setNewPassword("");
    setNewRoles("");
    setNewMustChange(NEW_ACCOUNT_MUST_CHANGE);
  };

  // A self-strip refusal reads through `describeError`'s `self-role-strip`
  // case, like every other typed failure on this screen.
  const saveRoles = async (user: UserSummary) => {
    await busy(user.userId, async () => {
      await setUserRoles(user.userId, parseRoles(draftRoles), token);
      cancelEditing();
      refresh();
    });
  };

  // A refusal leaves the editor open and the row's stored manager on screen:
  // nothing was written, so nothing should read as written.
  const saveManager = async (user: UserSummary) => {
    await busy(user.userId, async () => {
      await setUserManager(user.userId, managerValueOf(draftManager), token);
      cancelEditing();
      refresh();
    });
  };

  const savePassword = async (user: UserSummary) => {
    setRefusal(undefined);
    await busy(user.userId, async () => {
      let answer: UserSummary;
      try {
        answer = await setUserPassword(user.userId, draftPassword, token, mustChangeToSend(user, pwDraft));
      } catch (err) {
        const issues = passwordIssuesOf(err);
        if (!issues) throw err;
        setRefusal({ target: user.userId, issues });
        return;
      }
      const kept = draftAfterPasswordSet(user, pwDraft);
      if (kept) setDraftPassword("");
      else cancelEditing();
      setItems((rows) => applyRowAnswer(rows, answer));
    });
  };

  // A conflict (400) leaves the editor open and the row as stored.
  const saveState = async (user: UserSummary) => {
    const body = stateChanges(user, pwDraft);
    if (!body) return;
    await busy(user.userId, async () => {
      const answer = await setPasswordState(token, user.userId, body);
      cancelEditing();
      setItems((rows) => applyRowAnswer(rows, answer));
    });
  };

  // A taken email reads through `describeError`'s `email-in-use` case. The
  // form stays open holding what was typed, so only the address changes.
  const saveNewUser = async () => {
    setRefusal(undefined);
    await busy(NEW_USER_ROW, async () => {
      let created: UserSummary;
      try {
        created = await createUser(newEmail, newPassword, parseRoles(newRoles), token, newMustChange);
      } catch (err) {
        const issues = passwordIssuesOf(err);
        if (!issues) throw err;
        setRefusal({ target: NEW_USER_ROW, issues });
        return;
      }
      cancelCreating();
      setItems((rows) => applyRowAnswer(rows, created));
    });
  };

  // Leaving the policy view with unsaved input asks first; declining keeps the
  // view and the input. The Accounts view stays mounted, hidden, so a
  // half-typed account row survives a visit to the policy view.
  const openView = (next: UsersView) => {
    if (next === view) return;
    if (view === "passwordPolicy" && policy.hasUnsavedInput) {
      if (!window.confirm(t(locale, "users.switchConfirm"))) return;
      policy.discard();
    }
    navigate(next === "passwordPolicy" ? { name: "users", view: "passwordPolicy" } : { name: "users" });
  };

  return (
    <main {...stylex.props(styles.screen)}>
      <h1>{t(locale, "users.title")}</h1>

      <SubRow<UsersView>
        views={[
          { id: "accounts", label: t(locale, "users.viewAccounts") },
          { id: "passwordPolicy", label: t(locale, "users.viewPolicy") },
        ]}
        open={view}
        onOpen={openView}
        tabDomId={usersViewDomId}
        panelDomId={usersViewPanelDomId}
        label={t(locale, "users.viewsLabel")}
      />

      <div
        id={usersViewPanelDomId("passwordPolicy")}
        role="tabpanel"
        aria-labelledby={usersViewDomId("passwordPolicy")}
        hidden={view !== "passwordPolicy"}
      >
        <PasswordPolicyView
          locale={locale}
          record={policy.record}
          draft={policy.draft}
          loading={policy.loading}
          loadError={policy.loadError}
          saveError={policy.saveError}
          rangeErrors={policy.rangeErrors}
          saving={policy.saving}
          justSaved={policy.justSaved}
          onEdit={policy.edit}
          onSave={() => void policy.save()}
          onRetry={refresh}
        />
      </div>

      <div id={usersViewPanelDomId("accounts")} role="tabpanel" aria-labelledby={usersViewDomId("accounts")} hidden={view !== "accounts"}>
        <div {...stylex.props(styles.controls)}>
          <button type="button" className="btn btn-primary" onClick={startCreating} disabled={loading || creating}>
            {t(locale, "users.new")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={refresh} disabled={loading}>
            {t(locale, "common.refresh")}
          </button>
        </div>

        {error && <ErrorBanner error={error} locale={locale} onRetry={refresh} retryDisabled={loading} />}

        {items.length === 0 && !creating && !loading && !error && <p {...stylex.props(styles.empty)}>{t(locale, "users.empty")}</p>}

        {(items.length > 0 || creating) && (
          <table {...stylex.props(styles.table)}>
            <UsersTableHead locale={locale} />
            <tbody>
              {creating && (
                <tr {...stylex.props(styles.tr)}>
                  {/* `POST /admin/users` takes no display name; the row shows an em dash like Manager and Status. */}
                  <td {...stylex.props(styles.td)}>—</td>
                  <td {...stylex.props(styles.td)}>
                    <div {...stylex.props(styles.roleEditor)}>
                      {/* autoFocus: the first field of a form the operator just opened by an explicit click. */}
                      <label {...stylex.props(styles.field)}>
                        <span {...stylex.props(styles.fieldLabel)}>{t(locale, "users.email")}</span>
                        <input
                          type="email"
                          {...stylex.props(styles.roleInput)}
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") cancelCreating();
                          }}
                          placeholder="jane@example.com"
                          autoComplete="off"
                          spellCheck={false}
                          autoFocus
                        />
                      </label>
                      <label {...stylex.props(styles.field)}>
                        <span {...stylex.props(styles.fieldLabel)}>{t(locale, "users.password")}</span>
                        <input
                          type="text"
                          {...stylex.props(styles.roleInput)}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") cancelCreating();
                          }}
                          aria-describedby={passwordDescribedBy("new-password", policy.record !== undefined, issuesFor(NEW_USER_ROW))}
                          aria-invalid={passwordInvalid(issuesFor(NEW_USER_ROW))}
                          // Shown rather than masked: the operator reads this
                          // value back to hand it over, and nobody is recalling
                          // a secret they already know.
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </label>
                      <PasswordRules
                        id="new-password"
                        hint={policy.record && hintSentences(policy.record, adminTranslate(locale))}
                        refusals={issuesFor(NEW_USER_ROW).map((i) => issueSentence(i, adminTranslate(locale)))}
                      />
                      <label {...stylex.props(styles.checkRow)}>
                        <input type="checkbox" checked={newMustChange} onChange={(e) => setNewMustChange(e.target.checked)} />
                        <span>{t(locale, "users.mustChange")}</span>
                      </label>
                      <p {...stylex.props(styles.roleCaveat)}>{t(locale, "users.createCaveat")}</p>
                    </div>
                  </td>
                  <td {...stylex.props(styles.td)}>
                    <div {...stylex.props(styles.roleEditor)}>
                      <input
                        type="text"
                        {...stylex.props(styles.roleInput)}
                        value={newRoles}
                        onChange={(e) => setNewRoles(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") cancelCreating();
                        }}
                        placeholder={ROLES_PLACEHOLDER}
                        aria-label={t(locale, "users.rolesAriaNew")}
                        autoComplete="off"
                        spellCheck={false}
                      />
                      <p {...stylex.props(styles.roleHint)}>
                        <span>{t(locale, "users.reserved")}</span>
                        {RESERVED_ROLES.map((role) => (
                          <button key={role} type="button" {...stylex.props(styles.roleChip)} onClick={() => setNewRoles((text) => appendRole(text, role))}>
                            {role}
                          </button>
                        ))}
                      </p>
                    </div>
                  </td>
                  {/* The route takes no manager and no disabled flag: an account
                      is created enabled and unmanaged, then edited from its row. */}
                  <td {...stylex.props(styles.td)}>—</td>
                  <td {...stylex.props(styles.td)}>—</td>
                  <td {...stylex.props(styles.td)}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void saveNewUser()}
                      disabled={busyId === NEW_USER_ROW || !newEmail.trim() || !newPassword.trim()}
                    >
                      {t(locale, "users.createUser")}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={cancelCreating} disabled={busyId === NEW_USER_ROW}>
                      {t(locale, "common.cancel")}
                    </button>
                  </td>
                </tr>
              )}
              {items.map((user) => (
                <Fragment key={user.userId}>
                  <tr {...stylex.props(styles.tr)}>
                    <td {...stylex.props(styles.td)}>{user.displayName}</td>
                    <td {...stylex.props(styles.td)}>{user.email}</td>
                    <td {...stylex.props(styles.td)}>
                      {editingRoles(user.userId) ? (
                        <div {...stylex.props(styles.roleEditor)}>
                          {/* autoFocus: the single input of an editor the operator just opened by an explicit click. */}
                          <input
                            type="text"
                            {...stylex.props(styles.roleInput)}
                            value={draftRoles}
                            onChange={(e) => setDraftRoles(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void saveRoles(user);
                              if (e.key === "Escape") cancelEditing();
                            }}
                            placeholder={ROLES_PLACEHOLDER}
                            aria-label={tFill(locale, "users.rolesAria", { email: user.email })}
                            autoComplete="off"
                            spellCheck={false}
                            autoFocus
                          />
                          <p {...stylex.props(styles.roleHint)}>
                            <span>{t(locale, "users.reserved")}</span>
                            {RESERVED_ROLES.map((role) => (
                              <button
                                key={role}
                                type="button"
                                {...stylex.props(styles.roleChip)}
                                onClick={() => setDraftRoles((text) => appendRole(text, role))}
                              >
                                {role}
                              </button>
                            ))}
                          </p>
                          <p {...stylex.props(styles.roleCaveat)}>{t(locale, "users.roleCaveat")}</p>
                        </div>
                      ) : (
                        <span {...stylex.props(styles.roleList)}>{user.roles.join(", ") || "—"}</span>
                      )}
                    </td>
                    <td {...stylex.props(styles.td)}>
                      {editingManager(user.userId) ? (
                        <div {...stylex.props(styles.roleEditor)}>
                          {/* autoFocus: the single control of an editor the operator just opened by an explicit click. */}
                          <select
                            {...stylex.props(styles.managerSelect)}
                            value={draftManager}
                            onChange={(e) => setDraftManager(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void saveManager(user);
                              if (e.key === "Escape") cancelEditing();
                            }}
                            aria-label={tFill(locale, "users.managerAria", { email: user.email })}
                            autoFocus
                          >
                            <option value="">{t(locale, "users.noManager")}</option>
                            {managerChoices(items, user.userId).map((choice) => (
                              <option key={choice.userId} value={choice.userId}>
                                {choice.email}
                              </option>
                            ))}
                          </select>
                          <p {...stylex.props(styles.roleCaveat)}>{t(locale, "users.managerCaveat")}</p>
                        </div>
                      ) : (
                        <span {...stylex.props(styles.managerName)}>{managerLabel(items, user.managerUserId)}</span>
                      )}
                    </td>
                    <td {...stylex.props(styles.td)}>
                      <span {...stylex.props(styles.badge, user.disabled ? styles.badgeRefusal : styles.badgeSettled)}>
                        {t(locale, user.disabled ? "users.statusDisabled" : "users.statusEnabled")}
                      </span>
                      {(() => {
                        const line = passwordStateLine(user, policy.record?.expiryDays, Date.now());
                        return line && <p {...stylex.props(styles.stateLine)}>{t(locale, LINE_KEYS[line])}</p>;
                      })()}
                    </td>
                    <td {...stylex.props(styles.td)}>
                      {editingRoles(user.userId) && (
                        <>
                          <button type="button" className="btn btn-primary" onClick={() => void saveRoles(user)} disabled={busyId === user.userId}>
                            {t(locale, "users.saveRoles")}
                          </button>
                          <button type="button" className="btn btn-ghost" onClick={cancelEditing} disabled={busyId === user.userId}>
                            {t(locale, "common.cancel")}
                          </button>
                        </>
                      )}
                      {editingManager(user.userId) && (
                        <>
                          <button type="button" className="btn btn-primary" onClick={() => void saveManager(user)} disabled={busyId === user.userId}>
                            {t(locale, "users.saveManager")}
                          </button>
                          <button type="button" className="btn btn-ghost" onClick={cancelEditing} disabled={busyId === user.userId}>
                            {t(locale, "common.cancel")}
                          </button>
                        </>
                      )}
                      {editing?.userId !== user.userId && (
                        <>
                          <button type="button" className="btn btn-secondary" onClick={() => startEditing(user)} disabled={busyId === user.userId}>
                            {t(locale, "users.editRoles")}
                          </button>
                          <button type="button" className="btn btn-secondary" onClick={() => startEditingManager(user)} disabled={busyId === user.userId}>
                            {t(locale, "users.editManager")}
                          </button>
                          <button type="button" className="btn btn-secondary" onClick={() => startEditingPassword(user)} disabled={busyId === user.userId}>
                            {t(locale, "users.resetPassword")}
                          </button>
                          <button type="button" className="btn btn-secondary" onClick={() => void toggle(user)} disabled={busyId === user.userId}>
                            {t(locale, user.disabled ? "users.enable" : "users.disable")}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                  {editingPassword(user.userId) && (
                    // Its own row rather than a replaced cell: a password matches
                    // no column here, and displacing one would put the editor
                    // under a heading that names something else.
                    <tr>
                      <td {...stylex.props(styles.editorRowTd)} colSpan={USERS_COLUMN_COUNT}>
                        <div {...stylex.props(styles.roleEditor, styles.editorColumn)}>
                          <OwnRowNote user={user} actorId={actorId} locale={locale} />
                          <fieldset {...stylex.props(styles.group)}>
                            <legend {...stylex.props(styles.legend)}>{t(locale, "users.setGroup")}</legend>
                            <label {...stylex.props(styles.field)}>
                              <span {...stylex.props(styles.fieldLabel)}>{tFill(locale, "users.newPasswordFor", { email: user.email })}</span>
                              {/* autoFocus: the first input of an editor the operator just opened by an explicit click. */}
                              <input
                                type="text"
                                {...stylex.props(styles.roleInput, styles.passwordInput)}
                                value={draftPassword}
                                onChange={(e) => setDraftPassword(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && draftPassword.trim()) void savePassword(user);
                                  if (e.key === "Escape") cancelEditing();
                                }}
                                aria-describedby={passwordDescribedBy(`reset-${user.userId}`, policy.record !== undefined, issuesFor(user.userId))}
                                aria-invalid={passwordInvalid(issuesFor(user.userId))}
                                autoComplete="off"
                                spellCheck={false}
                                autoFocus
                              />
                            </label>
                            <PasswordRules
                              id={`reset-${user.userId}`}
                              hint={policy.record && hintSentences(policy.record, adminTranslate(locale))}
                              refusals={issuesFor(user.userId).map((i) => issueSentence(i, adminTranslate(locale)))}
                            />
                            <label {...stylex.props(styles.checkRow)}>
                              <input
                                type="checkbox"
                                checked={mustChangeToSend(user, pwDraft)}
                                disabled={locks.setMustChange}
                                aria-describedby={locks.setMustChange ? `lock-set-${user.userId}` : undefined}
                                onChange={(e) => setPwDraft({ ...pwDraft, setMustChange: e.target.checked })}
                              />
                              <span>{t(locale, "users.mustChange")}</span>
                            </label>
                            {locks.setMustChange && (
                              <p id={`lock-set-${user.userId}`} {...stylex.props(styles.roleCaveat)}>
                                {t(locale, "users.lockExempt")}
                              </p>
                            )}
                            <p {...stylex.props(styles.roleCaveat)}>{t(locale, "users.resetCaveat")}</p>
                            <div {...stylex.props(styles.editorActions)}>
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => void savePassword(user)}
                                disabled={busyId === user.userId || !draftPassword.trim()}
                              >
                                {t(locale, "users.setPassword")}
                              </button>
                            </div>
                          </fieldset>
                          <fieldset {...stylex.props(styles.group)}>
                            <legend {...stylex.props(styles.legend)}>{t(locale, "users.stateGroup")}</legend>
                            <label {...stylex.props(styles.checkRow)}>
                              <input
                                type="checkbox"
                                checked={pwDraft.stateMustChange}
                                disabled={locks.stateMustChange}
                                aria-describedby={locks.stateMustChange ? `lock-mark-${user.userId}` : undefined}
                                onChange={(e) => setPwDraft({ ...pwDraft, stateMustChange: e.target.checked })}
                              />
                              <span>{t(locale, "users.mustChange")}</span>
                            </label>
                            {locks.stateMustChange && (
                              <p id={`lock-mark-${user.userId}`} {...stylex.props(styles.roleCaveat)}>
                                {t(locale, "users.lockExempt")}
                              </p>
                            )}
                            <label {...stylex.props(styles.checkRow)}>
                              <input
                                type="checkbox"
                                checked={pwDraft.stateExempt}
                                disabled={locks.stateExempt}
                                aria-describedby={locks.stateExempt ? `exempt-note-${user.userId} lock-exempt-${user.userId}` : `exempt-note-${user.userId}`}
                                onChange={(e) => setPwDraft({ ...pwDraft, stateExempt: e.target.checked })}
                              />
                              <span>{t(locale, "users.exempt")}</span>
                            </label>
                            <p id={`exempt-note-${user.userId}`} {...stylex.props(styles.roleCaveat)}>
                              {t(locale, "users.exemptHint")} {t(locale, "users.exemptHintPolicy")}
                            </p>
                            {locks.stateExempt && (
                              <p id={`lock-exempt-${user.userId}`} {...stylex.props(styles.roleCaveat)}>
                                {t(locale, "users.lockMarked")}
                              </p>
                            )}
                            <div {...stylex.props(styles.editorActions)}>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => void saveState(user)}
                                disabled={busyId === user.userId || !stateChanges(user, pwDraft)}
                              >
                                {t(locale, "users.saveState")}
                              </button>
                            </div>
                          </fieldset>
                          <div {...stylex.props(styles.editorActions)}>
                            <button type="button" className="btn btn-ghost" onClick={cancelEditing} disabled={busyId === user.userId}>
                              {t(locale, "common.cancel")}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
