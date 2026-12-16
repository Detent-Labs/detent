import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "vite";
import { BUILTIN_CATALOGS } from "../src/i18n/catalogs/index.js";

/**
 * `ui-string-overrides`: every key a builtin catalog declares has a reader in
 * the production source of the browser UI (`remove-unused-i18n-keys`, design.md
 * D1 to D5). A reader is one of three syntax shapes:
 *
 * - a string literal equal to the key;
 * - a template literal with no expression whose text equals the key;
 * - a template literal with expressions, read as a pattern where each
 *   expression matches one or more characters. It counts only when its first
 *   fixed part is not empty, every fixed part holds letters, digits, `_`, `-`
 *   and `.`, and some fixed part holds a dot next to a word character.
 *
 * A comment, a literal inside a TypeScript type and a `+` concatenation are
 * not readers. The corpus is every `.ts` and `.tsx` file under `src/`, minus
 * the catalog files and declaration files.
 */

const SRC = join(import.meta.dir, "../src");

// oxc's ESTree output is plain objects; the walk reads it structurally.
type Node = { type: string; [key: string]: any };

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && typeof (value as Node).type === "string";
}

const FIXED_PART = /^[A-Za-z0-9_.-]*$/;
const DOT_BESIDE_WORD = /[A-Za-z0-9_]\.|\.[A-Za-z0-9_]/;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The exact key literals and the key patterns one source reads. */
function readersIn(source: string, file: string): { literals: Set<string>; patterns: RegExp[] } {
  const parsed = parseSync(file, source, { lang: file.endsWith(".tsx") ? "tsx" : "ts" });
  if (parsed.errors.length > 0) throw new Error(`${file} does not parse: ${parsed.errors[0].message}`);
  const literals = new Set<string>();
  const patterns: RegExp[] = [];

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (!isNode(node)) return;
    // A type names a key and reads none.
    if (node.type === "TSLiteralType") return;

    if (node.type === "Literal" && typeof node.value === "string") literals.add(node.value);

    if (node.type === "TemplateLiteral") {
      const parts: string[] = node.quasis.map((q: Node) => q.value.cooked ?? q.value.raw);
      if (node.expressions.length === 0) {
        literals.add(parts[0]);
      } else if (parts[0] !== "" && parts.every((p) => FIXED_PART.test(p)) && parts.some((p) => DOT_BESIDE_WORD.test(p))) {
        patterns.push(new RegExp(`^${parts.map(escapeRegExp).join(".+")}$`));
      }
    }

    for (const key of Object.keys(node)) {
      if (key === "type" || key === "start" || key === "end") continue;
      visit(node[key]);
    }
  };

  visit(parsed.program);
  return { literals, patterns };
}

/** One source file: its name decides the parse language (`.tsx` or `.ts`). */
export interface SourceFile {
  file: string;
  source: string;
}

/** The keys no source in `sources` reads. A bare string stands for a `.tsx` file. */
export function findUnreadKeys(keys: string[], sources: (string | SourceFile)[]): string[] {
  const literals = new Set<string>();
  const patterns: RegExp[] = [];
  sources.forEach((entry, index) => {
    const { file, source } = typeof entry === "string" ? { file: `source-${index}.tsx`, source: entry } : entry;
    const found = readersIn(source, file);
    for (const literal of found.literals) literals.add(literal);
    patterns.push(...found.patterns);
  });
  return keys.filter((key) => !literals.has(key) && !patterns.some((pattern) => pattern.test(key)));
}

/** The production files the guard reads, as paths relative to `src/`, sorted. */
export function readerCorpus(): string[] {
  return (readdirSync(SRC, { recursive: true }) as string[])
    .map((f) => f.replaceAll("\\", "/"))
    .filter((f) => (f.endsWith(".ts") || f.endsWith(".tsx")) && !f.endsWith(".d.ts") && !f.startsWith("i18n/catalogs/"))
    .sort();
}

describe("the catalog reader scan itself", () => {
  it("reports a key with no literal anywhere", () => {
    expect(findUnreadKeys(["a.b"], ['export const X = "c.d";'])).toEqual(["a.b"]);
  });

  it("passes a key that a template with an expression matches", () => {
    const source = "export const X = (kind: string) => `fieldKind.${kind}.name`;";
    expect(findUnreadKeys(["fieldKind.text.name", "fieldKind.text.other"], [source])).toEqual(["fieldKind.text.other"]);
  });

  it("passes a key that a template with no expression names", () => {
    expect(findUnreadKeys(["fieldKind.text.name"], ["export const X = `fieldKind.text.name`;"])).toEqual([]);
  });

  it("reports a key that only a template opening with an expression could match", () => {
    const source = "export const X = (path: string) => `${path}.fields`;";
    expect(findUnreadKeys(["condition.group.fields"], [source])).toEqual(["condition.group.fields"]);
  });

  it("reports a key named only in a comment", () => {
    const source = '// "a.b" is read nowhere\n/* "a.b" */\nexport const X = 1;';
    expect(findUnreadKeys(["a.b"], [source])).toEqual(["a.b"]);
  });

  it("reports a key named only in a TypeScript type", () => {
    const source = 'type K = "a.b";\nexport const X = (k: K) => k;';
    expect(findUnreadKeys(["a.b"], [source])).toEqual(["a.b"]);
  });

  it("reports a key that only a concatenation could build", () => {
    const source = 'export const X = (kind: string) => "fieldKind." + kind;';
    expect(findUnreadKeys(["fieldKind.text"], [source])).toEqual(["fieldKind.text"]);
  });

  it("parses a .ts source with a generic arrow and counts its literal", () => {
    const source = { file: "inline.ts", source: 'const id = <T>(x: T) => x;\nexport const X = id("a.b");' };
    expect(findUnreadKeys(["a.b"], [source])).toEqual([]);
  });

  it("throws on a source with a syntax error, naming the file", () => {
    expect(() => findUnreadKeys(["a.b"], [{ file: "broken.ts", source: "export const X = ;" }])).toThrow("broken.ts");
  });

  it("passes a key inside a parenthesized literal and a JSX attribute", () => {
    expect(findUnreadKeys(["a.b", "c.d"], ['export const X = ("a.b");', 'export const Y = () => <p title="c.d" />;'])).toEqual([]);
  });
});

describe("the reader corpus", () => {
  it("holds the production files and no catalog, declaration or test file", () => {
    const files = readerCorpus();
    expect(files.length).toBeGreaterThan(200);
    expect(files.filter((f) => f.startsWith("i18n/catalogs/") || f.startsWith("test/") || f.endsWith(".d.ts"))).toEqual([]);
  });
});

describe("builtin catalog keys", () => {
  it("have a reader in the production source", () => {
    const sources = readerCorpus().map((file) => ({ file, source: readFileSync(join(SRC, file), "utf8") }));
    const unread: string[] = [];
    for (const [area, catalog] of Object.entries(BUILTIN_CATALOGS as Record<string, Record<string, Record<string, string>>>)) {
      for (const key of findUnreadKeys(Object.keys(catalog.en), sources)) unread.push(`${area}/${key}`);
    }
    expect(unread.sort()).toEqual([
      "admin/common.failed",
      "studio/app.processLegend",
      "studio/app.title",
      "studio/stepSections.noIssues",
      "studio/stepSections.pathsEmptyTerminal",
    ]);
  });
});
