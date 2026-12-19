import type { Ref } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import { locateInJsonText, type TextRange } from "../../draft/locateInJsonText";
import type { DraftTextIssue } from "../draftJsonLogic";

// The floor is 12 rows: `field-sizing: content` ignores `rows`. The cap keeps the
// list's head, the input and Apply in one phone viewport; 20rem stands for the
// header stack above the input.
const FLOOR = `calc(12lh + 2 * ${space.s2})`;

const styles = stylex.create({
  label: {
    display: "block",
  },
  input: {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    marginTop: space.s1,
    fontFamily: fonts.mono,
    fontSize: "0.85rem",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    padding: space.s2,
    backgroundColor: colors.surface,
    resize: "vertical",
    fieldSizing: "content",
    minHeight: FLOOR,
    maxHeight: `max(${FLOOR}, calc(100dvh - 20rem))`,
  },
});

interface Props {
  /** The textarea's id, kept as given. */
  id?: string;
  /** The label's text. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The textarea, so a path press can focus it and set the selection. */
  inputRef?: Ref<HTMLTextAreaElement>;
  /** While issues stand: sets `aria-invalid`. */
  invalid?: boolean;
  /** The id of the issue list the input answers to. */
  describedBy?: string;
}

/** A labelled monospace textarea that grows with its text between a 12-row floor and a viewport cap. */
export function DraftTextInput({ id, label, value, onChange, inputRef, invalid, describedBy }: Props) {
  return (
    <label {...stylex.props(styles.label)}>
      {label}
      <textarea
        id={id}
        ref={inputRef}
        {...stylex.props(styles.input)}
        rows={12}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={invalid ? describedBy : undefined}
      />
    </label>
  );
}

/** Focus `input`, select `range` and scroll it to the middle of the view. Each engine scrolls a
 * textarea its own way after `setSelectionRange`, so the scroll is set here. */
export function selectInInput(input: HTMLTextAreaElement, text: string, range: TextRange | undefined): void {
  input.focus();
  if (range === undefined) return;
  input.setSelectionRange(range.start, range.end);
  const style = getComputedStyle(input);
  const lineHeight = parseFloat(style.lineHeight) || (parseFloat(style.fontSize) || 14) * 1.2;
  const line = text.slice(0, range.start).split("\n").length - 1;
  input.scrollTop = Math.max(0, line * lineHeight - input.clientHeight / 2);
}

/** The text range a press on `issue` selects: a `json` issue's one character, else the path's place. */
export function issueRange(text: string, issue: DraftTextIssue): TextRange | undefined {
  if (issue.kind === "json") {
    return issue.position === undefined ? undefined : { start: issue.position.offset, end: issue.position.offset + 1 };
  }
  return locateInJsonText(text, issue.segments);
}
