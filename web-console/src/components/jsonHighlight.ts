/**
 * Zero-dependency RFC 8259 JSON lexical scanner and syntax validator.
 *
 * `JSON_HIGHLIGHT_MAX_LENGTH` caps DOM token emission at 64 KB so interactive
 * `<JsonEditor>` / `<JsonCodeBlock>` renders degrade in O(1) to plain text without
 * VNode jank, while `validateJson` still validates and locates syntax errors across
 * arbitrary payload sizes.
 */
export const JSON_HIGHLIGHT_MAX_LENGTH = 65_536;

export type JsonTokenType =
  "key" | "string" | "number" | "boolean" | "null" | "punct" | "whitespace" | "invalid";

export interface JsonToken {
  type: JsonTokenType;
  value: string;
  offset: number;
}

export interface JsonValidationResult {
  valid: boolean;
  error?: string;
  line?: number;
  col?: number;
  notObject?: boolean;
}

export const JSON_TOKEN_CLASSES: Record<Exclude<JsonTokenType, "whitespace">, string> = {
  key: "text-[var(--dm-json-key)]",
  string: "text-[var(--dm-json-string)]",
  number: "text-[var(--dm-json-number)]",
  boolean: "text-[var(--dm-json-boolean)]",
  null: "text-[var(--dm-json-null)]",
  punct: "text-[var(--dm-json-punct)]",
  invalid:
    "bg-[var(--dm-json-error-bg)] text-[var(--dm-json-error-text)] underline decoration-wavy",
};

const JSON_NUMBER_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const HEX4_RE = /^[0-9a-fA-F]{4}$/;
const SIMPLE_ESCAPES = '"\\/bfnrt';
const PUNCT_CHARS = "{}[]:,";

function isWs(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}

export function looksLikeJson(source: string): boolean {
  const trimmed = source.trimStart();
  return trimmed.startsWith("{") || trimmed.startsWith("[");
}

function scanJsonTokens(source: string, maxLen: number): JsonToken[] {
  const len = source.length;
  if (len === 0) return [];
  if (len > maxLen) return [{ type: "whitespace", value: source, offset: 0 }];

  const tokens: JsonToken[] = [];
  let i = 0;

  while (i < len) {
    const start = i;
    const code = source.charCodeAt(i);
    const ch = source[i] ?? "";

    if (isWs(code)) {
      i++;
      while (i < len && isWs(source.charCodeAt(i))) i++;
      tokens.push({ type: "whitespace", value: source.slice(start, i), offset: start });
      continue;
    }

    if (PUNCT_CHARS.includes(ch)) {
      i++;
      tokens.push({ type: "punct", value: ch, offset: start });
      continue;
    }

    if (code === 0x22) {
      i++;
      let closed = false;
      let validEscapes = true;
      while (i < len) {
        const c = source.charCodeAt(i);
        if (c === 0x22) {
          i++;
          closed = true;
          break;
        }
        if (c === 0x0a || c === 0x0d) break;
        if (c < 0x20) validEscapes = false;
        if (c === 0x5c) {
          i++;
          if (i >= len) break;
          const esc = source[i] ?? "";
          if (SIMPLE_ESCAPES.includes(esc)) {
            i++;
          } else if (esc === "u" && HEX4_RE.test(source.slice(i + 1, i + 5))) {
            i += 5;
          } else {
            validEscapes = false;
            if (esc !== "\n" && esc !== "\r") i++;
          }
        } else {
          i++;
        }
      }
      const value = source.slice(start, i);
      if (!closed || !validEscapes) {
        tokens.push({ type: "invalid", value, offset: start });
      } else {
        let k = i;
        while (k < len && isWs(source.charCodeAt(k))) k++;
        tokens.push({ type: source[k] === ":" ? "key" : "string", value, offset: start });
      }
      continue;
    }

    while (i < len) {
      const c = source.charCodeAt(i);
      if (isWs(c) || c === 0x22 || PUNCT_CHARS.includes(source[i] ?? "")) break;
      i++;
    }
    const word = source.slice(start, i);
    const type: JsonTokenType =
      word === "true" || word === "false"
        ? "boolean"
        : word === "null"
          ? "null"
          : JSON_NUMBER_RE.test(word)
            ? "number"
            : "invalid";
    tokens.push({ type, value: word, offset: start });
  }

  return tokens;
}

