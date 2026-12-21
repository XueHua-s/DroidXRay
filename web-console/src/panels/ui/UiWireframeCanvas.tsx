import { useMemo } from "preact/hooks";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { UiNode } from "../../transport";

export interface IndexedUiNode {
  key: string;
  node: UiNode;
  depth: number;
}

interface DrawableUiNode {
  key: string;
  node: UiNode;
  l: number;
  t: number;
  w: number;
  h: number;
}

export function flattenUiNodes(roots: UiNode[]): IndexedUiNode[] {
  const list: IndexedUiNode[] = [];
  const walk = (node: UiNode, path: string, depth: number) => {
    list.push({ key: path, node, depth });
    const children = node.children ?? [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child) {
        walk(child, `${path}.${i}`, depth + 1);
      }
    }
  };
  for (let i = 0; i < roots.length; i++) {
    const root = roots[i];
    if (root) {
      walk(root, String(i), 0);
    }
  }
  return list;
}

function shortNodeTitle(node: UiNode): string {
  if (node.testTag) {
    return `#${node.testTag}`;
  }
  if (node.role) {
    return node.role;
  }
  if (node.className) {
    const parts = node.className.split(".");
    return parts[parts.length - 1] ?? node.className;
  }
  return node.framework === "compose" ? "ComposeNode" : "View";
}

