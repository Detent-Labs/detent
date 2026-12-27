import { useContext, useRef, useState, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, space } from "form-ui/tokens.stylex";
import type { Plugin } from "workflow-engine/schema";
import type { DraftOf } from "../../draft/types";
import type { ConfigFieldDescriptor } from "../../api/types.js";
import { t, type CatalogKey } from "../../catalog.js";
import { LinesInput } from "./LinesInput.js";
import { DraftContext } from "../../draft/store.js";
import { memoryAt, parsedConfigBase, shownConfig, switchedConfig, type ConfigEdit, type PluginMemory } from "./pluginConfigText.js";

const styles = stylex.create({
  envelope: {
    display: "flex",
    flexDirection: "column",
    gap: space.s3,
    borderWidth: 0,
    margin: 0,
    padding: 0,
    minWidth: 0,
  },
  envelopeLegend: {
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: colors.textMuted,
    padding: 0,
    marginBlockEnd: space.s2,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
    minWidth: 0,
  },
  fieldLabelText: {
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: colors.textMuted,
  },
  modeRow: {
    display: "flex",
    justifyContent: "flex-start",
  },
  pluginField: {
    borderWidth: 0,
    margin: 0,
    padding: 0,
    minWidth: 0,
  },
  // `.plugin-field > legend`: a direct-child selector on a bare `<legend>`.
  pluginFieldLegend: {
    padding: 0,
  },
  pluginFieldOption: {
    display: "flex",
    alignItems: "center",
    gap: space.s1,
  },
});

type DraftPlugin = DraftOf<Plugin>;

interface Props {
  label: ReactNode;
  value: DraftPlugin | undefined;
  onChange: (next: DraftPlugin) => void;
  typePlaceholder?: string;
  /**
   * The registered type names for this position (one slice of GET
   * /registry's three arrays), populating a type picker instead of the
   * free-text input. Omit entirely to keep today's free-text behavior — the
   * custom-field-type position (`FieldCatalogPanel`) has no registry, so it
   * never passes this.
   */
  registryTypes?: string[];
  /** The matching slice of GET /registry's per-type config-schema descriptions, keyed by type. */
  registrySchemas?: Record<string, ConfigFieldDescriptor[]>;
  /**
   * The word one registered type reads as in the picker. The assignment
   * position passes the guided layer's own names, so an author picks "The
   * starter's manager" rather than `org.manager-of-starter`
   * (`studio-guided-vocabulary`). Omit it to print the registry type itself,
   * which is what every other position does.
   */
  typeLabel?: (type: string) => string;
  /**
   * Purpose-built editors for types whose config nests past what the
   * generator covers (a list of objects, for instance), keyed by type.
   * An entry takes precedence over both the generated form and the raw
   * JSON fallback for its type alone; the raw JSON escape hatch stays
   * reachable through the same `showRawJson` switch every other type
   * already uses. See `studio-plugin-config-form`'s "A purpose-built form
   * serves the instance.query data source type".
   */
  customConfigEditors?: Record<
    string,
    (config: Record<string, unknown>, onChange: (next: Record<string, unknown>) => void) => ReactNode
  >;
  /**
   * A first option meaning "no plugin here". While set, the select always
   * draws (never the free-text input), `onChoose` runs on that option, and no
   * config control or Description stands while `type` is empty. Choosing it
   * stores the outgoing config and description under their type first.
   */
  noneOption?: { label: string; onChoose: () => void };
}

/** The select value of the none option. A stored empty type keeps the `""` placeholder. */
const NONE_VALUE = "\u0000none";

/** A catalog sentence with its placeholders filled. The function replacer keeps a `$` in a value literal. */
function fill(key: CatalogKey, values: Record<string, string | number>): string {
  let text: string = t(key);
  for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, () => String(value));
  return text;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The message under one generated config field, or `undefined` when the value holds. */
export function validateField(descriptor: ConfigFieldDescriptor, value: unknown): string | undefined {
  const isEmpty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  if (descriptor.required && isEmpty) return t("plugin.fieldRequired");
  if (isEmpty) return undefined;
  if (descriptor.kind === "string-array" && !Array.isArray(value)) return t("plugin.notAList");
  if (descriptor.kind === "string" && typeof value === "string") {
    if (descriptor.minLength !== undefined && value.length < descriptor.minLength) return fill("plugin.minLength", { n: descriptor.minLength });
    if (descriptor.maxLength !== undefined && value.length > descriptor.maxLength) return fill("plugin.maxLength", { n: descriptor.maxLength });
    if (descriptor.format === "email" && !EMAIL_RE.test(value)) return t("plugin.invalidEmail");
  }
  if (descriptor.kind === "number" && typeof value === "number") {
    if (descriptor.min !== undefined && value < descriptor.min) return fill("plugin.min", { n: descriptor.min });
    if (descriptor.max !== undefined && value > descriptor.max) return fill("plugin.max", { n: descriptor.max });
  }
  if (descriptor.kind === "string-array" && Array.isArray(value)) {
    if (descriptor.minItems !== undefined && value.length < descriptor.minItems) return fill("plugin.minItems", { n: descriptor.minItems });
    if (descriptor.maxItems !== undefined && value.length > descriptor.maxItems) return fill("plugin.maxItems", { n: descriptor.maxItems });
    if (descriptor.format === "email" && value.some((v) => typeof v === "string" && !EMAIL_RE.test(v))) return t("plugin.invalidEmail");
    // The checkbox group below cannot produce a value outside the set, but the
    // raw JSON path can, and an author switches between the two freely.
    if (descriptor.enumValues && value.some((v) => !descriptor.enumValues!.includes(v as string))) {
      return fill("plugin.allowedValues", { values: descriptor.enumValues.join(", ") });
    }
  }
  return undefined;
}

