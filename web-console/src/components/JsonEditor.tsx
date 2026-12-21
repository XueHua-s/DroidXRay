import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { useI18n } from "../i18n";
import { IconChevronsDownUp, IconCode, IconMaximize, IconRotateCcw } from "./Icons";
import {
  JSON_HIGHLIGHT_MAX_LENGTH,
  JSON_TOKEN_CLASSES,
  looksLikeJson,
  tokenizeJson,
  validateJson,
} from "./jsonHighlight";
import { Modal } from "./Modal";
import { Badge } from "./ShellPrimitives";

export interface JsonEditorProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  onSubmitShortcut?: () => void;
  requireObject?: boolean;
  allowPlainText?: boolean;
  defaultValue?: string;
  label?: string;
  shortcutHint?: string;
  minHeightClass?: string;
  fillHeight?: boolean;
  readOnly?: boolean;
  placeholder?: string;
}

// Typography lockstep invariant: `CODE_CLS` and top/left padding (`pt-2.5 pl-2.5`)
// MUST match across `gutterRef`, `preRef`, and `textareaRef` (`font-variant-ligatures: none`,
// `whitespace-pre`, `tab-size: 2`, `leading-5`) so transparent `<textarea>` caret and
// selection ranges never drift by even 1px from the syntax-highlighted `<pre>` glyphs.
const CODE_CLS =
  "font-mono-tabular text-xs font-normal leading-5 tracking-normal [font-variant-ligatures:none] [tab-size:2] whitespace-pre";
const BTN_CLS = "dm-btn h-6 px-1.5 text-[11px]";

export function computeJsonKeyEdit(
  value: string,
  start: number,
  end: number,
  key: string,
  shiftKey: boolean,
): { next: string; start: number; end: number } | null {
  if (key === "Tab") {
    if (!shiftKey && !value.slice(start, end).includes("\n")) {
      return {
        next: `${value.slice(0, start)}  ${value.slice(end)}`,
        start: start + 2,
        end: start + 2,
      };
    }
    const ls = value.lastIndexOf("\n", start - 1) + 1;
    const ee = end > ls && value[end - 1] === "\n" ? end - 1 : end;
    const lines = value.slice(ls, ee).split("\n");
    if (!shiftKey) {
      const body = lines.map((l) => `  ${l}`).join("\n");
      return {
        next: `${value.slice(0, ls)}${body}${value.slice(ee)}`,
        start: start === ls ? ls : start + 2,
        end: end + lines.length * 2,
      };
    }
    let firstRm = 0;
    let totalRm = 0;
    const body = lines
      .map((line, i) => {
        const rm = line.startsWith("  ") ? 2 : /^[ \t]/.test(line) ? 1 : 0;
        if (i === 0) firstRm = rm;
        totalRm += rm;
        return rm > 0 ? line.slice(rm) : line;
      })
      .join("\n");
    if (totalRm === 0) return null;
    const ns = Math.max(ls, start - firstRm);
    return {
      next: `${value.slice(0, ls)}${body}${value.slice(ee)}`,
      start: ns,
      end: Math.max(ns, end - totalRm),
    };
  }

  if (key === "Enter" && !shiftKey) {
    const ls = value.lastIndexOf("\n", start - 1) + 1;
    const before = value.slice(ls, start);
    const indent = before.match(/^[ \t]*/)?.[0] ?? "";
    const prev = before.trimEnd().slice(-1);
    const opens = prev === "{" || prev === "[";
    const after = value.slice(end);
    const afterTrim = after.replace(/^[ \t]*/, "");
    const closes =
      (prev === "{" && afterTrim.startsWith("}")) || (prev === "[" && afterTrim.startsWith("]"));
    if (opens && closes) {
      const closeIdx = end + (after.length - afterTrim.length);
      const inner = `\n${indent}  `;
      const caret = start + inner.length;
      return {
        next: `${value.slice(0, start)}${inner}\n${indent}${value.slice(closeIdx)}`,
        start: caret,
        end: caret,
      };
    }
    const ins = `\n${indent}${opens ? "  " : ""}`;
    const caret = start + ins.length;
    return { next: `${value.slice(0, start)}${ins}${value.slice(end)}`, start: caret, end: caret };
  }
  return null;
}