export function tokenizeJson(source: string): JsonToken[] {
  return scanJsonTokens(source, JSON_HIGHLIGHT_MAX_LENGTH);
}

function offsetToLineCol(source: string, rawOffset: number): { line: number; col: number } {
  const target = Math.max(0, Math.min(rawOffset, source.length));
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < target; i++) {
    if (source.charCodeAt(i) === 0x0a) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, col: target - lineStart + 1 };
}

/**
 * Minimal RFC 8259 pushdown automaton (`OBJ`/`ARR` stack + 7 expectation states)
 * used only when `JSON.parse` throws an engine error lacking a character/line offset
 * (notably JavaScriptCore / WebKit messages such as `"JSON Parse error: Expected '}'"`).
 */
function findFallbackErrorOffset(source: string): number {
  const tokens = scanJsonTokens(source, Number.MAX_SAFE_INTEGER);
  const stack: ("OBJ" | "ARR")[] = [];
  let state: "VAL" | "KEY_OR_END" | "KEY" | "COLON" | "ELEM_OR_END" | "AFTER" | "DONE" = "VAL";

  for (const tok of tokens) {
    if (tok.type === "whitespace") continue;
    if (tok.type === "invalid") return tok.offset;
    const v = tok.value;
    const isString = tok.type === "key" || tok.type === "string";

    if (state === "KEY_OR_END" && v === "}") {
      stack.pop();
      state = stack.length === 0 ? "DONE" : "AFTER";
    } else if ((state === "KEY_OR_END" || state === "KEY") && isString) {
      state = "COLON";
    } else if (state === "COLON" && v === ":") {
      state = "VAL";
    } else if (state === "ELEM_OR_END" && v === "]") {
      stack.pop();
      state = stack.length === 0 ? "DONE" : "AFTER";
    } else if (state === "VAL" || state === "ELEM_OR_END") {
      if (v === "{") {
        stack.push("OBJ");
        state = "KEY_OR_END";
      } else if (v === "[") {
        stack.push("ARR");
        state = "ELEM_OR_END";
      } else if (tok.type !== "punct") {
        state = stack.length === 0 ? "DONE" : "AFTER";
      } else return tok.offset;
    } else if (state === "AFTER") {
      const top = stack[stack.length - 1];
      if (top === "OBJ" && v === ",") state = "KEY";
      else if (top === "ARR" && v === ",") state = "VAL";
      else if ((top === "OBJ" && v === "}") || (top === "ARR" && v === "]")) {
        stack.pop();
        state = stack.length === 0 ? "DONE" : "AFTER";
      } else return tok.offset;
    } else return tok.offset;
  }
  return source.length;
}

export function validateJson(source: string, requireObject = false): JsonValidationResult {
  try {
    const parsed: unknown = JSON.parse(source);
    if (requireObject && (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))) {
      let first = 0;
      while (first < source.length && isWs(source.charCodeAt(first))) first++;
      return {
        valid: false,
        notObject: true,
        error: "Expected a JSON object ({...})",
        ...offsetToLineCol(source, first),
      };
    }
    return { valid: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid JSON";
    const lc = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lc) return { valid: false, error: msg, line: Number(lc[1]), col: Number(lc[2]) };
    const pos = msg.match(/position\s+(\d+)/i);
    const offset = pos ? Number(pos[1]) : findFallbackErrorOffset(source);
    return { valid: false, error: msg, ...offsetToLineCol(source, offset) };
  }
}
