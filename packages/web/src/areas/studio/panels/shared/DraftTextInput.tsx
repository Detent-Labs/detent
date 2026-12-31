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
    // DESIGN.md's body line-height role, so `12lh` and the scroll read a defined pitch.
    lineHeight: 1.5,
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

const MIRRORED = [
  "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariantLigatures", "letterSpacing", "wordSpacing",
  "lineHeight", "tabSize", "textTransform", "textIndent", "wordBreak", "overflowWrap", "whiteSpace",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
] as const;

/** The pixel offset, inside the textarea's scrolled content, of the line holding `offset`.
 * A hidden copy of the textarea's box lays out `text.slice(0, offset)` the way the textarea
 * does, soft wraps included. */
function contentTop(input: HTMLTextAreaElement, text: string, offset: number, getStyle: StyleReader): number {
  const doc = input.ownerDocument;
  const style = getStyle(input);
  const mirror = doc.createElement("div");
  for (const prop of MIRRORED) mirror.style[prop] = style[prop];
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.boxSizing = "border-box";
  mirror.style.width = `${input.clientWidth}px`;
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.top = "0";
  mirror.style.left = "-9999px";
  mirror.style.border = "0";
  mirror.textContent = text.slice(0, offset);
  const marker = doc.createElement("span");
  marker.textContent = text.charAt(offset) === "\n" || offset >= text.length ? "\u200b" : text.charAt(offset);
  mirror.appendChild(marker);
  doc.body.appendChild(mirror);
  const top = marker.offsetTop;
  mirror.remove();
  return top;
}

/** Reads an element's computed style. */
export type StyleReader = (el: HTMLElement) => CSSStyleDeclaration;

/** Focus `input`, select `range` and scroll it to the middle of the view. Each engine scrolls a
 * textarea its own way after `setSelectionRange`, so the scroll is set here from a measured position. */
export function selectInInput(
  input: HTMLTextAreaElement,
  text: string,
  range: TextRange | undefined,
  getStyle: StyleReader = (el) => getComputedStyle(el),
): void {
  input.focus();
  if (range === undefined) return;
  input.setSelectionRange(range.start, range.end);
  input.scrollTop = Math.max(0, contentTop(input, text, range.start, getStyle) - input.clientHeight / 2);
}

/** The text range a press on `issue` selects: a `json` issue's one character (clamped to the last character at EOF), else the path's place. */
export function issueRange(text: string, issue: DraftTextIssue): TextRange | undefined {
  if (issue.kind === "json") {
    if (issue.position === undefined) return undefined;
    if (issue.position.offset >= text.length) {
      return text.length > 0 ? { start: text.length - 1, end: text.length } : { start: 0, end: 0 };
    }
    return { start: issue.position.offset, end: issue.position.offset + 1 };
  }
  return locateInJsonText(text, issue.segments);
}
