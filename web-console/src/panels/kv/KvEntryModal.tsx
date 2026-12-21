import { useEffect, useMemo, useState } from "preact/hooks";
import { JsonEditor } from "../../components/JsonEditor";
import { Modal } from "../../components/Modal";
import { Badge, ErrorBanner } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { KvEngine, KvEntry, KvValueType } from "../../transport";

const ALL_VALUE_TYPES: KvValueType[] = [
  "STRING",
  "INT",
  "LONG",
  "FLOAT",
  "DOUBLE",
  "BOOLEAN",
  "STRING_SET",
];

function inferInitialType(entry: KvEntry | null, engine: KvEngine): KvValueType {
  if (!entry) {
    return "STRING";
  }
  const upper = (entry.valueType ?? "").toUpperCase();
  if (ALL_VALUE_TYPES.includes(upper as KvValueType)) {
    // Android `SharedPreferences.Editor` has `putFloat` (32-bit) only—no native 64-bit `putDouble`.
    if (upper === "DOUBLE" && engine === "SP") {
      return "FLOAT";
    }
    return upper as KvValueType;
  }
  if (typeof entry.value === "boolean") {
    return "BOOLEAN";
  }
  if (typeof entry.value === "number") {
    return Number.isInteger(entry.value) ? "INT" : "FLOAT";
  }
  if (Array.isArray(entry.value)) {
    return "STRING_SET";
  }
  return "STRING";
}

function initialValueText(entry: KvEntry | null): string {
  if (!entry) {
    return "";
  }
  // MMKV stores raw untagged bytes on disk (`value === null`); seed STRING edits from its UTF-8 candidate.
  if (
    entry.typeHint === "raw_mmkv" &&
    entry.candidates?.utf8 !== undefined &&
    entry.candidates?.utf8 !== null
  ) {
    return entry.candidates.utf8;
  }
  if (Array.isArray(entry.value)) {
    return entry.value.join("\n");
  }
  if (entry.value === null || entry.value === undefined) {
    return "";
  }
  return String(entry.value);
}

