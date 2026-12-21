import { useMemo, useState } from "preact/hooks";
import { useI18n } from "../i18n";
import { tryPrettyJson } from "../transport";
import { JSON_HIGHLIGHT_MAX_LENGTH, JSON_TOKEN_CLASSES, tokenizeJson } from "./jsonHighlight";
import { CopyButton } from "./ShellPrimitives";

/**
 * Read-only JSON and plain-text code viewer.
 *
 * Automatically detects valid JSON payloads via `tryPrettyJson`, provides a
 * `[Pretty | Raw]` toggle and clipboard action in standard mode, degrades gracefully
 * to plain text above `JSON_HIGHLIGHT_MAX_LENGTH` (64 KB) to avoid DOM VNode jank,
 * and supports `bare` rendering inside custom-chromed snippet cards.
 */
export function JsonCodeBlock({
  text,
  maxHeight = "max-h-96",
  fillHeight = false,
  bare = false,
}: {
  text: string | null | undefined;
  maxHeight?: string;
  fillHeight?: boolean;
  bare?: boolean;
}) {
  const { t } = useI18n();
  const [rawMode, setRawMode] = useState(false);

  const { formatted, isJson } = useMemo(() => tryPrettyJson(text), [text]);
  const display = !text ? "" : isJson && !rawMode ? formatted : text;
  const tokens = useMemo(
    () => (isJson && display.length <= JSON_HIGHLIGHT_MAX_LENGTH ? tokenizeJson(display) : null),
    [isJson, display],
  );

  if (!text) {
    return <div class="font-mono-tabular text-[11px] dm-text-muted">{t("common.empty")}</div>;
  }

  const renderedTokens = tokens
    ? tokens.map((tok) =>
        tok.type === "whitespace" ? (
          tok.value
        ) : (
          <span key={tok.offset} class={JSON_TOKEN_CLASSES[tok.type]}>
            {tok.value}
          </span>
        ),
      )
    : display;

  if (bare) {
    return (
      <pre class="overflow-x-auto p-3 font-mono-tabular text-[11px] leading-relaxed dm-text">
        {renderedTokens}
      </pre>
    );
  }

  const flexFill = fillHeight || maxHeight.includes("flex-1");

  return (
    <div class={`relative ${flexFill ? "flex min-h-0 flex-1 flex-col" : ""}`}>
      <div class="mb-1.5 flex shrink-0 items-center justify-between gap-2">
        <span class="font-mono-tabular text-[10px] uppercase tracking-wider dm-text-muted">
          {isJson ? (rawMode ? "JSON" : t("common.jsonPretty")) : t("common.rawText")}
        </span>
        <div class="flex items-center gap-1.5">
          {isJson && (
            <fieldset class="dm-segmented" aria-label="JSON view mode">
              <button
                type="button"
                aria-pressed={!rawMode}
                onClick={() => setRawMode(false)}
                class={`rounded-[4px] px-2 py-0.5 font-mono-tabular text-[10px] font-medium transition ${
                  !rawMode
                    ? "bg-[var(--dm-surface)] dm-text shadow-[var(--dm-shadow-sm)]"
                    : "dm-text-muted hover:text-[var(--dm-text)]"
                }`}
              >
                {t("jsonEditor.pretty")}
              </button>
              <button
                type="button"
                aria-pressed={rawMode}
                onClick={() => setRawMode(true)}
                class={`rounded-[4px] px-2 py-0.5 font-mono-tabular text-[10px] font-medium transition ${
                  rawMode
                    ? "bg-[var(--dm-surface)] dm-text shadow-[var(--dm-shadow-sm)]"
                    : "dm-text-muted hover:text-[var(--dm-text)]"
                }`}
              >
                {t("jsonEditor.raw")}
              </button>
            </fieldset>
          )}
          <CopyButton text={display} />
        </div>
      </div>
      <pre
        class={`dm-code ${flexFill ? "min-h-0 flex-1" : maxHeight} overflow-auto p-3 font-mono-tabular text-[11px] leading-relaxed whitespace-pre-wrap break-all`}
      >
        {renderedTokens}
      </pre>
    </div>
  );
}
