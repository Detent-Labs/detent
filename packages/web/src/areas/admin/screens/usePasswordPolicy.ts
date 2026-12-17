import { useCallback, useEffect, useRef, useState } from "react";
import { getPasswordPolicy, putPasswordPolicy } from "../api/client.js";
import type { PasswordPolicyRecord } from "../api/types.js";
import { describeCaughtError } from "../errors.js";
import { is401 } from "../../../shell/useFail.js";
import type { UiLocale } from "../../../i18n/locale.js";
import { draftAfterSave, draftFromSettings, reconcileDraft, savePolicy, shouldApplyFetch, shouldAskBeforeLeaving, type PolicyDraft, type RangeError } from "./passwordPolicyLogic.js";

/**
 * The Users screen's one password policy state, shared by both views. A
 * successful save replaces `record`, so the Accounts view's hints follow at
 * once; a refetch replaces the draft only while it holds no unsaved input.
 */
export function usePasswordPolicy(token: string, locale: UiLocale, reloadToken: number, onUnauthorized: () => void) {
  const [record, setRecord] = useState<PasswordPolicyRecord | undefined>(undefined);
  const recordRef = useRef<PasswordPolicyRecord | undefined>(undefined);
  const [draft, setDraft] = useState<PolicyDraft | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const [rangeErrors, setRangeErrors] = useState<RangeError[]>([]);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const draftRef = useRef<PolicyDraft | undefined>(undefined);
  draftRef.current = draft;
  /** Bumped by every successful save; a fetch that began before one is stale. */
  const saveGenerationRef = useRef(0);
  const unauthorizedRef = useRef(onUnauthorized);
  unauthorizedRef.current = onUnauthorized;

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError(undefined);
    const startedAt = saveGenerationRef.current;
    getPasswordPolicy(token)
      .then((next) => {
        if (!current || !shouldApplyFetch(startedAt, saveGenerationRef.current)) return;
        const previous = recordRef.current;
        recordRef.current = next;
        setRecord(next);
        setDraft((d) => reconcileDraft(d, previous, next));
      })
      .catch((err) => {
        if (!current) return;
        if (is401(err)) unauthorizedRef.current();
        else setLoadError(describeCaughtError(err, locale));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [token, locale, reloadToken]);

  const edit = useCallback((next: PolicyDraft) => {
    setDraft(next);
    setJustSaved(false);
    setRangeErrors([]);
  }, []);

  const save = useCallback(async () => {
    if (!draft) return;
    setSaveError(undefined);
    setJustSaved(false);
    setSaving(true);
    const result = await savePolicy(draft, (policy) => putPasswordPolicy(policy, token));
    setSaving(false);
    if (result.ok) {
      saveGenerationRef.current += 1;
      recordRef.current = result.record;
      setRecord(result.record);
      setDraft(draftAfterSave(draft, draftRef.current, result.record));
      setRangeErrors([]);
      setJustSaved(true);
    } else if (result.kind === "range") {
      setRangeErrors(result.errors);
    } else if (is401(result.error)) {
      unauthorizedRef.current();
    } else {
      setSaveError(describeCaughtError(result.error, locale));
    }
  }, [draft, token, locale]);

  /** Drops unsaved input and every message about it; the view's next open starts from the stored policy. */
  const discard = useCallback(() => {
    if (recordRef.current) setDraft(draftFromSettings(recordRef.current));
    setSaveError(undefined);
    setRangeErrors([]);
    setJustSaved(false);
  }, []);

  return {
    record,
    draft,
    loading,
    loadError,
    saveError,
    rangeErrors,
    saving,
    justSaved,
    edit,
    save,
    discard,
    hasUnsavedInput: shouldAskBeforeLeaving(draft, record),
  };
}
