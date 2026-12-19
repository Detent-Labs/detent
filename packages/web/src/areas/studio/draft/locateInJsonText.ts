/** A selection in JSON text: `start` inclusive, `end` exclusive. */
export interface TextRange {
  start: number;
  end: number;
}

const isSpace = (c: string | undefined) => c === " " || c === "\n" || c === "\r" || c === "\t";

function skipSpace(text: string, i: number): number {
  while (isSpace(text[i])) i++;
  return i;
}

/** The index after the string token that opens at `i`, or -1 when it never closes. */
function stringEnd(text: string, i: number): number {
  for (let j = i + 1; j < text.length; j++) {
    if (text[j] === "\\") j++;
    else if (text[j] === '"') return j + 1;
  }
  return -1;
}

/** The index after the value that starts at `i`, or -1 when the text ends inside it. */
function valueEnd(text: string, i: number): number {
  const c = text[i];
  if (c === '"') return stringEnd(text, i);
  if (c === "{" || c === "[") {
    let depth = 0;
    for (let j = i; j < text.length; j++) {
      const d = text[j];
      if (d === '"') {
        j = stringEnd(text, j) - 1;
        if (j < 0) return -1;
      } else if (d === "{" || d === "[") depth++;
      else if ((d === "}" || d === "]") && --depth === 0) return j + 1;
    }
    return -1;
  }
  let j = i;
  while (j < text.length && !isSpace(text[j]) && text[j] !== "," && text[j] !== "}" && text[j] !== "]") j++;
  return j > i ? j : -1;
}

/** The end of the first token of the value at `i`: a bracket, a string, or a bare literal. */
function firstTokenEnd(text: string, i: number): number {
  const c = text[i];
  if (c === "{" || c === "[") return i + 1;
  const end = valueEnd(text, i);
  return end < 0 ? Math.min(text.length, i + 1) : end;
}

function decodeKey(token: string): string {
  try {
    return JSON.parse(token) as string;
  } catch {
    return token.slice(1, -1);
  }
}

/**
 * Where a path stands in JSON text. A key selects its string token, quotes
 * included. An array index selects the element's first token. Among equal keys
 * in one object the last wins, as `JSON.parse` keeps it. The scan needs no valid
 * parse, so it reads edited text. When the text no longer holds the whole path,
 * the result is the deepest part found; undefined when no part is found.
 */
export function locateInJsonText(text: string, segments: readonly (string | number)[]): TextRange | undefined {
  let best: TextRange | undefined;
  let pos = skipSpace(text, 0);
  for (const seg of segments) {
    let next = -1;
    let found: TextRange | undefined;
    if (typeof seg === "string" && text[pos] === "{") {
      let i = skipSpace(text, pos + 1);
      while (text[i] === '"') {
        const keyEnd = stringEnd(text, i);
        if (keyEnd < 0) break;
        const colon = skipSpace(text, keyEnd);
        if (text[colon] !== ":") break;
        const valueStart = skipSpace(text, colon + 1);
        if (decodeKey(text.slice(i, keyEnd)) === seg) {
          found = { start: i, end: keyEnd };
          next = valueStart;
        }
        const end = valueEnd(text, valueStart);
        if (end < 0) break;
        i = skipSpace(text, end);
        if (text[i] !== ",") break;
        i = skipSpace(text, i + 1);
      }
    } else if (typeof seg === "number" && text[pos] === "[") {
      let i = skipSpace(text, pos + 1);
      for (let index = 0; i < text.length && text[i] !== "]"; index++) {
        if (index === seg) {
          found = { start: i, end: firstTokenEnd(text, i) };
          next = i;
          break;
        }
        const end = valueEnd(text, i);
        if (end < 0) break;
        i = skipSpace(text, end);
        if (text[i] !== ",") break;
        i = skipSpace(text, i + 1);
      }
    }
    if (found === undefined) return best;
    best = found;
    pos = next;
  }
  return best;
}
