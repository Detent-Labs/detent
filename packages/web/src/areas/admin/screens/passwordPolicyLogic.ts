import type { PasswordPolicyRecord } from "../api/types.js";
import type { PasswordIssue, PasswordRulesView } from "../../../api/types.js";
import { AdminClientError } from "../api/client.js";
import type { UiLocale } from "../../../i18n/locale.js";
import { t, tFill, type CatalogKey } from "../catalog.js";
import type { PasswordSentenceKey, Translate } from "../../../shell/passwordSentences.js";

/**
 * The admin catalog key behind each sentence the shared builders ask for. These
 * literals are also the admin-scope readers `test/i18n-catalog-readers.test.ts` needs.
 */
const SENTENCE_KEYS: Record<PasswordSentenceKey, CatalogKey> = {
  "hint.minLength": "hint.minLength",
  "hint.classes": "hint.classes",
  "hint.common": "hint.common",
  "hint.containsName": "hint.containsName",
  "hint.history": "hint.history",
  "hint.historyOne": "hint.historyOne",
  "refusal.minLength": "refusal.minLength",
  "refusal.maxLength": "refusal.maxLength",
  "refusal.classes": "refusal.classes",
  "refusal.common": "refusal.common",
  "refusal.containsName": "refusal.containsName",
  "refusal.sameAsCurrent": "refusal.sameAsCurrent",
  "refusal.history": "refusal.history",
  "refusal.historyOne": "refusal.historyOne",
};

/** The admin catalog as the shared password-sentence builders read it. */
export const adminTranslate =
  (locale: UiLocale): Translate =>
  (key, vars) =>
    vars ? tFill(locale, SENTENCE_KEYS[key], vars) : t(locale, SENTENCE_KEYS[key]);

/** NIST SP 800-63B defaults. Mirrors `DEFAULT_PASSWORD_POLICY` in `src/auth/password-policy.ts`. */
export const DEFAULT_POLICY: PasswordRulesView = {
  minLength: 15,
  requiredClasses: 0,
  historyCount: 0,
  blockCommon: true,
  blockName: true,
  expiryDays: null,
};

/** The server's bounds. The view checks them before it sends; the server stays the enforcement. */
export const BOUNDS = {
  minLength: { min: 8, max: 64 },
  requiredClasses: { min: 0, max: 4 },
  historyCount: { min: 0, max: 24 },
  expiryDays: { min: 1, max: 3650 },
} as const;

export type NumberField = keyof typeof BOUNDS;

/** What the controls hold: number inputs keep their text so a half-typed value survives. */
export interface PolicyDraft {
  minLength: string;
  requiredClasses: string;
  historyCount: string;
  blockCommon: boolean;
  blockName: boolean;
  expires: boolean;
  expiryDays: string;
}

/** The days input shows this while expiry is off, so a later check starts from a sensible number. */
const DEFAULT_EXPIRY_DAYS = "365";

export function draftFromSettings(p: PasswordRulesView): PolicyDraft {
  return {
    minLength: String(p.minLength),
    requiredClasses: String(p.requiredClasses),
    historyCount: String(p.historyCount),
    blockCommon: p.blockCommon,
    blockName: p.blockName,
    expires: p.expiryDays !== null,
    expiryDays: p.expiryDays === null ? DEFAULT_EXPIRY_DAYS : String(p.expiryDays),
  };
}

/** Restore defaults fills the controls and stores nothing; Save does that. */
export function restoreDefaults(): PolicyDraft {
  return draftFromSettings(DEFAULT_POLICY);
}

/** An unchecked expiry ignores its days text, so retyping it there is no change. */
function normalized(d: PolicyDraft): PolicyDraft {
  return d.expires ? d : { ...d, expiryDays: "" };
}

/** Whether the controls differ from what the server stores. */
export function isDirty(draft: PolicyDraft, stored: PasswordRulesView): boolean {
  const a = normalized(draft);
  const b = normalized(draftFromSettings(stored));
  return (Object.keys(a) as (keyof PolicyDraft)[]).some((k) => a[k] !== b[k]);
}

/** A switch off the view asks only when the controls hold input the server does not. */
export function shouldAskBeforeLeaving(draft: PolicyDraft | undefined, stored: PasswordRulesView | undefined): boolean {
  return draft !== undefined && stored !== undefined && isDirty(draft, stored);
}

