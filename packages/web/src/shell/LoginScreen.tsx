import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { login, isChangeRequired, AppClientError } from "../api/client.js";
import { t } from "./catalog.js";
import type { UiLocale } from "../i18n/locale.js";
import type { Session } from "./session.js";
import { layout, colors, space } from "form-ui/tokens.stylex";

/** `.shell-screen`, `.shell-login-form` (+ its `label`) and `.shell-error`
 * from `shell.css`, as StyleX. `.shell-login` carries no rule of its own;
 * it stays a literal hook class beside the compiled `screen` style. */
const styles = stylex.create({
  screen: {
    maxWidth: layout.capNarrow,
    marginInline: "auto",
    paddingBlock: space.s6,
    paddingInline: space.s3,
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: space.s3,
  },
  formLabel: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
    fontSize: "0.85rem",
  },
  error: {
    color: colors.refusal,
  },
  // The live region stays mounted so the engine announces a change, not an
  // arrival. Empty, it would add a second flex gap beside the form's own;
  // `:empty` pulls one back, so the normal login screen keeps its layout.
  status: {
    marginBlockEnd: {
      default: 0,
      ":empty": `calc(-1 * ${space.s3})`,
    },
  },
  // DESIGN.md's warning callout without its refusal text: a 3px rule in
  // Advisory, 8px before the text, and the text in ink.
  notice: {
    margin: 0,
    marginBlockEnd: space.s2,
    color: colors.text,
    borderLeftWidth: 3,
    borderLeftStyle: "solid",
    borderLeftColor: colors.advisory,
    paddingLeft: space.s2,
  },
});

interface LoginScreenProps {
  locale: UiLocale;
  onLoggedIn: (session: Session) => void;
  /** A line above the first field, for what happened before this screen appeared. */
  notice?: string;
}

export function LoginScreen({ locale, onLoggedIn, notice }: LoginScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const submit = async () => {
    setLoading(true);
    setFailed(false);
    setError(undefined);
    try {
      const result = await login(email, password);
      if (isChangeRequired(result)) {
        setError(t(locale, "error.generic"));
        return;
      }
      // Roles come straight off the login response. The shell persists the
      // session; this screen only reports it upward.
      onLoggedIn({ token: result.token, actorId: result.actor.id, roles: result.actor.roles });
    } catch (err) {
      // A 401 here is a credential answer — there is no session yet to have
      // expired, so it means "wrong email or password", not session expiry.
      // Anything else (network down, 5xx) is a different failure and must
      // say so rather than reusing the wrong-credentials copy.
      if (err instanceof AppClientError && err.status === 401) setFailed(true);
      else setError(t(locale, "error.generic"));
    } finally {
      setLoading(false);
    }
  };

  const screenProps = stylex.props(styles.screen);
  return (
    <main className={`shell-login ${screenProps.className}`} style={screenProps.style}>
      <form
        {...stylex.props(styles.form)}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h1>{t(locale, "login.title")}</h1>
        <div role="status" {...stylex.props(styles.status)}>
          {notice ? <p {...stylex.props(styles.notice)}>{notice}</p> : null}
        </div>
        <label {...stylex.props(styles.formLabel)}>
          {t(locale, "login.email")}
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </label>
        <label {...stylex.props(styles.formLabel)}>
          {t(locale, "login.password")}
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {t(locale, "login.submit")}
        </button>
        {failed && <p {...stylex.props(styles.error)}>{t(locale, "login.failed")}</p>}
        {error && <p {...stylex.props(styles.error)}>{error}</p>}
      </form>
    </main>
  );
}
