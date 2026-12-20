import { useEffect, useState } from "preact/hooks";
import { ErrorBanner, Modal } from "../../components/ShellPrimitives";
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

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const trimmedKey = keyName.trim();
    if (!trimmedKey) {
      setValidationError("Key name is required.");
      return;
    }
    if (engine === "SP" && valueType === "DOUBLE") {
      setValidationError("SharedPreferences does not natively support DOUBLE.");
      return;
    }

    let coerced: unknown = rawValue;
    if (valueType === "BOOLEAN") {
      coerced = boolValue;
    } else if (valueType === "INT" || valueType === "LONG") {
      const n = Number(rawValue.trim());
      if (!rawValue.trim() || !Number.isInteger(n)) {
        setValidationError(`Value must be a valid integer for ${valueType}.`);
        return;
      }
      coerced = n;
    } else if (valueType === "FLOAT" || valueType === "DOUBLE") {
      const n = Number(rawValue.trim());
      if (!rawValue.trim() || Number.isNaN(n)) {
        setValidationError(`Value must be a valid number for ${valueType}.`);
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={entry ? `Edit KV Entry (${engine})` : `Add KV Entry (${engine})`}
      subtitle={`Target store: ${storeName}`}
      maxWidth="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} class="space-y-3.5">
        {validationError && (
          <ErrorBanner message={validationError} onDismiss={() => setValidationError(null)} />
        )}

        <div>
          <label for="kv-entry-key" class="block text-xs font-medium text-zinc-300">
            Key
          </label>
          <input
            id="kv-entry-key"
            type="text"
            value={keyName}
            disabled={entry !== null}
            onInput={(e) => setKeyName((e.currentTarget as HTMLInputElement).value)}
            placeholder="e.g. refresh_token or feature_flag_v2"
            class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-100 disabled:opacity-60 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <div class="block text-xs font-medium text-zinc-300">Value Type</div>
          <div class="mt-1.5 grid grid-cols-4 gap-1.5">
            {ALL_VALUE_TYPES.map((vt) => {
              const disabled = engine === "SP" && vt === "DOUBLE";
              const active = valueType === vt;
              return (
                <button
                  key={vt}
                  type="button"
                  disabled={disabled}
                  title={
                    disabled
                      ? "SharedPreferences does not natively support DOUBLE (use FLOAT/STRING or DataStore/MMKV)"
                      : undefined
                  }
                  onClick={() => setValueType(vt)}
                  class={`rounded border px-2 py-1 font-mono-tabular text-[10px] font-medium transition ${
                    disabled
                      ? "cursor-not-allowed border-[#1a202c] bg-[#0c0f15] text-zinc-600 line-through"
                      : active
                        ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                        : "border-[#253042] bg-[#131924] text-zinc-300 hover:border-zinc-500"
                  }`}
                >
                  {vt}
                </button>
              );
            })}
          </div>
          {engine === "SP" && (
            <p class="mt-1 text-[10px] text-zinc-500">
              Note: <code class="font-mono-tabular">DOUBLE</code> is disabled on SharedPreferences.
            </p>
          )}
        </div>

        <div>
          <label for="kv-entry-value" class="block text-xs font-medium text-zinc-300">
            {valueType === "STRING_SET" ? "Items (one string per line)" : "Value"}
          </label>
          {valueType === "BOOLEAN" ? (
            <div id="kv-entry-value" class="mt-1.5 flex items-center gap-3">
              {[true, false].map((val) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setBoolValue(val)}
                  class={`rounded border px-3 py-1.5 font-mono-tabular text-xs font-medium ${
                    boolValue === val
                      ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                      : "border-[#253042] bg-[#131924] text-zinc-400"
                  }`}
                >
                  {String(val)}
                </button>
              ))}
            </div>
          ) : valueType === "STRING_SET" || valueType === "STRING" ? (
            <textarea
              id="kv-entry-value"
              rows={4}
              value={rawValue}
              onInput={(e) => setRawValue((e.currentTarget as HTMLTextAreaElement).value)}
              class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] p-2.5 font-mono-tabular text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          ) : (
            <input
              id="kv-entry-value"
              type="text"
              value={rawValue}
              onInput={(e) => setRawValue((e.currentTarget as HTMLInputElement).value)}
              class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          )}
        </div>

        <div class="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            class="rounded border border-[#2a3444] bg-[#151b26] px-3 py-1.5 text-xs text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            class="rounded border border-emerald-500/45 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Commit SET"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
