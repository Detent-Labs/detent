/**
 * Draft shape check, shared by the server's `saveDraft` and the studio's
 * Apply and load paths. It is deliberately looser than the definition contract
 * and states no business rule. Its job is to stop a malformed body from
 * crashing the studio with a property access on `undefined` or an object where
 * React expects text: a container of the wrong type, `null` included, a string
 * leaf that is no string, or a `LocalizedText` value that is no string, at any
 * depth. A key may be absent, since a draft is a deep partial. Real validation
 * parses through `authoredProcessBody`.
 */
export type DraftShapeKind = "array" | "object" | "string" | "localized-text" | "unknown-field" | "root";

export interface DraftShapeIssue {
  path: string;
  /** The path as keys and indexes. A key holding a dot stays one segment. */
  segments: (string | number)[];
  /** The type the place needs, or `unknown-field` or `root`. */
  kind: DraftShapeKind;
  /** What is wrong. It never repeats `path`. */
  message: string;
}

/**
 * The containers, string leaves and `LocalizedText` sites of a body, top level
 * included. An `objects` entry names a key that holds a plain object, and its
 * value describes that object's own keys. An `arrays` entry names a key that
 * holds an array. A `Shape` value says every element is a plain object with
 * those children, and `"strings"` says every element is a string. A `strings`
 * list names keys that hold a string. A `localized` list names keys that hold a
 * `LocalizedText`, a plain object whose every value is a string.
 *
 * ponytail: the table reads no number or boolean leaf, no leaf below a union
 * whose members are not all objects, and no record but `LocalizedText`. React
 * prints a number and drops a boolean, and a plugin `config` or a mapping holds
 * free-form values. An object under such a key still passes. Upgrade by adding
 * a row kind to `Shape`, then rows to `DRAFT_SHAPE`.
 */
export type Shape = {
  objects?: Record<string, Shape>;
  arrays?: Record<string, Shape | "strings">;
  strings?: string[];
  localized?: string[];
};

const NONE: Shape = {};

const EXPRESSION: Shape = { strings: ["lang", "src"] };

const ACTION: Shape = {
  strings: ["type", "description", "id", "execution", "timeout"],
  objects: { config: NONE, output: NONE, retry: { strings: ["backoff", "baseDelay"] } },
};

const VALIDATION: Shape = { strings: ["pattern"], objects: { rule: EXPRESSION } };

const FIELD: Shape = {
  strings: ["id", "key", "format", "control", "dataSource"],
  localized: ["label", "description"],
  objects: { columnMapping: NONE, validation: VALIDATION },
  arrays: {
    options: { strings: ["value"], localized: ["label"], objects: { attributes: NONE } },
    // A group field holds fields, so the check reads a nested group at any depth.
    get fields() {
      return FIELD;
    },
  },
};

const STEP: Shape = {
  strings: ["id", "key", "type", "outcome"],
  localized: ["label", "description"],
  objects: {
    subprocess: {
      strings: ["processId", "versionBinding", "contractRef"],
      objects: { inputMapping: NONE, outputMapping: NONE },
    },
    view: {
      arrays: {
        // A view entry is a note or a field reference, read as the merge of both.
        fields: { strings: ["kind", "group", "tab", "ref", "validationMode"], localized: ["text"], objects: { validation: VALIDATION } },
        tabs: { strings: ["key"], localized: ["label"] },
      },
    },
    assignment: { objects: { strategy: { strings: ["type", "description"], objects: { config: NONE } } } },
    collaboration: NONE,
  },
  arrays: {
    onEntry: ACTION,
    onExit: ACTION,
    onCancel: ACTION,
    timers: {
      strings: ["id", "description", "duration"],
      objects: { deadline: EXPRESSION, onFire: { strings: ["targetPath"], arrays: { actions: ACTION } } },
    },
    paths: {
      strings: ["id", "key", "label", "description", "to", "trigger"],
      objects: { guard: EXPRESSION },
      arrays: { onPath: ACTION },
    },
  },
};

