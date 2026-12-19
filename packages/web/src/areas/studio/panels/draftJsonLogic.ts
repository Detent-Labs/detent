import type { Draft } from "../draft/types";
import { checkDraftShape, type DraftShapeIssue } from "workflow-engine/schema/draft-shape";

/**
 * The JSON surface's parse/format boundary (studio-json-view), mirroring
 * `screens/migrationPlanLogic.ts`'s shape. Unlike a `MigrationSpec`, a
 * `Draft` has no remote gate — `replace()` writes straight into client
 * state every panel then destructures — so a successful `JSON.parse` also
 * runs `checkDraftShape` before the result is trusted as a `Draft`.
 */
export type ParsedDraft = { draft: Draft } | { issues: DraftTextIssue[] };

/** A position in the text the parser named: a 0-based offset and the 1-based line and column of it. */
export interface JsonPosition {
  offset: number;
  line: number;
  column: number;
}

/** Text that does not parse. `detail` is the parser's own message. `position` stands only when that message names one. */
export interface JsonTextIssue {
  path: "";
  segments: [];
  kind: "json";
  message: string;
  detail: string;
  position?: JsonPosition;
}

/** An empty text on the repair screen. */
export interface EmptyTextIssue {
  path: "";
  segments: [];
  kind: "empty";
  message: string;
}

/** A shape issue, or one of the two kinds the studio adds outside the shape check. */
export type DraftTextIssue = DraftShapeIssue | JsonTextIssue | EmptyTextIssue;

function positionAt(text: string, offset: number): JsonPosition {
  const before = text.slice(0, offset);
  const line = before.split("\n").length;
  return { offset, line, column: offset - (before.lastIndexOf("\n") + 1) + 1 };
}

/**
 * The place a JSON parser's message names. V8 writes `in JSON at position N` or
 * `after JSON at position N`, Firefox `at line N column M`; JavaScriptCore names
 * none. Undefined when the message names no place or the place lies outside `text`.
 */
export function readJsonPosition(message: string, text: string): JsonPosition | undefined {
  const at = / (?:in|after) JSON at position (\d+)/.exec(message);
  if (at) {
    const offset = Number(at[1]);
    return offset <= text.length ? positionAt(text, offset) : undefined;
  }
  const lc = /\bat line (\d+) column (\d+) of the JSON data/.exec(message);
  if (lc) {
    const lines = text.split("\n");
    const line = Number(lc[1]);
    const column = Number(lc[2]);
    if (line < 1 || column < 1 || line > lines.length || column > lines[line - 1]!.length + 1) return undefined;
    let offset = column - 1;
    for (let i = 0; i < line - 1; i++) offset += lines[i]!.length + 1;
    return offset <= text.length ? positionAt(text, offset) : undefined;
  }
  return undefined;
}

/** Never throws. Empty input is an empty draft, not an error — matching parseSpecText's convention. */
export function parseDraftText(text: string): ParsedDraft {
  if (text.trim() === "") return { draft: {} };

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (e) {
    const detail = e instanceof Error ? e.message : "invalid JSON";
    const position = readJsonPosition(detail, text);
    const issue: JsonTextIssue = { path: "", segments: [], kind: "json", message: detail, detail, ...(position && { position }) };
    return { issues: [issue] };
  }

  const issues = checkDraftShape(value);
  if (issues.length > 0) return { issues };

  return { draft: value as Draft };
}

export function formatDraftText(draft: Draft): string {
  return JSON.stringify(draft, null, 2);
}
