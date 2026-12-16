import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "vite";
import { BUILTIN_CATALOGS } from "../src/i18n/catalogs/index.js";

/**
 * `ui-string-overrides`: every key a builtin catalog declares has a reader in
 * the production source of the browser UI. The readers are scoped per area. A
 * shell key may be read anywhere under `src/`. A key of the app, admin,
 * reporting or studio catalog needs its reader under `src/areas/<area>/`. A
 * reader is one of three syntax shapes:
 *
 * - a string literal equal to the key;
 * - a template literal with no expression whose text equals the key;
 * - a template literal with expressions, read as a pattern where each
 *   expression matches one or more characters. It counts only when its first
 *   fixed part is not empty, every fixed part holds letters, digits, `_`, `-`
 *   and `.`, and some fixed part holds a dot next to a word character.
 *
 * A comment, a literal in a TypeScript type position and a `+` concatenation
 * are not readers. The corpus is every `.ts` and `.tsx` file under `src/`,
 * minus the catalog files and declaration files.
 */

const SRC = join(import.meta.dir, "../src");

// oxc's ESTree output is plain objects; the walk reads it structurally.
type Node = { type: string; [key: string]: any };

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && typeof (value as Node).type === "string";
}

/** Properties that hold only a type. The walk does not enter them. */
const TYPE_ONLY_PROPERTIES = new Set(["typeAnnotation", "typeArguments", "typeParameters", "returnType", "superTypeArguments", "implements"]);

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
    // A type names a key and reads none. A namespace body holds values, so only `declare` skips it.
    if (node.type === "TSLiteralType" || node.type === "TSInterfaceDeclaration" || node.type === "TSTypeAliasDeclaration") return;
    if (node.type === "TSModuleDeclaration" && node.declare) return;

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
      if (key === "type" || key === "start" || key === "end" || TYPE_ONLY_PROPERTIES.has(key)) continue;
      visit(node[key]);
    }
  };

  visit(parsed.program);
  return { literals, patterns };
}

/** One source file: its path relative to `src/` decides the parse language and the area scope. */
export interface SourceFile {
  file: string;
  source: string;
}

/** Whether a file under `src/` may read a key of `area`. */
function inScope(area: string, file: string): boolean {
  return area === "shell" || file.startsWith(`areas/${area}/`);
}

/**
 * The keys of `area` that no source in scope reads. A bare string stands for
 * the `.tsx` file `source-N.tsx`, which only the shell scope includes.
 */
export function findUnreadKeys(area: string, keys: string[], sources: (string | SourceFile)[]): string[] {
  const literals = new Set<string>();
  const patterns: RegExp[] = [];
  sources.forEach((entry, index) => {
    const { file, source } = typeof entry === "string" ? { file: `source-${index}.tsx`, source: entry } : entry;
    if (!inScope(area, file)) return;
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
    expect(findUnreadKeys("shell", ["a.b"], ['export const X = "c.d";'])).toEqual(["a.b"]);
  });

  it("passes a key that a template with an expression matches", () => {
    const source = "export const X = (kind: string) => `fieldKind.${kind}.name`;";
    expect(findUnreadKeys("shell", ["fieldKind.text.name", "fieldKind.text.other"], [source])).toEqual(["fieldKind.text.other"]);
  });

  it("passes a key that a template with no expression names", () => {
    expect(findUnreadKeys("shell", ["fieldKind.text.name"], ["export const X = `fieldKind.text.name`;"])).toEqual([]);
  });

  it("reports a key that only a template opening with an expression could match", () => {
    const source = "export const X = (path: string) => `${path}.fields`;";
    expect(findUnreadKeys("shell", ["condition.group.fields"], [source])).toEqual(["condition.group.fields"]);
  });

  it("reports a key named only in a comment", () => {
    const source = '// "a.b" is read nowhere\n/* "a.b" */\nexport const X = 1;';
    expect(findUnreadKeys("shell", ["a.b"], [source])).toEqual(["a.b"]);
  });

  it("reports a key named only in a TypeScript type", () => {
    const source = 'type K = "a.b";\nexport const X = (k: K) => k;';
    expect(findUnreadKeys("shell", ["a.b"], [source])).toEqual(["a.b"]);
  });

  it("reports a key that only a concatenation could build", () => {
    const source = 'export const X = (kind: string) => "fieldKind." + kind;';
    expect(findUnreadKeys("shell", ["fieldKind.text"], [source])).toEqual(["fieldKind.text"]);
  });

  it("parses a .ts source with a generic arrow and counts its literal", () => {
    const source = { file: "inline.ts", source: 'const id = <T>(x: T) => x;\nexport const X = id("a.b");' };
    expect(findUnreadKeys("shell", ["a.b"], [source])).toEqual([]);
  });

  it("throws on a source with a syntax error, naming the file", () => {
    expect(() => findUnreadKeys("shell", ["a.b"], [{ file: "broken.ts", source: "export const X = ;" }])).toThrow("broken.ts");
  });

  it("reports a key named only as a quoted property name in an interface", () => {
    expect(findUnreadKeys("shell", ["a.b"], ['interface I { "a.b": string }\nexport const X = 1;'])).toEqual(["a.b"]);
  });

  it("reports a key named only in the type of an as expression", () => {
    expect(findUnreadKeys("shell", ["a.b"], ['export const X = {} as { "a.b": string };'])).toEqual(["a.b"]);
  });

  it("passes the key that the value of an as expression holds", () => {
    expect(findUnreadKeys("shell", ["e.f"], ['export const X = "e.f" as string;'])).toEqual([]);
  });

  it("reports an app key that only a file outside the app area reads", () => {
    const outside = { file: "shell/Login.tsx", source: 'export const X = "login.title";' };
    expect(findUnreadKeys("app", ["login.title"], [outside])).toEqual(["login.title"]);
  });

  it("passes a shell key that the same outside file reads", () => {
    const outside = { file: "shell/Login.tsx", source: 'export const X = "login.title";' };
    expect(findUnreadKeys("shell", ["login.title"], [outside])).toEqual([]);
  });

  it("passes an app key that a file under the app area reads", () => {
    const inside = { file: "areas/app/screens/A.tsx", source: 'export const X = "login.title";' };
    expect(findUnreadKeys("app", ["login.title"], [inside])).toEqual([]);
  });

  it("passes a key inside a parenthesized literal and a JSX attribute", () => {
    expect(findUnreadKeys("shell", ["a.b", "c.d"], ['export const X = ("a.b");', 'export const Y = () => <p title="c.d" />;'])).toEqual([]);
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
      for (const key of findUnreadKeys(area, Object.keys(catalog.en), sources)) unread.push(`${area}/${key}`);
    }
    expect(unread.sort()).toEqual([]);
  });
});
