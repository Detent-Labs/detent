import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { matchShell, useLocation, areaHref, LOGIN_PATH, PROFILE_PATH, type NavigateOptions } from "./routing.js";
import {
  loadSession,
  persistSession,
  clearIfHeld,
  browserStorage,
  hydrateSession,
  needsHydration,
  planSessionChange,
  planReplacement,
  planUnauthorized,
  withNewestToken,
  SESSION_STORAGE_KEY,
  type Session,
} from "./session.js";
import { AREAS, landingArea, mayEnter, type Area } from "./areas.js";
import { adoptHydratedLocale, loadLocale, persistLocale, type UiLocale } from "../i18n/locale.js";
import { fetchAccount, newestToken, patchAccount, rotateToken } from "../api/client.js";
import { syncLocaleChange } from "./localeSync.js";
import { t } from "./catalog.js";
import { LoginScreen } from "./LoginScreen.js";
import { ErrorBoundary } from "./ErrorBoundary.js";
import { Chrome } from "./Chrome.js";
import { ProfilePage } from "./ProfilePage.js";
import { layout, colors, space } from "form-ui/tokens.stylex";

/** `.shell-empty`'s own base declaration from `shell.css`, unmerged — this
 * file shares no component with `ErrorBoundary.tsx`, whose own `fallback`
 * style carries the overridden padding instead. */
const styles = stylex.create({
  empty: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.s3,
    maxWidth: layout.capNarrow,
    marginInline: "auto",
    marginBlock: 0,
    paddingBlock: space.s6,
    paddingInline: space.s3,
    color: colors.textMuted,
  },
});

/**
 * One dynamic import per area, so the build emits one chunk per area and a
 * participant loading `/app` never downloads the Studio canvas. Areas that
 * have not migrated yet are absent from `MIGRATED` and still run from their
 * own package on their own port.
 */
const AREA_ROOTS: Record<Area, ReturnType<typeof lazy>> = {
  app: lazy(() => import("../areas/app/root.js").then((m) => ({ default: m.AppArea }))),
  admin: lazy(() => import("../areas/admin/root.js").then((m) => ({ default: m.AdminArea }))),
  studio: lazy(() => import("../areas/studio/root.js").then((m) => ({ default: m.StudioArea }))),
  reporting: lazy(() => import("../areas/reporting/root.js").then((m) => ({ default: m.ReportingArea }))),
};

/** What every area root receives. The shell owns all of it; an area owns its screens. */
export interface AreaRootProps {
  session: Session;
  locale: UiLocale;
  /** The path with the area prefix already stripped, so the area matcher never sees it. */
  localPath: string;
  go: (href: string, opts?: NavigateOptions) => void;
  onUnauthorized: () => void;
  onLocaleChange: (locale: UiLocale) => void;
  onLogout: () => void;
}