export function UiWireframeCanvas({
  flatNodes,
  selectedKey,
  hoveredKey,
  onSelect,
  onHover,
}: {
  flatNodes: IndexedUiNode[];
  selectedKey: string | null;
  hoveredKey: string | null;
  onSelect: (key: string) => void;
  onHover: (key: string | null) => void;
}) {
  const { t } = useI18n();

  const { width, height, drawable } = useMemo(() => {
    let maxR = 1080;
    let maxB = 1920;
    let foundBounds = false;
    const valid: DrawableUiNode[] = [];

    for (const item of flatNodes) {
      const b = item.node.bounds;
      if (b?.length !== 4) {
        continue;
      }
      const [l, top, r, bot] = b;
      const w = r - l;
      const h = bot - top;
      if (w <= 0 || h <= 0) {
        continue;
      }
      if (!foundBounds) {
        maxR = r;
        maxB = bot;
        foundBounds = true;
      } else {
        if (r > maxR) maxR = r;
        if (bot > maxB) maxB = bot;
      }
      valid.push({ key: item.key, node: item.node, l, t: top, w, h });
    }
    return {
      width: Math.max(320, maxR),
      height: Math.max(480, maxB),
      drawable: valid,
    };
  }, [flatNodes]);

  const activeItem = useMemo(() => {
    const targetKey = hoveredKey ?? selectedKey;
    if (!targetKey) {
      return null;
    }
    return drawable.find((d) => d.key === targetKey) ?? null;
  }, [drawable, hoveredKey, selectedKey]);

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      {/* Canvas Header & Legend */}
      <div class="dm-subbar flex w-full shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5 font-mono-tabular text-[10px]">
        <span
          class="min-w-0 truncate font-medium dm-text-secondary"
          title={t("ui.wireframeCanvas", { width, height })}
        >
          {t("ui.wireframeCanvas", { width, height })}
        </span>
        <div class="flex shrink-0 items-center gap-2.5">
          <span class="inline-flex items-center gap-1 whitespace-nowrap dm-text-secondary">
            <span class="h-2 w-2 rounded-[2px] border border-[var(--dm-info-dot)] bg-[var(--dm-info-bg)]" />
            Compose
          </span>
          <span class="inline-flex items-center gap-1 whitespace-nowrap dm-text-secondary">
            <span class="h-2 w-2 rounded-[2px] border border-[var(--dm-success-dot)] bg-[var(--dm-success-bg)]" />
            View
          </span>
        </div>
      </div>

      {/* Dot-Grid Device Viewport Stage */}
      <div
        class="relative flex flex-1 flex-col items-center justify-center overflow-auto p-4"
        style={{
          backgroundImage: "radial-gradient(var(--dm-border-strong) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      >
        {/* Subtle Phone Bezel Frame */}
        <div class="flex h-full max-h-[600px] max-w-full flex-col items-center rounded-[22px] border border-[var(--dm-border-strong)] bg-[var(--dm-surface)] p-2 shadow-[var(--dm-shadow-md)]">
          {/* Top Earpiece Pill */}
          <div
            class="mb-1.5 h-1 w-10 shrink-0 rounded-full bg-[var(--dm-border-strong)]"
            aria-hidden="true"
          />

          {/* Interactive Screen Surface */}
          <div
            class="relative flex-1 min-h-[240px] max-w-full overflow-hidden rounded-[12px] border dm-border bg-[var(--dm-code-bg)]"
            style={{ aspectRatio: `${width} / ${height}` }}
          >
            {drawable.map(({ key, node, l, t: top, w, h }) => {
              const isSelected = key === selectedKey;
              const isHovered = key === hoveredKey;
              const isCompose = node.framework === "compose";
              const label = [
                node.framework,
                node.role || node.className,
                node.testTag,
                node.text,
                `${w}×${h}`,
              ]
                .filter(Boolean)
                .join(" · ");

              const boxStyle = isSelected
                ? "z-30 border-2 border-[var(--dm-accent)] bg-[var(--dm-accent-soft)] shadow-[0_0_0_1px_var(--dm-surface)]"
                : isHovered
                  ? "z-20 border-[1.5px] border-[var(--dm-warning-dot)] bg-[var(--dm-warning-bg)]/60"
                  : isCompose
                    ? "border border-[var(--dm-info-dot)]/55 bg-[var(--dm-info-bg)]/25 hover:border-[var(--dm-info-dot)]"
                    : "border border-[var(--dm-success-dot)]/45 bg-[var(--dm-success-bg)]/20 hover:border-[var(--dm-success-dot)]";

              return (
                <button
                  key={key}
                  type="button"
                  aria-label={label || "UI node"}
                  title={label}
                  onMouseEnter={() => onHover(key)}
                  onMouseLeave={() => onHover(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(key);
                  }}
                  style={{
                    left: `${(l / width) * 100}%`,
                    top: `${(top / height) * 100}%`,
                    width: `${(w / width) * 100}%`,
                    height: `${(h / height) * 100}%`,
                  }}
                  class={`absolute p-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dm-accent)] ${boxStyle}`}
                />
              );
            })}

            {/* Inline Spatial Dimension Callout for Active Node */}
            {activeItem && (
              <div
                class="pointer-events-none absolute z-40 rounded border border-[var(--dm-accent)] bg-[var(--dm-surface)]/95 px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold text-[var(--dm-accent-text)] shadow-[var(--dm-shadow-sm)] whitespace-nowrap"
                style={{
                  left: `${Math.min(72, Math.max(2, (activeItem.l / width) * 100))}%`,
                  top: `${Math.min(92, Math.max(2, (activeItem.t / height) * 100))}%`,
                }}
              >
                {activeItem.w}×{activeItem.h}
              </div>
            )}
          </div>

          {/* Bottom Home Indicator Pill */}
          <div
            class="mt-1.5 h-1 w-14 shrink-0 rounded-full bg-[var(--dm-border-strong)]"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Active Node Dimensions Tooltip Strip */}
      <div class="dm-subbar flex shrink-0 items-center justify-between gap-2 border-t px-3 py-1.5 font-mono-tabular text-[10px]">
        {activeItem ? (
          <>
            <div class="flex min-w-0 items-center gap-1.5">
              <Badge tone={activeItem.node.framework === "compose" ? "info" : "success"}>
                {activeItem.node.framework}
              </Badge>
              <span class="truncate font-semibold dm-text" title={shortNodeTitle(activeItem.node)}>
                {shortNodeTitle(activeItem.node)}
              </span>
            </div>
            <span
              class="shrink-0 whitespace-nowrap dm-text-secondary"
              title={`${activeItem.w}×${activeItem.h} px · [${activeItem.l}, ${activeItem.t}, ${activeItem.l + activeItem.w}, ${activeItem.t + activeItem.h}]`}
            >
              {activeItem.w}×{activeItem.h} px
              <span class="hidden xl:inline">
                {" "}
                · [{activeItem.l}, {activeItem.t}, {activeItem.l + activeItem.w},{" "}
                {activeItem.t + activeItem.h}]
              </span>
            </span>
          </>
        ) : (
          <span class="truncate dm-text-muted">{t("ui.selectNodeHint")}</span>
        )}
      </div>
    </div>
  );
}