function JsonEditorSurface(props: JsonEditorProps & { inModal?: boolean }) {
  const { id, value, onChange, onSubmitShortcut, defaultValue, label, shortcutHint, placeholder } =
    props;
  const requireObject = props.requireObject ?? false;
  const allowPlainText = props.allowPlainText ?? false;
  const minHeightClass = props.minHeightClass ?? "min-h-[160px]";
  const fillHeight = props.fillHeight ?? false;
  const readOnly = props.readOnly ?? false;
  const inModal = props.inModal ?? false;

  const { t } = useI18n();
  const fallbackId = useId();
  const editorId = id ?? fallbackId;
  const [expanded, setExpanded] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLPreElement | null>(null);
  const pendingSelRef = useRef<{ start: number; end: number } | null>(null);

  const isPlainText = allowPlainText && !looksLikeJson(value);
  const validation = useMemo(
    () => (isPlainText ? { valid: true } : validateJson(value, requireObject)),
    [isPlainText, value, requireObject],
  );
  const tokens = useMemo(
    () => (!isPlainText && value.length <= JSON_HIGHLIGHT_MAX_LENGTH ? tokenizeJson(value) : null),
    [isPlainText, value],
  );

  const lineCount = useMemo(() => {
    let n = 1;
    for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) === 0x0a) n++;
    return n;
  }, [value]);
  const lineNumbersText = useMemo(
    () => Array.from({ length: lineCount }, (_, i) => i + 1).join("\n"),
    [lineCount],
  );
  const gutterWidth = `calc(${Math.max(2, String(lineCount).length)}ch + 1.15rem)`;

  const syncScroll = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
  }, []);

  // Restore programmatic Tab/Enter caret offsets synchronously before paint; controlled
  // `<textarea value={value}>` updates otherwise jump the selection to end-of-text.
  useLayoutEffect(() => {
    const sel = pendingSelRef.current;
    if (sel && textareaRef.current) {
      pendingSelRef.current = null;
      textareaRef.current.setSelectionRange(sel.start, sel.end);
    }
    syncScroll();
  });

  const transformJson = useCallback(
    (pretty: boolean) => {
      if (readOnly) return;
      try {
        const parsed: unknown = JSON.parse(value);
        const next = pretty ? JSON.stringify(parsed, null, 2) : JSON.stringify(parsed);
        if (next !== value) onChange(next);
      } catch {}
    },
    [readOnly, value, onChange],
  );

  const handleKeyDown = (e: KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === "Enter") {
      if (onSubmitShortcut) {
        e.preventDefault();
        e.stopPropagation();
        if (inModal) setExpanded(false);
        onSubmitShortcut();
      }
      return;
    }
    if (mod && e.shiftKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      transformJson(true);
      return;
    }
    if (readOnly || mod || e.altKey) return;
    const ta = e.currentTarget as HTMLTextAreaElement;
    const edit = computeJsonKeyEdit(value, ta.selectionStart, ta.selectionEnd, e.key, e.shiftKey);
    if (edit) {
      e.preventDefault();
      pendingSelRef.current = { start: edit.start, end: edit.end };
      onChange(edit.next);
    }
  };

  const canTransform = !readOnly && !isPlainText && validation.valid;
  const canReset = defaultValue !== undefined && value !== defaultValue && !readOnly;
  const [lblFmt, lblMin, lblRst, lblExp] = [
    t("jsonEditor.format"),
    t("jsonEditor.compact"),
    t("jsonEditor.reset"),
    t("jsonEditor.expand"),
  ];
  const fmtTitle = `${lblFmt} (⌘/Ctrl+Shift+F)`;
  const fmtJson = () => transformJson(true);
  const minJson = () => transformJson(false);
  const resetVal = () => defaultValue !== undefined && onChange(defaultValue);
  const openModal = () => setExpanded(true);
  const actions = [
    ["fmt", !readOnly, !canTransform, fmtTitle, lblFmt, IconCode, fmtJson, false],
    ["min", !readOnly, !canTransform, lblMin, lblMin, IconChevronsDownUp, minJson, false],
    ["rst", canReset, false, lblRst, lblRst, IconRotateCcw, resetVal, false],
    ["exp", !inModal, false, lblExp, lblExp, IconMaximize, openModal, true],
  ] as const;
  const errorLabel = validation.notObject
    ? t("jsonEditor.objectRequired")
    : t("jsonEditor.syntaxErrorPos", { line: validation.line ?? 1, col: validation.col ?? 1 });
  const handleModalSubmit = onSubmitShortcut
    ? () => {
        setExpanded(false);
        onSubmitShortcut();
      }
    : undefined;

  return (
    <>
      <div
        class={`flex flex-col overflow-hidden rounded-md border border-[var(--dm-border-strong)] bg-[var(--dm-code-bg)] transition focus-within:border-[var(--dm-accent)] focus-within:shadow-[0_0_0_2px_var(--dm-accent-soft)] ${fillHeight ? "h-full min-h-[120px] flex-1" : ""}`}
      >
        <div class="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-[var(--dm-border)] bg-[var(--dm-surface)] px-2.5 py-1.5">
          <div class="flex min-w-0 flex-wrap items-center gap-1.5">
            {label && (
              <label
                for={editorId}
                class="truncate font-mono-tabular text-[10px] font-semibold uppercase tracking-wider dm-text-secondary"
              >
                {label}
              </label>
            )}
            {isPlainText ? (
              <Badge tone="neutral">{t("jsonEditor.plainText")}</Badge>
            ) : validation.valid ? (
              <Badge tone="emerald">{t("jsonEditor.valid")}</Badge>
            ) : (
              <span title={validation.error}>
                <Badge tone="danger">{errorLabel}</Badge>
              </span>
            )}
          </div>

          <div class="flex shrink-0 items-center gap-1">
            {actions.map(([key, show, disabled, title, text, Icon, onClick, responsive]) =>
              show ? (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={onClick}
                  title={title}
                  aria-label={title}
                  class={BTN_CLS}
                >
                  <Icon size={11} class="dm-text-muted" />
                  <span class={responsive ? "hidden sm:inline" : ""}>{text}</span>
                </button>
              ) : null,
            )}
            {shortcutHint && <kbd class="dm-kbd ml-0.5 font-mono-tabular">{shortcutHint}</kbd>}
          </div>
        </div>

        <div
          class={`relative flex w-full overflow-hidden ${fillHeight ? "min-h-[96px] flex-1" : minHeightClass}`}
        >
          <div
            aria-hidden="true"
            style={{ width: gutterWidth }}
            class="relative shrink-0 select-none border-r border-[var(--dm-border)] bg-[var(--dm-subtle)]"
          >
            <pre
              ref={gutterRef}
              aria-hidden="true"
              class={`pointer-events-none absolute inset-0 m-0 overflow-hidden pt-2.5 pr-2 pb-7 pl-1.5 text-right dm-text-muted ${CODE_CLS}`}
            >
              {lineNumbersText}
            </pre>
          </div>

          {/* `pr-7 pb-7` gives the `overflow-hidden` backdrop extra scroll slack so its
              `scrollLeft`/`scrollTop` never clamp early when `<textarea>` shows scrollbars,
              and trailing `" "` prevents `<pre>` from collapsing a final `\n` caret line. */}
          <div class="relative min-w-0 flex-1 overflow-hidden">
            <pre
              ref={preRef}
              aria-hidden="true"
              class={`pointer-events-none absolute inset-0 m-0 overflow-hidden border-0 pt-2.5 pr-7 pb-7 pl-2.5 dm-text ${CODE_CLS}`}
            >
              {tokens
                ? tokens.map((tok) =>
                    tok.type === "whitespace" ? (
                      tok.value
                    ) : (
                      <span key={tok.offset} class={JSON_TOKEN_CLASSES[tok.type]}>
                        {tok.value}
                      </span>
                    ),
                  )
                : value}
              {value.endsWith("\n") ? " " : ""}
            </pre>
            <textarea
              ref={textareaRef}
              id={editorId}
              value={value}
              readOnly={readOnly}
              placeholder={placeholder}
              spellcheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              onScroll={syncScroll}
              onInput={(e) => onChange((e.currentTarget as HTMLTextAreaElement).value)}
              onKeyDown={handleKeyDown}
              class={`absolute inset-0 z-10 m-0 h-full w-full resize-none overflow-auto border-0 bg-transparent p-2.5 text-transparent caret-[var(--dm-text)] outline-none selection:bg-[var(--dm-json-selection)] selection:text-transparent placeholder:text-[var(--dm-text-muted)] ${CODE_CLS}`}
            />
          </div>
        </div>
      </div>

      {!inModal && expanded && (
        <Modal
          open={expanded}
          onClose={() => setExpanded(false)}
          title={label ?? t("jsonEditor.expandedTitle")}
          maxWidth="max-w-3xl"
        >
          <div class="flex h-[65vh] flex-col">
            <JsonEditorSurface
              {...props}
              id={undefined}
              label={undefined}
              onSubmitShortcut={handleModalSubmit}
              fillHeight
              inModal
            />
          </div>
        </Modal>
      )}
    </>
  );
}

/**
 * Zero-dependency syntax-highlighted JSON/text editor layering a transparent
 * `<textarea>` in 1:1 typographic and scroll lockstep over a tokenized `<pre>`
 * backdrop, with structural Tab/Enter edits, live validation, and LIFO modal expand.
 */
export function JsonEditor(props: JsonEditorProps) {
  return <JsonEditorSurface {...props} />;
}