export function App() {
  const { pathname, go } = useLocation();
  const [session, setSession] = useState<Session | undefined>(() => loadSession());
  const [endedElsewhere, setEndedElsewhere] = useState(false);
  const [locale, setLocale] = useState<UiLocale>(() =>
    loadLocale(browserStorage(), typeof navigator === "undefined" ? undefined : navigator.language),
  );

  // The newest session this tab holds, as every late callback must see it, and
  // as storage holds it. `session.token` stays the token this tab signed in
  // with: a password change rotates the token (`rotateToken`) without touching
  // React state, since every area reloads when its `token` prop changes. A
  // layout effect moves the ref to the committed session, token resolved to the
  // newest. The storage handler and `logout` clear it at once, ahead of the
  // render they queue, so a request that answers in that gap finds no session
  // to write or clear.
  const heldSession = useRef(session);
  useLayoutEffect(() => {
    heldSession.current = session && withNewestToken(session, newestToken);
  }, [session]);

  // A password change in this tab stored `next`: later requests send its token,
  // and storage and the held session carry it. React state stays as it was.
  const replaceSession = useCallback((next: Session) => {
    const held = heldSession.current;
    if (!held) return;
    const plan = planReplacement(held, next);
    rotateToken(...plan.rotate);
    heldSession.current = plan.held;
    persistSession(plan.held);
  }, []);

  // Memoized: passed down as `onUnauthorized`/`onLogout` and, through EditScreen's
  // `load`, into a useCallback dependency array. An inline arrow here gets a new
  // identity on every render, and `App` re-renders on every `go()` call (including
  // an in-place route change like a process-surface tab switch or the form
  // editor's), which would re-fire `load`'s effect and refetch the draft,
  // discarding unsaved edits.
  const logout = useCallback(() => {
    const held = heldSession.current;
    // Already ended by a storage event: a late 401 must neither clear storage
    // nor hide the notice.
    if (!held) return;
    // The Log out action consults no storage: it always ends.
    heldSession.current = undefined;
    // Never removes a newer session that another tab stored since.
    clearIfHeld(held);
    setSession(undefined);
    setEndedElsewhere(false);
    go(LOGIN_PATH);
  }, [go]);

  // A `401` from an API call. A request that raced another tab's password
  // change answers 401 while storage already holds the same actor's new token:
  // adopt it and keep the session. The screen that got the 401 keeps its state
  // until its next refresh. Any other case ends the session.
  const unauthorized = useCallback(() => {
    const held = heldSession.current;
    if (!held) return;
    const plan = planUnauthorized(held, loadSession());
    if (plan.action === "rotate") {
      rotateToken(...plan.rotate);
      heldSession.current = plan.held;
      return;
    }
    logout();
  }, [logout]);

  // Another tab removed or replaced the stored session. A gone session or
  // another actor ends this tab's own at once, client-side only, adopting
  // nothing. The same actor's new token (a password change) rotates this tab's
  // token and keeps its screen. A tab already on the login screen holds no
  // session, so it ignores the event.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SESSION_STORAGE_KEY && e.key !== null) return;
      const plan = planSessionChange(heldSession.current, loadSession());
      if (plan.action === "keep") return;
      if (plan.action === "rotate") {
        rotateToken(...plan.rotate);
        heldSession.current = plan.held;
        return;
      }
      heldSession.current = undefined;
      setSession(undefined);
      setEndedElsewhere(true);
      go(LOGIN_PATH);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [go]);

  // The account menu's picker. Whether the choice reaches `PATCH /account/me`
  // is `syncLocaleChange`'s decision, not this one; what comes back is the
  // session to hold, or nothing where there was no session to change.
  const changeLocale = (next: UiLocale) => {
    setLocale(next);
    const updated = syncLocaleChange(next, { session, storage: browserStorage(), patchAccount });
    if (!updated) return;
    setSession(updated);
    persistSession(withNewestToken(updated, newestToken));
  };

  // `displayName` and `locale` come from `GET /account/me`, not from the login
  // response, and fill in after the fact: this runs both after a login and after
  // `loadSession()` restored a stored session that predates hydration. Neither
  // login nor the first render waits on it, so a failure costs the two fields and
  // nothing else. A dead token surfaces as the 401 an area's own call already
  // routes to `unauthorized`.
  //
  // One attempt per token. A federated actor's response carries neither field, so
  // `needsHydration` stays true afterwards and the guard below is what stops a
  // resolved call from starting the next one.
  const hydratedFor = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!session) {
      hydratedFor.current = undefined;
      return;
    }
    if (hydratedFor.current === session.token || !needsHydration(session)) return;
    hydratedFor.current = session.token;
    let live = true;
    void fetchAccount(session.token)
      .then((account) => {
        if (!live || heldSession.current?.token !== newestToken(session.token)) return;
        const hydrated = hydrateSession(session, account);
        setSession(hydrated);
        persistSession(withNewestToken(hydrated, newestToken));
        const adopted = adoptHydratedLocale(account.locale, browserStorage());
        if (adopted) setLocale(adopted);
      })
      .catch(() => {
        // Best-effort. The session is established from the login response alone.
      });
    return () => {
      live = false;
    };
  }, [session]);

  // The root element states the interface language. Every path that changes the
  // locale calls `setLocale`, and a layout effect writes before the first paint.
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const here = matchShell(pathname);

  if (!session || here.kind === "login") {
    return (
      <LoginScreen
        locale={locale}
        notice={endedElsewhere ? t(locale, "login.sessionEndedElsewhere") : undefined}
        onLoggedIn={(s) => {
          setEndedElsewhere(false);
          setSession(s);
          persistSession(s);
          go(`/${landingArea(s.roles)}`);
        }}
      />
    );
  }

  // Identity belongs to every signed-in actor, so the profile page sits under
  // the shell rather than inside a role-gated area. It renders inside `Chrome`,
  // so the account menu and the area switcher stay reachable from it.
  if (here.kind === "profile") {
    return (
      <Chrome
        area="profile"
        roles={session.roles}
        session={session}
        locale={locale}
        onLocaleChange={changeLocale}
        onLogout={logout}
        onGoToArea={(a) => go(areaHref(a, "/"))}
        onGoToProfile={() => go(PROFILE_PATH)}
        nav={undefined}
      >
        <ProfilePage
          token={session.token}
          locale={locale}
          onSaved={(account) => {
            // A save that resolves after another tab ended this session
            // arrives with a closure over the ended one. It writes nothing.
            if (heldSession.current?.token !== newestToken(session.token)) return;
            // The account of record just moved, so the session follows it, and
            // a locale chosen here becomes the active one at once. The form's
            // own PATCH already carried it to the account, so this writes the
            // browser's copy directly rather than through `changeLocale`, which
            // would send a second PATCH and rebuild the session from the copy
            // this callback closed over.
            const next = hydrateSession(session, account);
            setSession(next);
            persistSession(withNewestToken(next, newestToken));
            if (next.locale) {
              setLocale(next.locale);
              persistLocale(next.locale, browserStorage());
            }
          }}
          onUnauthorized={unauthorized}
          onSessionReplaced={replaceSession}
        />
      </Chrome>
    );
  }

  // `/` and any unknown first segment resolve client-side. The engine never
  // issues a redirect for them: it must not need to know its outward address.
  if (here.kind === "root" || here.kind === "unknown") {
    const target = `/${landingArea(session.roles)}`;
    if (pathname !== target) queueMicrotask(() => go(target));
    return null;
  }

  const Root = AREA_ROOTS[here.area];
  if (!mayEnter(here.area, session.roles)) {
    return (
      <Chrome
        area={AREAS[0]}
        roles={session.roles}
        session={session}
        locale={locale}
        onLocaleChange={changeLocale}
        onLogout={logout}
        onGoToArea={(a) => go(areaHref(a, "/"))}
        onGoToProfile={() => go(PROFILE_PATH)}
        nav={undefined}
      >
        <main {...stylex.props(styles.empty)}>{t(locale, "area.forbidden")}</main>
      </Chrome>
    );
  }

  // Keyed on the area so navigating away from a tripped area recovers it.
  return (
    <ErrorBoundary key={here.area} locale={locale}>
      <Suspense fallback={<main {...stylex.props(styles.empty)}>{t(locale, "area.loading")}</main>}>
        <Root
          session={session}
          locale={locale}
          localPath={here.path}
          go={go}
          onUnauthorized={unauthorized}
          onLocaleChange={changeLocale}
          onLogout={logout}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
