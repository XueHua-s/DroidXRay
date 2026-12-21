import { useCallback, useEffect, useState } from "preact/hooks";
import { IconEdit, IconPlus, IconTrash, IconZap } from "../../components/Icons";
import { JsonEditor } from "../../components/JsonEditor";
import { validateJson } from "../../components/jsonHighlight";
import { ConfirmModal } from "../../components/Modal";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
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

/**
 * Split-pane OkHttp live mock rules manager combining active rule cards with the
 * rule injection/update form.
 *
 * Kept cohesive in one module because card selection (`draft.ruleId === rule.ruleId`),
 * rule-to-draft hydration, and `JsonEditor` reset baselines (`baseline`) all operate on
 * the same `MockRuleDraft` lifecycle.
 */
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
  const seed = initialDraft ?? DEFAULT_DRAFT;
  const [draft, setDraft] = useState<MockRuleDraft>(seed);
  const [baseline, setBaseline] = useState(() => ({
    headersText: seed.headersText,
    responseBody: seed.responseBody,
  }));
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Atomically sync `draft`, `JsonEditor` reset `baseline`, and error state on rule load/reset.
  const loadDraft = useCallback((next: MockRuleDraft) => {
    setDraft(next);
    setBaseline({ headersText: next.headersText, responseBody: next.responseBody });
    setValidationError(null);
  }, []);

  useEffect(() => {
    if (initialDraft) {
      loadDraft(initialDraft);
    }
  }, [initialDraft, loadDraft]);

  const handleEdit = (rule: MockRule) => {
    loadDraft({
      ruleId: rule.ruleId,
      method: rule.method,
      urlPattern: rule.urlPattern,
      statusCode: rule.statusCode,
      delayMs: rule.delayMs,
      times: rule.times,
      headersText: JSON.stringify(rule.responseHeaders ?? {}, null, 2),
      responseBody: rule.responseBody,
    });
  };

  const submitDraft = useCallback(async () => {
    if (busy) {
      return;
    }
    if (!draft.urlPattern.trim()) {
      setValidationError(t("mock.urlPatternRequired"));
      return;
    }
    if (draft.headersText.trim()) {
      const check = validateJson(draft.headersText, true);
      if (!check.valid) {
        setValidationError(
          check.notObject
            ? t("mock.headersMustBeObject")
            : (check.error ?? t("mock.invalidHeadersJson")),
        );
        return;
      }
    }
    setValidationError(null);
    await onSaveRule(draft);
  }, [busy, draft, onSaveRule, t]);

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    void submitDraft();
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

      <div class="flex-1 space-y-2.5 overflow-y-auto p-3">
        {rules.length === 0 ? (
          <EmptyState title={t("mock.emptyTitle")} description={t("mock.emptyDesc")} />
        ) : (
          rules.map((rule) => {
            const isEditing = Boolean(draft.ruleId && draft.ruleId === rule.ruleId);
            return (
              <div
                key={rule.ruleId}
                class={`dm-card space-y-2 p-3 transition ${
                  isEditing
                    ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)] ring-1 ring-[var(--dm-selected-border)]"
                    : ""
                }`}
              >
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
                  <div class="flex shrink-0 items-center gap-1">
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
                        rule.remainingTimes < 0
                          ? t("mock.persistent")
                          : String(rule.remainingTimes),
                    })}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const editorPane = (
    <form onSubmit={handleSubmit} class="dm-app flex h-full min-h-0 flex-col overflow-hidden">
      <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <div class="flex shrink-0 items-center justify-between">
          <h3 class="dm-section-title">
            {draft.ruleId
              ? t("mock.editRuleTitle", { ruleId: draft.ruleId })
              : t("mock.newRuleTitle")}
          </h3>
          <button
            type="button"
            onClick={() => loadDraft(DEFAULT_DRAFT)}
            class="dm-btn-ghost px-2 py-1 text-[11px]"
          >
            <IconPlus size={12} />
            {t("mock.newBlank")}
          </button>
        </div>

        {(validationError || error) && (
          <div class="shrink-0">
            <ErrorBanner
              message={validationError ?? error ?? ""}
              onDismiss={() => {
                setValidationError(null);
                onClearError();
              }}
            />
          </div>
        )}

        <div class="grid shrink-0 grid-cols-3 gap-2">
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

        <div class="shrink-0">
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

        <div class="grid shrink-0 grid-cols-2 gap-2">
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

        <div class="shrink-0">
          <JsonEditor
            id="mock-headers"
            label={t("mock.responseHeaders")}
            value={draft.headersText}
            onChange={(v) => setDraft({ ...draft, headersText: v })}
            defaultValue={baseline.headersText}
            onSubmitShortcut={() => void submitDraft()}
            requireObject
            minHeightClass="min-h-[120px]"
          />
        </div>

        <div class="flex min-h-[190px] flex-1 flex-col">
          <JsonEditor
            id="mock-body"
            label={t("mock.responseBody")}
            value={draft.responseBody}
            onChange={(v) => setDraft({ ...draft, responseBody: v })}
            defaultValue={baseline.responseBody}
            onSubmitShortcut={() => void submitDraft()}
            allowPlainText
            fillHeight
            minHeightClass="min-h-[170px]"
            shortcutHint="⌘/Ctrl+↵"
          />
        </div>
      </div>

      <div class="flex shrink-0 items-center justify-end border-t border-[var(--dm-border)] bg-[var(--dm-surface)] px-4 py-2.5">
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
        description={t("mock.confirmClearAll", { count: rules.length })}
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
