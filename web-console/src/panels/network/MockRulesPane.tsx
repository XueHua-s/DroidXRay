import { useEffect, useState } from "preact/hooks";
import { IconEdit, IconPlus, IconTrash, IconZap } from "../../components/Icons";
import { Badge, ConfirmModal, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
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
  responseBody: JSON.stringify({ ok: true, mockedBy: "DroidXRay" }, null, 2),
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
  const { t } = useI18n();
  const [draft, setDraft] = useState<MockRuleDraft>(initialDraft ?? DEFAULT_DRAFT);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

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
      setValidationError(t("mock.urlPatternRequired"));
      return;
    }
    try {
      if (draft.headersText.trim()) {
        const parsed = JSON.parse(draft.headersText);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          throw new Error(t("mock.headersMustBeObject"));
        }
      }
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : t("mock.invalidHeadersJson"));
      return;
    }
    setValidationError(null);
    await onSaveRule(draft);
  };

  const rulesListPane = (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      <div class="dm-subbar flex items-center justify-between border-b px-3.5 py-2">
        <div class="flex items-center gap-2">
          <IconZap size={13} class="text-[var(--dm-purple-dot)]" />
          <span class="text-xs font-semibold dm-text">
            {t("mock.activeRules", { count: rules.length })}
          </span>
        </div>
        {rules.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmClearOpen(true)}
            class="dm-btn-danger px-2 py-1 text-[11px]"
          >
            {t("mock.clearAll")}
          </button>
        )}
      </div>

      <div class="flex-1 overflow-y-auto p-3 space-y-2.5">
        {rules.length === 0 ? (
          <EmptyState title={t("mock.emptyTitle")} description={t("mock.emptyDesc")} />
        ) : (
          rules.map((rule) => (
            <div key={rule.ruleId} class="dm-card p-3 space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <Badge tone="purple">{rule.ruleId}</Badge>
                    <Badge tone="info">{rule.method}</Badge>
                    <Badge tone={rule.statusCode >= 400 ? "danger" : "success"}>
                      HTTP {rule.statusCode}
                    </Badge>
                    {rule.delayMs > 0 && (
                      <Badge tone="warning">{t("mock.delayBadge", { ms: rule.delayMs })}</Badge>
                    )}
                  </div>
                  <div class="mt-1.5 break-all font-mono-tabular text-xs dm-text">
                    {rule.urlPattern}
                  </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEdit(rule)}
                    class="dm-btn p-1.5"
                    title={t("common.edit")}
                    aria-label={t("common.edit")}
                  >
                    <IconEdit size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onDeleteRule(rule.ruleId)}
                    class="dm-btn-danger p-1.5"
                    title={t("common.delete")}
                    aria-label={t("common.delete")}
                  >
                    <IconTrash size={12} />
                  </button>
                </div>
              </div>

              <div class="flex items-center justify-between border-t border-[var(--dm-border)] pt-1.5 font-mono-tabular text-[11px] dm-text-secondary">
                <span>{t("mock.hits", { count: rule.hitCount })}</span>
                <span>
                  {t("mock.remaining", {
                    value:
                      rule.remainingTimes < 0 ? t("mock.persistent") : String(rule.remainingTimes),
                  })}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const editorPane = (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      class="dm-app flex h-full flex-col overflow-y-auto p-4 space-y-3"
    >
      <div class="flex items-center justify-between">
        <h3 class="dm-section-title">
          {draft.ruleId
            ? t("mock.editRuleTitle", { ruleId: draft.ruleId })
            : t("mock.newRuleTitle")}
        </h3>
        <button type="button" onClick={handleReset} class="dm-btn-ghost px-2 py-1 text-[11px]">
          <IconPlus size={12} />
          {t("mock.newBlank")}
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
          <label for="mock-method" class="block text-[11px] dm-text-secondary">
            {t("mock.method")}
          </label>
          <select
            id="mock-method"
            value={draft.method}
            onChange={(e) =>
              setDraft({ ...draft, method: (e.currentTarget as HTMLSelectElement).value })
            }
            class="dm-input mt-1 w-full px-2 py-1.5 font-mono-tabular text-xs"
          >
            {["ANY", "GET", "POST", "PUT", "DELETE", "PATCH"].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label for="mock-status" class="block text-[11px] dm-text-secondary">
            {t("mock.statusCode")}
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
            class="dm-input mt-1 w-full px-2 py-1.5 font-mono-tabular text-xs"
          />
        </div>
        <div>
          <label for="mock-rule-id" class="block text-[11px] dm-text-secondary">
            {t("mock.ruleIdOptional")}
          </label>
          <input
            id="mock-rule-id"
            type="text"
            value={draft.ruleId}
            placeholder={t("common.auto")}
            onInput={(e) =>
              setDraft({ ...draft, ruleId: (e.currentTarget as HTMLInputElement).value })
            }
            class="dm-input mt-1 w-full px-2 py-1.5 font-mono-tabular text-xs"
          />
        </div>
      </div>

      <div>
        <label for="mock-url-pattern" class="block text-[11px] dm-text-secondary">
          {t("mock.urlPattern")}
        </label>
        <input
          id="mock-url-pattern"
          type="text"
          value={draft.urlPattern}
          onInput={(e) =>
            setDraft({ ...draft, urlPattern: (e.currentTarget as HTMLInputElement).value })
          }
          placeholder={t("mock.urlPatternPlaceholder")}
          class="dm-input mt-1 w-full px-2.5 py-1.5 font-mono-tabular text-xs"
        />
      </div>

      <div class="grid grid-cols-2 gap-2">
        <div>
          <label for="mock-delay-ms" class="block text-[11px] dm-text-secondary">
            {t("mock.delayMs")}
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
            class="dm-input mt-1 w-full px-2 py-1.5 font-mono-tabular text-xs"
          />
        </div>
        <div>
          <label for="mock-times" class="block text-[11px] dm-text-secondary">
            {t("mock.times")}
          </label>
          <input
            id="mock-times"
            type="number"
            min={-1}
            value={draft.times}
            onInput={(e) =>
              setDraft({ ...draft, times: Number((e.currentTarget as HTMLInputElement).value) })
            }
            class="dm-input mt-1 w-full px-2 py-1.5 font-mono-tabular text-xs"
          />
        </div>
      </div>

      <div>
        <label for="mock-headers" class="block text-[11px] dm-text-secondary">
          {t("mock.responseHeaders")}
        </label>
        <textarea
          id="mock-headers"
          rows={3}
          value={draft.headersText}
          onInput={(e) =>
            setDraft({ ...draft, headersText: (e.currentTarget as HTMLTextAreaElement).value })
          }
          class="dm-input mt-1 w-full p-2 font-mono-tabular text-xs"
        />
      </div>

      <div>
        <label for="mock-body" class="block text-[11px] dm-text-secondary">
          {t("mock.responseBody")}
        </label>
        <textarea
          id="mock-body"
          rows={7}
          value={draft.responseBody}
          onInput={(e) =>
            setDraft({ ...draft, responseBody: (e.currentTarget as HTMLTextAreaElement).value })
          }
          class="dm-input mt-1 w-full p-2 font-mono-tabular text-xs"
        />
      </div>

      <div class="flex justify-end pt-1">
        <button type="submit" disabled={busy} class="dm-btn-primary px-4 py-1.5 text-xs">
          <IconZap size={13} />
          {draft.ruleId ? t("mock.updateRule") : t("mock.injectRule")}
        </button>
      </div>
    </form>
  );

  return (
    <>
      <SplitPane
        storageKey="network-mocks"
        defaultRatio={0.46}
        minFirstPx={260}
        minSecondPx={300}
        first={rulesListPane}
        second={editorPane}
      />
      <ConfirmModal
        open={confirmClearOpen}
        danger
        busy={busy}
        title={t("mock.clearAll")}
        description={`${t("mock.activeRules", { count: rules.length })} — remove all active HTTP mock rules?`}
        confirmLabel={t("mock.clearAll")}
        onConfirm={async () => {
          await onClearAll();
          setConfirmClearOpen(false);
        }}
        onClose={() => setConfirmClearOpen(false)}
      />
    </>
  );
}