/** The root of every body. A schema-walking test ties it to `processBody`. */
export const DRAFT_SHAPE: Shape = {
  strings: ["key", "baseLocale"],
  localized: ["label", "description"],
  objects: {
    contract: { arrays: { inputFields: "strings", outputFields: "strings", outcomes: "strings" } },
    collaboration: NONE,
    workflow: { strings: ["initialStep"], arrays: { steps: STEP } },
  },
  arrays: {
    fields: FIELD,
    dataSources: { strings: ["type", "description", "id", "key"], objects: { config: NONE } },
    allowedGroups: "strings",
  },
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The full top-level key set of AuthoredProcessBody (definition.ts's `processBody`). */
export const KNOWN_KEYS = new Set([
  "key",
  "label",
  "description",
  "baseLocale",
  "contract",
  "fields",
  "dataSources",
  "allowedGroups",
  "collaboration",
  "workflow",
  "cancellable",
]);

/** Visits only a key that exists and is not `undefined`, and descends only after its type check passed. */
function walkShape(value: Record<string, unknown>, shape: Shape, base: (string | number)[], issues: DraftShapeIssue[]): void {
  const push = (segments: (string | number)[], kind: DraftShapeKind, message: string) =>
    issues.push({ path: pathOf(segments), segments, kind, message });

  for (const key of shape.strings ?? []) {
    const found = value[key];
    if (found !== undefined && typeof found !== "string") push([...base, key], "string", "must be a string if present");
  }

  for (const key of shape.localized ?? []) {
    const found = value[key];
    if (found === undefined) continue;
    const at = [...base, key];
    if (!isPlainObject(found)) {
      push(at, "localized-text", "must be an object if present");
      continue;
    }
    for (const [locale, text] of Object.entries(found)) {
      if (text !== undefined && typeof text !== "string") push([...at, locale], "string", "must be a string");
    }
  }

  for (const [key, child] of Object.entries(shape.objects ?? {})) {
    const found = value[key];
    if (found === undefined) continue;
    const at = [...base, key];
    if (!isPlainObject(found)) push(at, "object", "must be an object if present");
    else walkShape(found, child, at, issues);
  }

  for (const [key, element] of Object.entries(shape.arrays ?? {})) {
    const found = value[key];
    if (found === undefined) continue;
    const at = [...base, key];
    if (!Array.isArray(found)) {
      push(at, "array", "must be an array if present");
      continue;
    }
    found.forEach((item, index) => {
      const itemAt = [...at, index];
      if (element === "strings") {
        if (typeof item !== "string") push(itemAt, "string", "must be a string");
      } else if (!isPlainObject(item)) push(itemAt, "object", "must be an object");
      else walkShape(item, element, itemAt, issues);
    });
  }
}

/** Dotted keys, with `[n]` for an index: `workflow.steps[2].paths`. An empty key segment prints as `""`. */
function pathOf(segments: (string | number)[]): string {
  return segments.reduce<string>((path, segment) => {
    if (typeof segment === "number") return `${path}[${segment}]`;
    const key = segment === "" ? '""' : segment;
    return path ? `${path}.${key}` : key;
  }, "");
}

export function checkDraftShape(value: unknown): DraftShapeIssue[] {
  const issues: DraftShapeIssue[] = [];

  if (!isPlainObject(value)) {
    issues.push({ path: "", segments: [], kind: "root", message: "root is not a JSON object" });
    return issues;
  }

  // A top-level key the definition contract does not declare is an issue.
  for (const key of Object.keys(value)) {
    if (!KNOWN_KEYS.has(key)) issues.push({ path: pathOf([key]), segments: [key], kind: "unknown-field", message: "is not a top-level field of a process body" });
  }

  walkShape(value, DRAFT_SHAPE, [], issues);

  return issues;
}