/**
 * An array over a fixed value set (`enumValues`), rendered as a checkbox group.
 * The open-ended array control below is one textarea of newline-separated
 * values, so it has no rows to put a picker in — the whole control gives way.
 *
 * A `<fieldset>`/`<legend>` wraps it rather than the `<label>` every other kind
 * uses: one label cannot name several controls.
 */
function EnumArrayField({
  descriptor,
  value,
  onChange,
}: {
  descriptor: ConfigFieldDescriptor;
  value: unknown;
  onChange: (next: unknown) => void;
}) {
  const options = descriptor.enumValues ?? [];
  const selected = Array.isArray(value) ? (value as string[]) : [];
  const error = validateField(descriptor, value);
  // Committed order follows `enumValues`, never click order, so two authors
  // ticking the same boxes produce the same config and the same definitionHash.
  const toggle = (option: string, on: boolean) =>
    onChange(options.filter((o) => (o === option ? on : selected.includes(o))));
  return (
    <fieldset {...stylex.props(styles.pluginField)}>
      <legend {...stylex.props(styles.pluginFieldLegend)}>{descriptor.key}</legend>
      {options.map((option) => (
        <label key={option} {...stylex.props(styles.pluginFieldOption)}>
          <input type="checkbox" checked={selected.includes(option)} onChange={(e) => toggle(option, e.target.checked)} />
          {option}
        </label>
      ))}
      {error && <span className="error">{error}</span>}
    </fieldset>
  );
}

function GeneratedField({
  descriptor,
  value,
  onChange,
}: {
  descriptor: ConfigFieldDescriptor;
  value: unknown;
  onChange: (next: unknown) => void;
}) {
  if (descriptor.kind === "string-array" && descriptor.enumValues) {
    return <EnumArrayField descriptor={descriptor} value={value} onChange={onChange} />;
  }
  const error = validateField(descriptor, value);
  if (descriptor.kind === "string-array") {
    return <LinesInput label={descriptor.key} value={value} onChange={onChange} error={error} />;
  }
  return (
    <label {...stylex.props(styles.pluginField)}>
      {descriptor.key}
      {descriptor.kind === "string" && (
        <input type="text" value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} />
      )}
      {descriptor.kind === "number" && (
        <input
          type="number"
          value={typeof value === "number" ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
        />
      )}
      {descriptor.kind === "boolean" && <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />}
      {descriptor.kind === "enum" && (
        <select value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)}>
          <option value="" />
          {(descriptor.enumValues ?? []).map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      )}
      {error && <span className="error">{error}</span>}
    </label>
  );
}

/**
 * The `{ type, config }` plugin envelope recurs across the contract: actions,
 * data sources, assignment strategies, and a custom field type. One editor
 * for the shape shared by all of them; the core validates only the envelope
 * (each plugin ships its own JSON Schema, checked at publish, not here).
 *
 * When `registryTypes` is supplied, `type` becomes a picker over that list
 * and, for a type `registrySchemas` describes, `config` becomes a generated
 * form instead of raw JSON — an author can still switch back to JSON for
 * that type. A type with no schema description keeps the raw JSON textarea,
 * exactly as before this capability.
 */
