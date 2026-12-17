import { useEffect, useRef, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import { ErrorBanner } from "../../../shell/ErrorBanner.js";
import type { UiLocale } from "../../../i18n/locale.js";
import type { PasswordPolicyRecord } from "../api/types.js";
import { t, tFill, type CatalogKey } from "../catalog.js";
import {
  BOUNDS,
  DEFAULT_POLICY,
  rangeMessage,
  restoreDefaults,
  statusLine,
  viewState,
  type NumberField,
  type PolicyDraft,
  type RangeError,
} from "./passwordPolicyLogic.js";

const styles = stylex.create({
  form: {
    display: "flex",
    flexDirection: "column",
    gap: space.s3,
    maxWidth: "34rem",
    paddingTop: space.s3,
  },
  status: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
    maxWidth: "34rem",
    paddingTop: space.s3,
    color: colors.textMuted,
    fontSize: 14,
    outline: "none",
  },
  statusSaved: {
    margin: 0,
    color: colors.text,
  },
  statusText: {
    margin: 0,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
    borderWidth: 0,
    margin: 0,
    padding: 0,
  },
  label: {
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: colors.textMuted,
  },
  legend: {
    paddingInline: 0,
  },
  number: {
    width: "8rem",
    fontSize: 14,
    padding: space.s2,
    color: colors.text,
  },
  hint: {
    margin: 0,
    fontSize: 12,
    color: colors.textMuted,
  },
  errors: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.refusal,
  },
  checkRow: {
    display: "flex",
    alignItems: "baseline",
    gap: space.s2,
    fontSize: 14,
  },
  checkbox: {
    accentColor: colors.accent,
    borderWidth: 0,
  },
  group: {
    display: "flex",
    flexDirection: "column",
    gap: space.s3,
    borderWidth: 0,
    margin: 0,
    padding: 0,
  },
  expiry: {
    display: "flex",
    flexDirection: "column",
    gap: space.s2,
  },
  indent: {
    paddingInlineStart: space.s4,
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
  },
  note: {
    margin: 0,
    fontSize: 12,
    color: colors.textMuted,
  },
  actions: {
    display: "flex",
    gap: space.s2,
    paddingTop: space.s3,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
  },
});

interface Props {
  locale: UiLocale;
  record: PasswordPolicyRecord | undefined;
  draft: PolicyDraft | undefined;
  loading: boolean;
  loadError: string | undefined;
  saveError: string | undefined;
  rangeErrors: RangeError[];
  saving: boolean;
  justSaved: boolean;
  onEdit: (draft: PolicyDraft) => void;
  onSave: () => void;
  onRetry: () => void;
}

const HINT_KEY: Record<NumberField, CatalogKey> = {
  minLength: "policy.minLengthHint",
  requiredClasses: "policy.requiredClassesHint",
  historyCount: "policy.historyCountHint",
  expiryDays: "policy.expiryDaysHint",
};

const DEFAULT_OF: Record<NumberField, number | string> = {
  minLength: DEFAULT_POLICY.minLength,
  requiredClasses: DEFAULT_POLICY.requiredClasses,
  historyCount: DEFAULT_POLICY.historyCount,
  expiryDays: "",
};

/** The Password policy view's body: the form, its status line and its two actions. */
export function PasswordPolicyView({ locale, record, draft, loading, loadError, saveError, rangeErrors, saving, justSaved, onEdit, onSave, onRetry }: Props) {
  const statusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (justSaved) statusRef.current?.focus();
  }, [justSaved]);

  const state = viewState(loadError, record !== undefined && draft !== undefined);
  if (state === "failed" && loadError) return <ErrorBanner error={loadError} locale={locale} onRetry={onRetry} retryDisabled={loading} />;
  if (!record || !draft) return <p {...stylex.props(styles.note)}>{t(locale, "common.loading")}</p>;

  const set = (patch: Partial<PolicyDraft>) => onEdit({ ...draft, ...patch });
  const errorFor = (field: NumberField) => rangeErrors.find((e) => e.field === field);

  const numberField = (field: NumberField, labelKey: CatalogKey, disabled = false): ReactNode => {
    const { min, max } = BOUNDS[field];
    const error = errorFor(field);
    const hintId = `policy-${field}-hint`;
    const errorId = `policy-${field}-error`;
    return (
      <div {...stylex.props(styles.field)}>
        <label htmlFor={`policy-${field}`} {...stylex.props(styles.label)}>
          {t(locale, labelKey)}
        </label>
        <input
          id={`policy-${field}`}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          {...stylex.props(styles.number)}
          value={draft[field]}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          onChange={(e) => set({ [field]: e.target.value })}
        />
        <p id={hintId} {...stylex.props(styles.hint)}>
          {tFill(locale, HINT_KEY[field], { min, max, default: DEFAULT_OF[field] })}
        </p>
        {error && (
          <ul id={errorId} {...stylex.props(styles.errors)}>
            <li>{rangeMessage(locale, error)}</li>
          </ul>
        )}
      </div>
    );
  };

  const checkbox = (id: string, checked: boolean, labelKey: CatalogKey, hintKey: CatalogKey | undefined, onChange: (v: boolean) => void): ReactNode => (
    <div {...stylex.props(styles.field)}>
      <label {...stylex.props(styles.checkRow)}>
        <input
          id={id}
          type="checkbox"
          {...stylex.props(styles.checkbox)}
          checked={checked}
          aria-describedby={hintKey ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>{t(locale, labelKey)}</span>
      </label>
      {hintKey && (
        <p id={`${id}-hint`} {...stylex.props(styles.hint)}>
          {t(locale, hintKey)}
        </p>
      )}
    </div>
  );

  return (
    <>
      {state === "form-with-banner" && loadError && <ErrorBanner error={loadError} locale={locale} onRetry={onRetry} retryDisabled={loading} />}
      <div ref={statusRef} tabIndex={-1} {...stylex.props(styles.status)}>
        {justSaved && (
          <p role="status" {...stylex.props(styles.statusSaved)}>
            {t(locale, "policy.saved")}
          </p>
        )}
        <p {...stylex.props(styles.statusText)}>{statusLine(record, locale)}</p>
      </div>
      <form
        {...stylex.props(styles.form)}
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        {numberField("minLength", "policy.minLength")}
        {numberField("requiredClasses", "policy.requiredClasses")}
        {numberField("historyCount", "policy.historyCount")}
        <fieldset {...stylex.props(styles.group)}>
          <legend {...stylex.props(styles.label, styles.legend)}>{t(locale, "policy.rulesLabel")}</legend>
          {checkbox("policy-blockCommon", draft.blockCommon, "policy.blockCommon", "policy.blockCommonHint", (v) => set({ blockCommon: v }))}
          {checkbox("policy-blockName", draft.blockName, "policy.blockName", "policy.blockNameHint", (v) => set({ blockName: v }))}
          <div {...stylex.props(styles.expiry)}>
            {checkbox("policy-expires", draft.expires, "policy.expires", undefined, (v) => set({ expires: v }))}
            <div {...stylex.props(styles.indent)}>{numberField("expiryDays", "policy.expiryDays", !draft.expires)}</div>
            <p {...stylex.props(styles.note)}>{t(locale, "policy.expiryNote")}</p>
          </div>
        </fieldset>
        {saveError && <ErrorBanner error={saveError} locale={locale} />}
        <div {...stylex.props(styles.actions)}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {t(locale, "policy.save")}
          </button>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => onEdit(restoreDefaults())}>
            {t(locale, "policy.restore")}
          </button>
        </div>
      </form>
    </>
  );
}
