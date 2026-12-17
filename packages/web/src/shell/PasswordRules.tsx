import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import type { PasswordIssue } from "../api/types.js";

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
  /** The effective rules as sentences; undefined while they are unread or failed to load, which prints no hint. */
  hint: readonly string[] | undefined;
  /** One sentence per broken rule, in the order the server listed them. */
  refusals: readonly string[];
}

/**
 * The rules under a password input and each rule a refused write broke. Both
 * are siblings of the input's label, never inside it (`DESIGN.md`, Inputs /
 * Fields). The input points at both through `aria-describedby`. The caller
 * words both from its own catalog.
 */
export function PasswordRules({ id, hint, refusals }: Props) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} {...stylex.props(styles.hint)}>
          {hint.join(" ")}
        </p>
      )}
      {refusals.length > 0 && (
        <ul id={`${id}-issues`} role="alert" {...stylex.props(styles.issues)}>
          {refusals.map((sentence, i) => (
            <li key={i}>{sentence}</li>
          ))}
        </ul>
      )}
    </>
  );
}
