import { IconKey, IconRefresh } from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import type { KvEngine, KvStoreDescriptor } from "../../transport";

export function KvStoreSidebar({
  engine,
  stores,
  selectedStore,
  loading,
  onSelectStore,
  onRefresh,
}: {
  engine: KvEngine;
  stores: KvStoreDescriptor[];
  selectedStore: string;
  loading: boolean;
  onSelectStore: (storeName: string) => void;
  onRefresh: () => void;
}) {
  const { locale, t } = useI18n();

  return (
    <aside class="dm-sidebar-pane flex h-full w-full flex-col overflow-hidden">
      <div class="flex items-center justify-between border-b dm-border px-3 py-2">
        <span class="dm-section-title">{ml(locale, "storesTitle", { count: stores.length })}</span>
        <button
          type="button"
          onClick={onRefresh}
          title={t("kv.refreshTitle")}
          aria-label={t("kv.refreshTitle")}
          class="dm-btn-ghost p-1"
        >
          <IconRefresh size={12} class={loading ? "animate-spin text-[var(--dm-accent)]" : ""} />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {stores.length === 0 ? (
          <div class="px-2 py-3 text-[11px] dm-text-muted">{t("kv.noStores")}</div>
        ) : (
          stores.map((store) => {
            const active = store.storeName === selectedStore;
            return (
              <button
                key={`${engine}:${store.storeName}`}
                type="button"
                onClick={() => onSelectStore(store.storeName)}
                title={store.note ? `${store.storeName} — ${store.note}` : store.storeName}
                class={`flex w-full items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs transition ${
                  active
                    ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)] font-medium text-[var(--dm-accent-text)]"
                    : "border-transparent dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
                }`}
              >
                <span class="flex min-w-0 items-center gap-1.5">
                  <IconKey
                    size={12}
                    class={active ? "shrink-0 text-[var(--dm-accent)]" : "shrink-0 dm-text-muted"}
                  />
                  <span class="truncate font-mono-tabular text-[11px]">{store.storeName}</span>
                </span>
                <span class="flex shrink-0 items-center gap-1">
                  {!store.available ? (
                    <Badge tone="warning">N/A</Badge>
                  ) : (
                    <Badge tone={active ? "info" : "neutral"}>
                      {store.entryCount !== null ? store.entryCount : "—"}
                    </Badge>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
