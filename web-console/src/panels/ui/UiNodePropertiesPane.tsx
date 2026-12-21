import { useMemo, useState } from "preact/hooks";
import { IconCheck, IconCode, IconCopy, IconTerminal } from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { copyTextToClipboard, type UiNode } from "../../transport";
import { computeTapCommand, serializeNodeForCopy, uiMl } from "./uiTreeHelpers";

function MiniCopy({
  text,
  label,
  title,
  icon = "copy",
}: {
  text: string;
  label?: string;
  title?: string;
  icon?: "copy" | "code" | "terminal";
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const onClick = async (e: MouseEvent) => {
    e.stopPropagation();
    if (await copyTextToClipboard(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    }
  };

  const Icon = icon === "code" ? IconCode : icon === "terminal" ? IconTerminal : IconCopy;
  const tip = copied ? t("common.copied") : (title ?? label ?? t("common.copy"));

  return (
    <button
      type="button"
      onClick={(e) => void onClick(e)}
      title={tip}
      aria-label={tip}
      class="dm-btn shrink-0 px-1.5 py-0.5 font-mono-tabular text-[10px]"
    >
      {copied ? (
        <IconCheck size={11} class="text-[var(--dm-success-dot)]" />
      ) : (
        <Icon size={11} class="dm-text-muted" />
      )}
      {label && <span>{copied ? t("common.copied") : label}</span>}
    </button>
  );
}

function CopyField({
  label,
  value,
  valueClass = "dm-text",
  codeBox = false,
}: {
  label: string;
  value: string;
  valueClass?: string;
  codeBox?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div>
      <div class="flex items-center justify-between gap-2">
        <dt class="text-[10px] font-medium dm-text-muted">{label}</dt>
        <MiniCopy text={value} title={`${t("common.copy")} ${label}`} />
      </div>
      <dd
        class={
          codeBox ? `dm-code mt-1 break-all p-1.5 ${valueClass}` : `mt-0.5 break-all ${valueClass}`
        }
      >
        {value}
      </dd>
    </div>
  );
}

export function UiNodePropertiesPane({ node }: { node: UiNode | null }) {
  const { t, locale } = useI18n();
  const tap = useMemo(() => (node ? computeTapCommand(node.bounds) : null), [node]);
  const nodeJson = useMemo(() => (node ? serializeNodeForCopy(node) : ""), [node]);

  return (
    <div class="dm-sidebar-pane flex h-full flex-col overflow-hidden">
      <div class="dm-subbar flex h-8 shrink-0 items-center justify-between gap-2 border-b px-3">
        <h3 class="dm-section-title truncate">{t("ui.nodeProperties")}</h3>
        {node && (
          <MiniCopy text={nodeJson} label="JSON" title={`${t("common.copy")} JSON`} icon="code" />
        )}
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-3">
        {!node ? (
          <div class="text-xs dm-text-muted">{t("ui.selectNodeHint")}</div>
        ) : (
          <div class="space-y-3">
            {/* 1-Click Quick-Copy Pills */}
            {(node.testTag || node.resourceId || node.text || tap) && (
              <div class="flex flex-wrap gap-1.5 border-b dm-border pb-2.5">
                {node.testTag && <MiniCopy text={node.testTag} label="testTag" />}
                {node.resourceId && <MiniCopy text={node.resourceId} label="resourceId" />}
                {node.text && <MiniCopy text={node.text} label="text" />}
                {tap && (
                  <MiniCopy
                    text={tap.cmd}
                    label={uiMl(locale, "tapCmd")}
                    title={tap.cmd}
                    icon="terminal"
                  />
                )}
              </div>
            )}

            <dl class="space-y-2.5 font-mono-tabular text-[11px]">
              <div>
                <dt class="text-[10px] font-medium dm-text-muted">{t("ui.frameworkType")}</dt>
                <dd class="mt-0.5 flex flex-wrap items-center gap-1.5 dm-text">
                  <Badge tone={node.framework === "compose" ? "info" : "success"}>
                    {node.framework}
                  </Badge>
                  <span class="break-all font-medium">{node.role || node.className || "—"}</span>
                </dd>
              </div>

              {node.testTag && (
                <CopyField
                  label="testTag"
                  value={node.testTag}
                  valueClass="text-[var(--dm-purple-text)]"
                />
              )}
              {node.resourceId && (
                <CopyField
                  label="resourceId"
                  value={node.resourceId}
                  valueClass="text-[var(--dm-info-text)]"
                />
              )}
              {node.text && (
                <CopyField
                  label="text"
                  value={node.text}
                  valueClass="text-[var(--dm-success-text)]"
                  codeBox
                />
              )}
              {node.contentDescription && (
                <CopyField label="contentDescription" value={node.contentDescription} />
              )}

              <div>
                <dt class="text-[10px] font-medium dm-text-muted">{t("ui.screenBounds")}</dt>
                <dd class="mt-0.5 dm-text">
                  {node.bounds ? `[${node.bounds.join(", ")}]` : "—"}
                  {node.bounds && (
                    <span class="ml-1.5 dm-text-muted">
                      ({node.bounds[2] - node.bounds[0]}×{node.bounds[3] - node.bounds[1]})
                    </span>
                  )}
                </dd>
              </div>

              {tap && (
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <dt class="text-[10px] font-medium dm-text-muted">{uiMl(locale, "tapCmd")}</dt>
                    <MiniCopy text={tap.cmd} title={tap.cmd} icon="terminal" />
                  </div>
                  <dd class="dm-code mt-1 break-all px-2 py-1 text-[10px] text-[var(--dm-accent-text)]">
                    {tap.cmd}
                  </dd>
                </div>
              )}

              <div>
                <dt class="text-[10px] font-medium dm-text-muted">{t("ui.stateFlags")}</dt>
                <dd class="mt-1 flex flex-wrap gap-1">
                  {node.visible && <Badge tone="success">{t("ui.flagVisible")}</Badge>}
                  {node.clickable && <Badge tone="info">{t("ui.flagClickable")}</Badge>}
                  {node.enabled !== false && <Badge tone="neutral">{t("ui.flagEnabled")}</Badge>}
                  {node.selected && <Badge tone="warning">{t("ui.flagSelected")}</Badge>}
                  {node.focused && <Badge tone="purple">{t("ui.flagFocused")}</Badge>}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
