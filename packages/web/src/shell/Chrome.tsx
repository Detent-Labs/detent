import { useId, useRef, useState, type ReactNode, type ToggleEvent } from "react";
import { t } from "./catalog.js";
import { permittedAreas, type Area } from "./areas.js";
import { accountName } from "./accountName.js";
import type { Session } from "./session.js";
import type { UiLocale } from "../i18n/locale.js";
import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space, shadow } from "form-ui/tokens.stylex";

/** `.shell-header` and `.shell-tab` from `shell.css`, as StyleX. The header
 * wraps at every width. The account group alone takes a line's free room,
 * and the identity span contains its inline size: a line breaks on the span's
 * 6rem floor, never on the actor's whole name. */
const styles = stylex.create({
  skipLink: {
    position: "fixed",
    top: { default: "-9999px", ":focus": space.s2, ":focus-visible": space.s2 },
    left: { default: "-9999px", ":focus": space.s2, ":focus-visible": space.s2 },
    width: { default: "auto", ":focus": "auto", ":focus-visible": "auto" },
    zIndex: 100,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    backgroundColor: colors.surface,
    color: colors.text,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: colors.accent,
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: 800,
    textDecoration: "none",
  },
  header: {
    display: "flex",
    flex: "0 0 auto",
    alignItems: "center",
    gap: space.s3,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: colors.divider,
    backgroundColor: colors.surfaceMuted,
    flexWrap: "wrap",
  },
  tab: {
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.14em",
    color: colors.accentContrast,
    backgroundColor: colors.accent,
    paddingBlock: space.s1,
    paddingLeft: space.s2,
    // Cut corners on the leading edge: a tab slotted into the register, not a pill.
    clipPath: "polygon(0 0, 100% 0, calc(100% - 0.4rem) 100%, 0 100%)",
    paddingRight: `calc(${space.s2} + 0.4rem)`,
  },
  accountGroup: {
    display: "flex",
    alignItems: "center",
    gap: space.s2,
    flexGrow: 1,
    minWidth: 0,
  },
  accountName: {
    fontFamily: fonts.body,
    contain: "inline-size",
    flexGrow: 1,
    textAlign: "end",
    minWidth: "6rem",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  accountNameId: {
    fontFamily: fonts.mono,
  },
  account: {
    position: "relative",
  },
  // The popover's own top-layer promotion strips this element's old CSS
  // anchoring; Chrome sets top/right inline off the trigger's live rect.
  menu: {
    left: "auto",
    bottom: "auto",
    margin: 0,
    zIndex: 1,
    minWidth: "12rem",
    padding: space.s2,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: shadow.md,
    // The UA stylesheet's [popover]:not(:popover-open){display:none} hides
    // it while closed; an explicit "none" here matches that, deliberately,
    // so the open state's "flex" wins the cascade the same way (design.md D2).
    display: { default: "none", ":popover-open": "flex" },
    flexDirection: "column",
    gap: space.s2,
  },
  menuRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.s2,
    fontSize: "0.85rem",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
    paddingTop: space.s2,
  },
  menuGroup: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
    paddingTop: space.s2,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
  },
  menuLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: colors.textMuted,
  },
  menuLogout: {
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
    paddingTop: space.s2,
  },
  menuVersion: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
    paddingTop: space.s2,
  },
  // A menu row, not a committing action: plain ink text with a hover wash.
  menuItem: {
    display: "block",
    width: "100%",
    textAlign: "left",
    backgroundColor: {
      default: "transparent",
      ":hover": `color-mix(in srgb, ${colors.text} 7%, transparent)`,
    },
    color: colors.text,
    paddingBlock: space.s1,
    paddingInline: space.s2,
  },
});

interface ChromeProps {
  /**
   * The open area, or `"profile"` for the one page that belongs to no area.
   * The switcher filters this value out of the permitted set, and `"profile"`
   * is in no actor's, so the profile page lists every area that actor may enter.
   */
  area: Area | "profile";
  roles: readonly string[];
  /** Sourced for the header's identity span; the display name, or the actorId fallback. */
  session: Pick<Session, "displayName" | "actorId">;
  locale: UiLocale;
  onLocaleChange: (locale: UiLocale) => void;
  onLogout: () => void;
  onGoToArea: (area: Area) => void;
  onGoToProfile: () => void;
  /** The area's own navigation, rendered after the register tab. Its buttons
   * keep one line while the header around them wraps. */
  nav?: ReactNode;
  /**
   * The language of the area's own text, when the area states its own language. With it,
   * `.shell` carries `lang={contentLang}` and the header carries
   * `lang={locale}`. Without it, neither element carries a `lang`.
   */
  contentLang?: string;
  children: ReactNode;
}

/** Mirrors `--space-1`: the gap `.shell-menu` sat below the trigger by under the old `top: calc(100% + var(--space-1))` rule. */
const MENU_GAP_PX = 4;

export interface MainFocusTarget {
  id: string;
  tabIndex: number;
  hasAttribute(name: string): boolean;
  focus(): void;
}

/**
 * Moves keyboard focus to the open screen's `<main>` landmark inside `root`.
 * Sets a fallback `id` and `tabIndex` only when absent so `<main>` stays out
 * of the sequential Tab order yet accepts programmatic focus.
 */
export function focusMainContent(root: { querySelector(selector: "main"): MainFocusTarget | null } | null): boolean {
  const main = root?.querySelector("main");
  if (!main) return false;
  if (!main.id) main.id = "main-content";
  if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
  main.focus();
  return true;
}

