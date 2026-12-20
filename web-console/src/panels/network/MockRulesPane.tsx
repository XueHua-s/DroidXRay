import { useEffect, useState } from "preact/hooks";
import { IconEdit, IconPlus, IconTrash, IconZap } from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import type { MockRule } from "../../transport";

export interface MockRuleDraft {
  ruleId: string;
  method: string;
  urlPattern: string;
  statusCode: number;
  delayMs: number;
  times: number;
  headersText: string;
  responseBody: string;
}

const DEFAULT_DRAFT: MockRuleDraft = {
  ruleId: "",
  method: "ANY",
  urlPattern: "/api/v1/",
  statusCode: 200,
  delayMs: 0,
  times: -1,
  headersText: JSON.stringify({ "Content-Type": "application/json" }, null, 2),
  responseBody: JSON.stringify({ ok: true, mockedBy: "DroidMCP" }, null, 2),
};

export function MockRulesPane({
  rules,
  initialDraft,
  busy,
  error,
  onClearError,
  onSaveRule,
  onDeleteRule,
  onClearAll,
}: {
  rules: MockRule[];
  initialDraft: MockRuleDraft | null;
  busy: boolean;
  error: string | null;
  onClearError: () => void;
  onSaveRule: (draft: MockRuleDraft) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<MockRuleDraft>(initialDraft ?? DEFAULT_DRAFT);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDraft) {
      setDraft(initialDraft);
      setValidationError(null);
    }
  }, [initialDraft]);

  const handleEdit = (rule: MockRule) => {
    setDraft({
      ruleId: rule.ruleId,
      method: rule.method,
      urlPattern: rule.urlPattern,
      statusCode: rule.statusCode,
      delayMs: rule.delayMs,
      times: rule.times,
      headersText: JSON.stringify(rule.responseHeaders ?? {}, null, 2),
      responseBody: rule.responseBody,
    });
    setValidationError(null);
  };

  const handleReset = () => {
    setDraft(DEFAULT_DRAFT);
    setValidationError(null);
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!draft.urlPattern.trim()) {
      setValidationError("urlPattern is required (substring or regex:...)");
      return;
    }
    try {
      if (draft.headersText.trim()) {
        const parsed = JSON.parse(draft.headersText);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          throw new Error("Response headers must be a JSON object");
        }
      }
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : "Invalid headers JSON");
      return;
    }
    setValidationError(null);
    await onSaveRule(draft);
  };

  return (
    <div class="grid h-full overflow-hidden lg:grid-cols-12">
      {/* Active Rules List */}
      <div class="flex flex-col overflow-hidden border-r border-[#1e2633] lg:col-span-6">
        <div class="flex items-center justify-between border-b border-[#1e2633] bg-[#10151e] px-3.5 py-2">
          <div class="flex items-center gap-2">
            <IconZap size={13} class="text-violet-300" />
            <span class="text-xs font-semibold text-zinc-200">
              Active Mock Rules ({rules.length})
            </span>
          </div>
          {rules.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onClearAll()}
              class="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
            >
              Clear All
            </button>
          )}
        </div>

        <div class="flex-1 overflow-y-auto p-3 space-y-2">
          {rules.length === 0 ? (
            <EmptyState
              title="No active HTTP mock rules"
              description="Create a rule on the right or click 'Create Mock' from any captured request to intercept OkHttp responses live."
            />
          ) : (
            rules.map((rule) => (
              <div
                key={rule.ruleId}
                class="rounded-md border border-[#222c3c] bg-[#0f131a] p-3 space-y-2"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <Badge tone="violet">{rule.ruleId}</Badge>
                      <Badge tone="cyan">{rule.method}</Badge>
                      <Badge tone={rule.statusCode >= 400 ? "rose" : "emerald"}>
                        HTTP {rule.statusCode}
                      </Badge>
                      {rule.delayMs > 0 && <Badge tone="amber">{rule.delayMs}ms delay</Badge>}
                    </div>
                    <div class="mt-1.5 break-all font-mono-tabular text-xs text-zinc-100">
                      {rule.urlPattern}
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEdit(rule)}
                      class="rounded border border-[#2a3444] bg-[#151b26] p-1 text-zinc-300 hover:border-zinc-500"
                      title="Edit rule"
                    >
                      <IconEdit size={12} />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onDeleteRule(rule.ruleId)}
                      class="rounded border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
                      title="Delete rule"
                    >
                      <IconTrash size={12} />
                    </button>
                  </div>
                </div>

                <div class="flex items-center justify-between border-t border-[#19212e] pt-1.5 font-mono-tabular text-[11px] text-zinc-400">
                  <span>hits: {rule.hitCount}</span>
                  <span>
                    remaining: {rule.remainingTimes < 0 ? "∞ (persistent)" : rule.remainingTimes}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Create / Edit Rule Editor */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        class="flex flex-col overflow-y-auto bg-[#0c1016] p-4 space-y-3 lg:col-span-6"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {draft.ruleId ? `Edit Rule: ${draft.ruleId}` : "Inject New Mock Rule"}
          </h3>
          <button
            type="button"
            onClick={handleReset}
            class="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
          >
            <IconPlus size={12} />
            New Blank Rule
          </button>
        </div>

        {(validationError || error) && (
          <ErrorBanner
            message={validationError ?? error ?? ""}
            onDismiss={() => {
              setValidationError(null);
              onClearError();
            }}
          />
        )}

        <div class="grid grid-cols-3 gap-2">
          <div>
            <label for="mock-method" class="block text-[11px] text-zinc-400">
              Method
            </label>
            <select
              id="mock-method"
              value={draft.method}
              onChange={(e) =>
                setDraft({ ...draft, method: (e.currentTarget as HTMLSelectElement).value })
              }
              class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2 py-1.5 font-mono-tabular text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
            >
              {["ANY", "GET", "POST", "PUT", "DELETE", "PATCH"].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label for="mock-status" class="block text-[11px] text-zinc-400">
              Status Code
            </label>
            <input
              id="mock-status"
              type="number"
              min={100}
              max={599}
              value={draft.statusCode}
              onInput={(e) =>
                setDraft({
                  ...draft,
                  statusCode: Number((e.currentTarget as HTMLInputElement).value),
                })
              }
              class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2 py-1.5 font-mono-tabular text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div>
            <label for="mock-rule-id" class="block text-[11px] text-zinc-400">
              Rule ID (optional)
            </label>
            <input
              id="mock-rule-id"
              type="text"
              value={draft.ruleId}
              placeholder="auto"
              onInput={(e) =>
                setDraft({ ...draft, ruleId: (e.currentTarget as HTMLInputElement).value })
              }
              class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2 py-1.5 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-violet-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label for="mock-url-pattern" class="block text-[11px] text-zinc-400">
            URL Pattern (substring match, or prefix with{" "}
            <code class="font-mono-tabular text-violet-300">regex:</code>)
          </label>
          <input
            id="mock-url-pattern"
            type="text"
            value={draft.urlPattern}
            onInput={(e) =>
              setDraft({ ...draft, urlPattern: (e.currentTarget as HTMLInputElement).value })
            }
            placeholder="/api/v1/profile or regex:.*/users/[0-9]+"
            class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label for="mock-delay-ms" class="block text-[11px] text-zinc-400">
              Delay (ms, 0–15000)
            </label>
            <input
              id="mock-delay-ms"
              type="number"
              min={0}
              max={15000}
              value={draft.delayMs}
              onInput={(e) =>
                setDraft({ ...draft, delayMs: Number((e.currentTarget as HTMLInputElement).value) })
              }
              class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2 py-1.5 font-mono-tabular text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div>
            <label for="mock-times" class="block text-[11px] text-zinc-400">
              Times (-1 = always, 1..N = countdown)
            </label>
            <input
              id="mock-times"
              type="number"
              min={-1}
              value={draft.times}
              onInput={(e) =>
                setDraft({ ...draft, times: Number((e.currentTarget as HTMLInputElement).value) })
              }
              class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2 py-1.5 font-mono-tabular text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label for="mock-headers" class="block text-[11px] text-zinc-400">
            Response Headers (JSON)
          </label>
          <textarea
            id="mock-headers"
            rows={3}
            value={draft.headersText}
            onInput={(e) =>
              setDraft({ ...draft, headersText: (e.currentTarget as HTMLTextAreaElement).value })
            }
            class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] p-2 font-mono-tabular text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
          />
        </div>

        <div>
          <label for="mock-body" class="block text-[11px] text-zinc-400">
            Response Body
          </label>
          <textarea
            id="mock-body"
            rows={7}
            value={draft.responseBody}
            onInput={(e) =>
              setDraft({ ...draft, responseBody: (e.currentTarget as HTMLTextAreaElement).value })
            }
            class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] p-2 font-mono-tabular text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
          />
        </div>

        <div class="flex justify-end pt-1">
          <button
            type="submit"
            disabled={busy}
            class="inline-flex items-center gap-1.5 rounded border border-violet-500/50 bg-violet-500/20 px-4 py-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/30 disabled:opacity-50"
          >
            <IconZap size={13} />
            {draft.ruleId ? "Update Mock Rule" : "Inject Mock Rule"}
          </button>
        </div>
      </form>
    </div>
  );
}