/**
 * The draft after the stored policy changed under it. A refetch never replaces
 * unsaved input: a dirty draft stays, a clean one follows the new policy.
 */
export function reconcileDraft(draft: PolicyDraft | undefined, previous: PasswordRulesView | undefined, next: PasswordRulesView): PolicyDraft {
  if (draft !== undefined && previous !== undefined && isDirty(draft, previous)) return draft;
  return draftFromSettings(next);
}

/** A fetch that began before a save resolves with the pre-save policy, so its result is dropped. */
export function shouldApplyFetch(generationAtStart: number, generationNow: number): boolean {
  return generationAtStart === generationNow;
}

/**
 * The draft once a save resolved: input typed while the request was in flight
 * stays; an untouched draft follows the record the server now holds.
 */
export function draftAfterSave(sent: PolicyDraft, current: PolicyDraft | undefined, saved: PasswordRulesView): PolicyDraft {
  if (current !== undefined && (Object.keys(sent) as (keyof PolicyDraft)[]).some((k) => sent[k] !== current[k])) return current;
  return draftFromSettings(saved);
}

export type ViewState = "failed" | "loading" | "form" | "form-with-banner";

/** A failed load replaces the view only while no record exists; with a record, the form and its unsaved input stay under a banner. */
export function viewState(loadError: string | undefined, hasRecord: boolean): ViewState {
  if (!hasRecord) return loadError ? "failed" : "loading";
  return loadError ? "form-with-banner" : "form";
}

export interface RangeError {
  field: NumberField;
  min: number;
  max: number;
}

function wholeNumber(text: string): number | undefined {
  return /^\s*\d+\s*$/.test(text) ? Number(text) : undefined;
}

export type DraftCheck = { ok: true; policy: PasswordRulesView } | { ok: false; errors: RangeError[] };

/** The bounds check that runs before a save sends anything. */
export function checkDraft(draft: PolicyDraft): DraftCheck {
  const errors: RangeError[] = [];
  const read = (field: NumberField, text: string): number => {
    const { min, max } = BOUNDS[field];
    const n = wholeNumber(text);
    if (n === undefined || n < min || n > max) {
      errors.push({ field, min, max });
      return min;
    }
    return n;
  };
  const minLength = read("minLength", draft.minLength);
  const requiredClasses = read("requiredClasses", draft.requiredClasses);
  const historyCount = read("historyCount", draft.historyCount);
  const expiryDays = draft.expires ? read("expiryDays", draft.expiryDays) : null;
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, policy: { minLength, requiredClasses, historyCount, blockCommon: draft.blockCommon, blockName: draft.blockName, expiryDays } };
}

export function rangeMessage(locale: UiLocale, error: RangeError): string {
  return tFill(locale, "policy.errRange", { min: error.min, max: error.max });
}

export type SaveResult = { ok: true; record: PasswordPolicyRecord } | { ok: false; kind: "range"; errors: RangeError[] } | { ok: false; kind: "refused"; error: unknown };

/**
 * Checks the bounds, then sends. A refusal returns no record, so the caller keeps
 * its draft and its stored policy as they were; a success returns the record the
 * server now holds, which replaces the screen's one shared policy.
 */
export async function savePolicy(draft: PolicyDraft, put: (policy: PasswordRulesView) => Promise<PasswordPolicyRecord>): Promise<SaveResult> {
  const check = checkDraft(draft);
  if (!check.ok) return { ok: false, kind: "range", errors: check.errors };
  try {
    return { ok: true, record: await put(check.policy) };
  } catch (error) {
    return { ok: false, kind: "refused", error };
  }
}

/** The status line above the form: the defaults, or who saved and when. */
export function statusLine(record: PasswordPolicyRecord, locale: UiLocale): string {
  if (record.isDefault || record.updatedAt === null) return t(locale, "policy.defaultsApply");
  const name = record.updatedByName ?? record.updatedBy ?? "";
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(record.updatedAt));
  return tFill(locale, "policy.savedBy", { name, date: when });
}

/** The issues of a password refusal, or undefined for any other failure, including a refusal with no issue this client can state. */
export function passwordIssuesOf(err: unknown): PasswordIssue[] | undefined {
  if (!(err instanceof AdminClientError) || err.error.type !== "password-policy") return undefined;
  return err.error.issues.length > 0 ? err.error.issues : undefined;
}