/**
 * The one header. Left: the register tab naming the open area, then that area's
 * own navigation. Right: the account menu, holding the profile entry, language,
 * the area switcher and logout.
 *
 * The switcher lists only the other areas this actor may see and is absent
 * entirely for an actor permitted one area, so a participant sees no trace of
 * the consolidation. Current location shows in the URL prefix and the tab, not
 * as a separate label.
 *
 * The menu opens and dismisses through the native Popover API rather than a
 * hand-rolled outside-click/Escape listener: `popover="auto"` on the menu,
 * `popoverTarget`/`popoverTargetAction` on the trigger. Light dismiss (an
 * outside pointer interaction, or Escape) and focus return to the trigger both
 * come from the platform. The menu mounts unconditionally — the UA stylesheet's
 * `[popover]:not(:popover-open) { display: none }` hides it while closed, the
 * same visibility the old `{open && (...)}` guard gave it, and a
 * `popoverTarget` trigger needs its target present in the DOM at all times to
 * resolve it.
 */
export function Chrome({ area, roles, session, locale, onLocaleChange, onLogout, onGoToArea, onGoToProfile, nav, contentLang, children }: ChromeProps) {
  const menuId = useId();
  const shellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The Popover API wires no ARIA state of its own, so `aria-expanded` stays
  // hand-set here, driven by the same toggle that opens/closes the popover.
  const [expanded, setExpanded] = useState(false);
  const others = permittedAreas(roles).filter((a) => a !== area);
  const identity = accountName(session);

  // Fires on both directions of the toggle; only the opening edge needs a
  // position. The popover's own top-layer promotion strips `.shell-menu`'s old
  // CSS anchoring to `.shell-account` (see shell.css), so the menu's position
  // is computed here instead, off the trigger's live rect, each time it opens.
  const onMenuBeforeToggle = (e: ToggleEvent<HTMLDivElement>) => {
    setExpanded(e.newState === "open");
    if (e.newState !== "open") return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || !menuRef.current) return;
    menuRef.current.style.position = "fixed";
    menuRef.current.style.top = `${rect.bottom + MENU_GAP_PX}px`;
    menuRef.current.style.right = `${window.innerWidth - rect.right}px`;
  };

  return (
    <div ref={shellRef} className="shell" lang={contentLang}>
      <a
        href="#main-content"
        lang={contentLang === undefined ? undefined : locale}
        {...stylex.props(styles.skipLink)}
        onClick={(e) => {
          e.preventDefault();
          focusMainContent(shellRef.current);
        }}
      >
        {t(locale, "shell.skipToContent")}
      </a>
      <header lang={contentLang === undefined ? undefined : locale} {...stylex.props(styles.header)}>
        <span {...stylex.props(styles.tab)}>{t(locale, `area.${area}`)}</span>
        {nav}
        <div {...stylex.props(styles.accountGroup)}>
          {/* The outer span grows into the line's free room; the tooltip stays on the name itself. */}
          <span {...stylex.props(styles.accountName, identity.mono && styles.accountNameId)}>
            <span title={identity.text}>{identity.text}</span>
          </span>
          <div {...stylex.props(styles.account)}>
            <button
              ref={triggerRef}
              type="button"
              className="btn btn-secondary shell-account-button"
              aria-expanded={expanded}
              aria-haspopup="menu"
              popoverTarget={menuId}
              popoverTargetAction="toggle"
            >
              {t(locale, "account.menu")}
            </button>
            <div id={menuId} ref={menuRef} {...stylex.props(styles.menu)} role="menu" popover="auto" onBeforeToggle={onMenuBeforeToggle}>
              <button
                type="button"
                role="menuitem"
                {...stylex.props(styles.menuItem)}
                onClick={() => {
                  // Load-bearing: clicking this while already on `/profile`
                  // re-renders inside the same `Chrome` instance, with no
                  // unmount, so nothing else would close the menu. Native
                  // light-dismiss fires only on a pointer interaction outside
                  // the popover, never on a click of a control inside it.
                  menuRef.current?.hidePopover();
                  onGoToProfile();
                }}
              >
                {t(locale, "account.profile")}
              </button>
              <label {...stylex.props(styles.menuRow)}>
                {t(locale, "account.language")}
                {/* No hidePopover() call: this selection keeps the menu open for a further one. */}
                <select value={locale} onChange={(e) => onLocaleChange(e.target.value as UiLocale)}>
                  <option value="en">EN</option>
                  <option value="de">DE</option>
                </select>
              </label>
              {others.length > 0 && (
                <div {...stylex.props(styles.menuGroup)}>
                  <span {...stylex.props(styles.menuLabel)}>{t(locale, "account.switchArea")}</span>
                  {others.map((other) => (
                    <button
                      key={other}
                      type="button"
                      role="menuitem"
                      {...stylex.props(styles.menuItem)}
                      onClick={() => {
                        // Defensive, not load-bearing: a route change unmounts
                        // `Chrome` on its own, closing the menu regardless.
                        // Kept for the same shape as the profile entry above.
                        menuRef.current?.hidePopover();
                        onGoToArea(other);
                      }}
                    >
                      {t(locale, `area.${other}`)}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                role="menuitem"
                {...stylex.props(styles.menuItem, styles.menuLogout)}
                onClick={() => {
                  // Defensive, not load-bearing: a return to `LoginScreen`
                  // unmounts `Chrome` on its own, closing the menu regardless.
                  menuRef.current?.hidePopover();
                  onLogout();
                }}
              >
                {t(locale, "account.logout")}
              </button>
              <div {...stylex.props(styles.menuVersion)}>{__APP_VERSION__}</div>
            </div>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
