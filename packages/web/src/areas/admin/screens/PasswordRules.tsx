import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import type { PasswordIssue } from "../../../api/types.js";
import type { UiLocale } from "../../../i18n/locale.js";
import type { PasswordPolicySettings } from "../api/types.js";
import { hintSentences, issueSentence } from "./passwordPolicyLogic.js";

const styles = stylex.create({
  hint: {
    margin: 0,
    fontSize: 12,
    color: colors.textMuted,
    maxWidth: "34rem",
  },
  issues: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
    margin: 0,
    padding: 0,
    listStyle: "none",
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.refusal,
  },
});

/** The ids a password input names in `aria-describedby`: its hint, plus the refusal list while one stands. */
export function passwordDescribedBy(id: string, hasHint: boolean, issues: readonly PasswordIssue[]): string | undefined {
  const ids = [hasHint ? `${id}-hint` : "", issues.length > 0 ? `${id}-issues` : ""].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** `aria-invalid` for a password input: true while a refusal list stands, absent otherwise. */
export function passwordInvalid(issues: readonly PasswordIssue[]): true | undefined {
  return issues.length > 0 ? true : undefined;
}

interface Props {
  /** A stable id stem, unique per password input on the screen. */
  id: string;
  locale: UiLocale;
  /** The effective policy; undefined while it is unread or failed to load, which prints no hint. */
  policy: PasswordPolicySettings | undefined;
  issues: readonly PasswordIssue[];
}

/**
 * The rules under a password input and each rule a refused write broke. Both
 * are siblings of the input's label, never inside it (`DESIGN.md`, Inputs /
 * Fields). The input points at both through `aria-describedby`.
 */
export function PasswordRules({ id, locale, policy, issues }: Props) {
  return (
    <>
      {policy && (
        <p id={`${id}-hint`} {...stylex.props(styles.hint)}>
          {hintSentences(policy, locale).join(" ")}
        </p>
      )}
      {issues.length > 0 && (
        <ul id={`${id}-issues`} role="alert" {...stylex.props(styles.issues)}>
          {issues.map((issue) => (
            <li key={issue.rule}>{issueSentence(issue, locale)}</li>
          ))}
        </ul>
      )}
    </>
  );
}