export function PluginEnvelopeEditor({
  label,
  value,
  onChange,
  typePlaceholder,
  registryTypes,
  registrySchemas,
  typeLabel,
  customConfigEditors,
  noneOption,
}: Props) {
  const [edit, setEdit] = useState<ConfigEdit | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const generation = useContext(DraftContext)?.loadGeneration ?? 0;
  const memoryRef = useRef<{ generation: number; held: PluginMemory }>({ generation, held: {} });
  const held = memoryAt(memoryRef.current.held, memoryRef.current.generation, generation);

  const changeType = (nextType: string) => {
    const switched = switchedConfig(held, value, nextType);
    memoryRef.current = { generation, held: switched.memory };
    setEdit(null);
    setShowRawJson(false);
    if (nextType === NONE_VALUE) {
      noneOption?.onChoose();
      return;
    }
    onChange(
      switched.description === undefined
        ? { type: nextType, config: switched.config }
        : { type: nextType, config: switched.config, description: switched.description },
    );
  };
  const { text: configText, error: configError } = shownConfig(edit, value?.config);

  const commitConfig = (text: string) => {
    try {
      const parsed = JSON.parse(text);
      setEdit({ text, base: parsedConfigBase(parsed), error: null });
      onChange({ ...value, type: value?.type ?? "", config: parsed });
    } catch (e) {
      setEdit({ text, base: JSON.stringify(value?.config ?? {}), error: e instanceof Error ? e.message : t("common.invalidJson") });
    }
  };

  const currentType = value?.type ?? "";
  // `core.`-prefixed types are internal, dispatched only by subprocess.ts —
  // never a real authoring choice, and a Zod refinement rejects one in an
  // authored body at publish. Registered on the same Registry regardless
  // (registerSubprocessHandlers), so GET /registry still lists them; the
  // picker just declines to offer them.
  const selectableTypes = registryTypes?.filter((rt) => !rt.startsWith("core."));
  // A stored type can name an `Object.prototype` member, so both reads stay on own keys.
  const descriptorList = registrySchemas && Object.hasOwn(registrySchemas, currentType) ? registrySchemas[currentType] : undefined;
  const customEditor = customConfigEditors && Object.hasOwn(customConfigEditors, currentType) ? customConfigEditors[currentType] : undefined;
  const hasCustomEditor = customEditor !== undefined;
  const useCustomEditor = hasCustomEditor && !showRawJson;
  const useGeneratedForm = !useCustomEditor && descriptorList !== undefined && !showRawJson;

  const setConfigField = (key: string, fieldValue: unknown) => {
    const config = { ...(value?.config as Record<string, unknown> | undefined), [key]: fieldValue };
    onChange({ ...value, type: currentType, config });
  };

  const switchToJson = () => {
    setEdit(null);
    setShowRawJson(true);
  };

  return (
    <fieldset className="plugin-envelope" {...stylex.props(styles.envelope)}>
      <legend {...stylex.props(styles.envelopeLegend)}>{label}</legend>
      <label {...stylex.props(styles.field)}>
        <span {...stylex.props(styles.fieldLabelText)}>{t("plugin.typeCaption")}</span>
        {selectableTypes || noneOption ? (
          <select value={noneOption && value === undefined ? NONE_VALUE : currentType} onChange={(e) => changeType(e.target.value)}>
            {noneOption && <option value={NONE_VALUE}>{noneOption.label}</option>}
            {(!noneOption || (value !== undefined && currentType === "")) && <option value="">{t("plugin.selectType")}</option>}
            {currentType && !(selectableTypes ?? []).includes(currentType) && (
              <option value={currentType}>
                {selectableTypes ? `${currentType} ${t("plugin.unregisteredType")}` : typeLabel ? typeLabel(currentType) : currentType}
              </option>
            )}
            {(selectableTypes ?? []).map((rt) => (
              <option key={rt} value={rt}>
                {typeLabel ? typeLabel(rt) : rt}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            placeholder={typePlaceholder ?? t("plugin.typePlaceholder")}
            value={currentType}
            onChange={(e) => onChange({ ...value, type: e.target.value, config: value?.config ?? {} })}
          />
        )}
      </label>

      {noneOption && currentType === "" ? null : useCustomEditor ? (
        <>
          {customEditor((value?.config as Record<string, unknown> | undefined) ?? {}, (config) => {
            onChange({ ...value, type: currentType, config });
          })}
          <div {...stylex.props(styles.modeRow)}>
            <button type="button" className="btn btn-secondary" onClick={switchToJson}>
              {t("plugin.switchToJson")}
            </button>
          </div>
        </>
      ) : useGeneratedForm ? (
        <>
          {descriptorList.map((descriptor) => (
            <GeneratedField
              key={descriptor.key}
              descriptor={descriptor}
              value={(value?.config as Record<string, unknown> | undefined)?.[descriptor.key]}
              onChange={(fieldValue) => setConfigField(descriptor.key, fieldValue)}
            />
          ))}
          <div {...stylex.props(styles.modeRow)}>
            <button type="button" className="btn btn-secondary" onClick={switchToJson}>
              {t("plugin.switchToJson")}
            </button>
          </div>
        </>
      ) : (
        <>
          <label {...stylex.props(styles.field)}>
            <span {...stylex.props(styles.fieldLabelText)}>{t("plugin.configCaption")}</span>
            <textarea rows={3} value={configText} onChange={(e) => commitConfig(e.target.value)} />
          </label>
          {configError && (
            <p className="error">
              {t("common.configErrorPrefix")} {configError}
            </p>
          )}
          {(descriptorList !== undefined || hasCustomEditor) && (
            <div {...stylex.props(styles.modeRow)}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowRawJson(false)}>
                {t("plugin.switchToForm")}
              </button>
            </div>
          )}
        </>
      )}

      {!(noneOption && currentType === "") && (
        <label {...stylex.props(styles.field)}>
          <span {...stylex.props(styles.fieldLabelText)}>{t("plugin.descriptionCaption")}</span>
          <input
            type="text"
            value={value?.description ?? ""}
            onChange={(e) => onChange({ ...value, type: currentType, config: value?.config ?? {}, description: e.target.value })}
          />
        </label>
      )}
    </fieldset>
  );
}
