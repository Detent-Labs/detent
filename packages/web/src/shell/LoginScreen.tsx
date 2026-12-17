import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { login, isChangeRequired, changePassword, AppClientError } from "../api/client.js";
import { t, shellTranslate } from "./catalog.js";
import type { UiLocale } from "../i18n/locale.js";
import type { Session } from "./session.js";
import type { PasswordIssue } from "../api/types.js";
import { PasswordRules, passwordDescribedBy, passwordInvalid } from "./PasswordRules.js";
import { hintSentences, issueSentence } from "./passwordSentences.js";
import { changeFailure, reasonKeys, repeatMismatch, sessionFromChange, stepFromAnswer, type ChangeStep } from "./passwordFlow.js";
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
  // The account's email reaches a password manager as a username and no one else.
  hidden: {
    position: "absolute",
    width: 1,
    height: 1,
    margin: -1,
    padding: 0,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
    borderWidth: 0,
  },
  account: {
    margin: 0,
    overflowWrap: "anywhere",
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
  const [step, setStep] = useState<ChangeStep | undefined>(undefined);
  const [tokenExpired, setTokenExpired] = useState(false);

  const heading = useRef<HTMLHeadingElement>(null);
  const [returned, setReturned] = useState(false);

  // Back and an expired token land on the credentials form; focus follows to its heading.
  useEffect(() => {
    if (returned && !step) heading.current?.focus();
  }, [returned, step]);

  const submit = async () => {
    setTokenExpired(false);
    setLoading(true);
    setFailed(false);
    setError(undefined);
    try {
      const result = await login(email, password);
      if (isChangeRequired(result)) {
        setPassword("");
        setTokenExpired(false);
        setStep(stepFromAnswer(result, email));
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
  if (step) {
    return (
      <main className={`shell-login ${screenProps.className}`} style={screenProps.style}>
        <ChangeStepForm
          step={step}
          locale={locale}
          onChanged={onLoggedIn}
          onBack={() => {
            setStep(undefined);
            setReturned(true);
            setEmail("");
            setPassword("");
          }}
          onExpired={() => {
            setStep(undefined);
            setReturned(true);
            setPassword("");
            setTokenExpired(true);
          }}
        />
      </main>
    );
  }

  const shownNotice = tokenExpired ? `${t(locale, "login.change.tokenExpired")} ${t(locale, "login.change.signInAgain")}` : notice;
  return (
    <main className={`shell-login ${screenProps.className}`} style={screenProps.style}>
      <form
        {...stylex.props(styles.form)}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h1 ref={heading} tabIndex={-1}>
          {t(locale, "login.title")}
        </h1>
        <div role="status" {...stylex.props(styles.status)}>
          {shownNotice ? <p {...stylex.props(styles.notice)}>{shownNotice}</p> : null}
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

interface ChangeStepFormProps {
  step: ChangeStep;
  locale: UiLocale;
  onChanged: (session: Session) => void;
  onBack: () => void;
  /** The change token ran out: the screen returns to the credentials form. */
  onExpired: () => void;
}

/** The login's second state: the reasons, then two fields for the new password. */
export function ChangeStepForm({ step, locale, onChanged, onBack, onExpired }: ChangeStepFormProps) {
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [issues, setIssues] = useState<PasswordIssue[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const translate = shellTranslate(locale);

  // A screen reader announces the new step when focus lands on its heading.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  const submit = async () => {
    if (repeatMismatch(newPassword, repeat)) {
      setMismatch(true);
      return;
    }
    setLoading(true);
    setIssues([]);
    setError(undefined);
    try {
      onChanged(sessionFromChange(await changePassword(step.token, { newPassword })));
    } catch (err) {
      const failure = changeFailure(err);
      if (failure.kind === "expired") onExpired();
      else if (failure.kind === "refused") setIssues(failure.issues);
      else setError(t(locale, "error.generic"));
    } finally {
      setLoading(false);
    }
  };

  const hint = hintSentences(step.rules, translate);
  return (
    <form
      {...stylex.props(styles.form)}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h1 ref={heading} tabIndex={-1}>
        {t(locale, "login.change.title")}
      </h1>
      <div role="status">
        {reasonKeys(step.reasons).map((key) => (
          <p key={key} {...stylex.props(styles.notice)}>
            {t(locale, key)}
          </p>
        ))}
      </div>
      {step.reasons.includes("policy") && (
        <PasswordRules id="login-current" hint={undefined} refusals={step.issues.map((issue) => issueSentence(issue, translate))} />
      )}
      <p {...stylex.props(styles.account)}>{step.email}</p>
      <input type="text" readOnly tabIndex={-1} aria-hidden="true" autoComplete="username" value={step.email} {...stylex.props(styles.hidden)} />
      <label {...stylex.props(styles.formLabel)}>
        {t(locale, "password.new")}
        <input
          type="password"
          required
          value={newPassword}
          autoComplete="new-password"
          aria-describedby={passwordDescribedBy("login-new", true, issues)}
          aria-invalid={passwordInvalid(issues)}
          onChange={(e) => {
            setNewPassword(e.target.value);
            setMismatch(false);
          }}
        />
      </label>
      <PasswordRules id="login-new" hint={hint} refusals={issues.map((issue) => issueSentence(issue, translate))} />
      <label {...stylex.props(styles.formLabel)}>
        {t(locale, "password.repeat")}
        <input
          type="password"
          required
          value={repeat}
          autoComplete="new-password"
          aria-describedby={mismatch ? "login-repeat-mismatch" : undefined}
          aria-invalid={mismatch ? true : undefined}
          onChange={(e) => {
            setRepeat(e.target.value);
            setMismatch(false);
          }}
        />
      </label>
      {mismatch && (
        <p id="login-repeat-mismatch" role="alert" {...stylex.props(styles.error)}>
          {t(locale, "password.mismatch")}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={loading}>
        {t(locale, "login.change.submit")}
      </button>
      <button type="button" className="btn btn-ghost" onClick={onBack} disabled={loading}>
        {t(locale, "login.change.back")}
      </button>
      {error && <p {...stylex.props(styles.error)}>{error}</p>}
    </form>
  );
}
