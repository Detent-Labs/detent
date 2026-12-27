import type { CSSProperties } from "react";
import * as stylex from "@stylexjs/stylex";
import { useDraft } from "../../draft/store";
import { mergeLocalizedTextEntry, type DraftLocalizedText } from "../../draft/localized-text";

const styles = stylex.create({
  textarea: { resize: "vertical" },
});

interface Props {
  value: DraftLocalizedText;
  onChange: (next: DraftLocalizedText) => void;
  placeholder?: string;
  disabled?: boolean;
  /** A caller's own compiled style, spread from `stylex.props(...)`.
   * `panels/ProcessHeaderBar.tsx` is the only caller that needs one: its
   * process-label mount reads as heading text until focused, a look no
   * other mount site shares. Every other caller omits this and gets the
   * platform default, unchanged. */
  className?: string;
  style?: CSSProperties;
  /** Lets a caller put focus on this input from elsewhere, e.g. `fieldCatalogLogic.ts`'s
   * `fieldLabelInputId`, which `FieldEditor`'s label input carries so the tab
   * can focus a new field's label after an add. Every other caller omits it. */
  id?: string;
  /** The input's accessible name, for a site with no visible `<label>`
   * around it: the form editor's card name input and the header bar's name
   * input. Every other caller omits it. */
  ariaLabel?: string;
  /** Passed through to the `<input>`. The form editor's card name input sets
   * "off", since a browser's saved entries name no field. Every other caller
   * omits it. */
  autoComplete?: string;
  /** Passed through to the `<input>` while a check stands against it. */
  ariaInvalid?: boolean;
  /** Passed through to the `<input>`: the id of the element holding that check's sentence. */
  ariaDescribedBy?: string;
  /** Renders a `<textarea>` instead of `<input type="text">` for longer prose such as step descriptions. */
  multiline?: boolean;
  /** Row count when `multiline` is true (defaults to 2). */
  rows?: number;
}

/** Edits one locale entry of a LocalizedText value at a time, bound to the
 * Draft's current content locale — independent of the app's own
 * UI-chrome locale. Writes only the
 * current locale's key, leaving every other locale entry untouched. */
export function LocalizedTextInput({ value, onChange, placeholder, disabled, className, style, id, ariaLabel, autoComplete, ariaInvalid, ariaDescribedBy, multiline, rows }: Props) {
  const { contentLocale } = useDraft();

  if (multiline) {
    const own = stylex.props(styles.textarea);
    return (
      <textarea
        id={id}
        rows={rows ?? 2}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        placeholder={placeholder}
        disabled={disabled}
        className={className ? `${own.className} ${className}` : own.className}
        style={{ ...own.style, ...style }}
        value={value?.[contentLocale] ?? ""}
        onChange={(e) => onChange(mergeLocalizedTextEntry(value, contentLocale, e.target.value))}
      />
    );
  }

  return (
    <input
      type="text"
      id={id}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      autoComplete={autoComplete}
      placeholder={placeholder}
      disabled={disabled}
      className={className}
      style={style}
      value={value?.[contentLocale] ?? ""}
      onChange={(e) => onChange(mergeLocalizedTextEntry(value, contentLocale, e.target.value))}
    />
  );
}