export function KvEntryModal({
  open,
  engine,
  storeName,
  entry,
  saving,
  onSave,
  onClose,
}: {
  open: boolean;
  engine: KvEngine;
  storeName: string;
  entry: KvEntry | null;
  saving: boolean;
  onSave: (key: string, valueType: KvValueType, value: unknown) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [keyName, setKeyName] = useState("");
  const [valueType, setValueType] = useState<KvValueType>("STRING");
  const [rawValue, setRawValue] = useState("");
  const [boolValue, setBoolValue] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKeyName(entry?.key ?? "");
      const inferred = inferInitialType(entry, engine);
      setValueType(inferred);
      setRawValue(initialValueText(entry));
      setBoolValue(entry?.value === true || entry?.candidates?.bool === true);
      setValidationError(null);
    }
  }, [open, entry, engine]);

  const setItemCount = useMemo(
    () => rawValue.split(/\r?\n/).filter((s) => s.trim().length > 0).length,
    [rawValue],
  );

  const submitEntry = async () => {
    if (saving) {
      return;
    }
    const trimmedKey = keyName.trim();
    if (!trimmedKey) {
      setValidationError(t("kv.keyRequired"));
      return;
    }
    if (engine === "SP" && valueType === "DOUBLE") {
      setValidationError(t("kv.spDoubleError"));
      return;
    }

    let coerced: unknown = rawValue;
    if (valueType === "BOOLEAN") {
      coerced = boolValue;
    } else if (valueType === "INT" || valueType === "LONG") {
      const n = Number(rawValue.trim());
      if (!rawValue.trim() || !Number.isInteger(n)) {
        setValidationError(t("kv.invalidInt", { type: valueType }));
        return;
      }
      coerced = n;
    } else if (valueType === "FLOAT" || valueType === "DOUBLE") {
      const n = Number(rawValue.trim());
      if (!rawValue.trim() || Number.isNaN(n)) {
        setValidationError(t("kv.invalidNumber", { type: valueType }));
        return;
      }
      coerced = n;
    } else if (valueType === "STRING_SET") {
      coerced = rawValue
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    }

    setValidationError(null);
    await onSave(trimmedKey, valueType, coerced);
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    void submitEntry();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={entry ? t("kv.editModalTitle", { engine }) : t("kv.addModalTitle", { engine })}
      subtitle={t("kv.targetStore", { storeName })}
      maxWidth="max-w-xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} class="space-y-3.5">
        {validationError && (
          <ErrorBanner message={validationError} onDismiss={() => setValidationError(null)} />
        )}

        <div>
          <label for="kv-entry-key" class="block text-xs font-medium dm-text">
            {t("kv.colKey")}
          </label>
          <input
            id="kv-entry-key"
            type="text"
            value={keyName}
            disabled={entry !== null}
            onInput={(e) => setKeyName((e.currentTarget as HTMLInputElement).value)}
            placeholder={t("kv.keyPlaceholder")}
            class="dm-input mt-1 w-full px-2.5 py-1.5 font-mono-tabular text-xs"
          />
        </div>

        <div>
          <div class="block text-xs font-medium dm-text">{t("kv.valueType")}</div>
          <div class="mt-1.5 grid grid-cols-4 gap-1.5">
            {ALL_VALUE_TYPES.map((vt) => {
              const disabled = engine === "SP" && vt === "DOUBLE";
              const active = valueType === vt;
              return (
                <button
                  key={vt}
                  type="button"
                  disabled={disabled}
                  title={disabled ? t("kv.spDoubleDisabled") : undefined}
                  onClick={() => setValueType(vt)}
                  class={
                    disabled
                      ? "cursor-not-allowed rounded-md border dm-border bg-[var(--dm-subtle)] px-2 py-1 font-mono-tabular text-[10px] font-medium dm-text-muted line-through opacity-55"
                      : `dm-chip justify-center px-2 py-1 font-mono-tabular text-[10px] font-medium ${
                          active ? "dm-chip-active font-semibold" : ""
                        }`
                  }
                >
                  {vt}
                </button>
              );
            })}
          </div>
          {engine === "SP" && <p class="mt-1 text-[10px] dm-text-muted">{t("kv.spDoubleNote")}</p>}
        </div>

        {valueType === "STRING" ? (
          <JsonEditor
            id="kv-entry-value"
            label={t("kv.value")}
            value={rawValue}
            onChange={setRawValue}
            defaultValue={initialValueText(entry)}
            onSubmitShortcut={() => void submitEntry()}
            shortcutHint="⌘/Ctrl+↵"
            allowPlainText
            minHeightClass="min-h-[180px]"
          />
        ) : valueType === "STRING_SET" ? (
          <div>
            <div class="flex items-center justify-between gap-2">
              <label for="kv-entry-value" class="block text-xs font-medium dm-text">
                {t("kv.itemsPerLine")}
              </label>
              <Badge tone="neutral">{t("kv.setItemCount", { count: setItemCount })}</Badge>
            </div>
            <textarea
              id="kv-entry-value"
              rows={5}
              spellcheck={false}
              value={rawValue}
              onInput={(e) => setRawValue((e.currentTarget as HTMLTextAreaElement).value)}
              class="dm-input mt-1 w-full bg-[var(--dm-code-bg)] p-2.5 font-mono-tabular text-xs"
            />
          </div>
        ) : valueType === "BOOLEAN" ? (
          <div>
            <div class="block text-xs font-medium dm-text">{t("kv.value")}</div>
            <div id="kv-entry-value" class="mt-1.5 flex items-center gap-2">
              {[true, false].map((val) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setBoolValue(val)}
                  class={`dm-chip px-3 py-1.5 font-mono-tabular text-xs font-medium ${
                    boolValue === val ? "dm-chip-active font-semibold" : ""
                  }`}
                >
                  {String(val)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <label for="kv-entry-value" class="block text-xs font-medium dm-text">
              {t("kv.value")}
            </label>
            <input
              id="kv-entry-value"
              type="text"
              value={rawValue}
              onInput={(e) => setRawValue((e.currentTarget as HTMLInputElement).value)}
              class="dm-input mt-1 w-full px-2.5 py-1.5 font-mono-tabular text-xs"
            />
          </div>
        )}

        <div class="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} class="dm-btn px-3 py-1.5 text-xs">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={saving} class="dm-btn-primary px-3.5 py-1.5 text-xs">
            {saving ? t("common.saving") : t("kv.commitSet")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
