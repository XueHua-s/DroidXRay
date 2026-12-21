import { useMemo, useState } from "preact/hooks";
import { IconMaximize, IconRotateCcw, IconZoomIn, IconZoomOut } from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { type TranslationKey, useI18n } from "../../i18n";
import type { UiScreenshotResult } from "../../transport";
import { type CanvasDisplayMode, UiScreenSvgOverlay } from "./UiScreenSvgOverlay";
import {
  buildCanvasGeometry,
  flattenUiNodes,
  type IndexedUiNode,
  shortNodeTitle,
} from "./uiTreeHelpers";
import { MAX_ZOOM, MIN_ZOOM, useCanvasViewport, ZOOM_STEP } from "./useCanvasViewport";

export { type CanvasDisplayMode, flattenUiNodes, type IndexedUiNode };

const DISPLAY_MODES: readonly {
  id: CanvasDisplayMode;
  labelKey: TranslationKey;
  requiresScreen: boolean;
}[] = [
  { id: "both", labelKey: "ui.modeBoth", requiresScreen: true },
  { id: "screen", labelKey: "ui.modeScreen", requiresScreen: true },
  { id: "wireframe", labelKey: "ui.modeWireframe", requiresScreen: false },
];

export function UiWireframeCanvas({
  flatNodes,
  screenshot,
  selectedKey,
  hoveredKey,
  onSelect,
  onHover,
}: {
  flatNodes: IndexedUiNode[];
  screenshot: UiScreenshotResult | null;
  selectedKey: string | null;
  hoveredKey: string | null;
  onSelect: (key: string) => void;
  onHover: (key: string | null) => void;
}) {
  const { t } = useI18n();
  const [displayMode, setDisplayMode] = useState<CanvasDisplayMode>("both");
  const [imgErrorUrl, setImgErrorUrl] = useState<string | null>(null);

  const hasValidScreenshot = screenshot !== null && imgErrorUrl !== screenshot.objectUrl;
  const effectiveMode: CanvasDisplayMode = hasValidScreenshot ? displayMode : "wireframe";
  const showScreen = hasValidScreenshot && effectiveMode !== "wireframe";

  const { width, height, drawable, paintOrdered } = useMemo(
    () => buildCanvasGeometry(flatNodes, screenshot),
    [flatNodes, screenshot],
  );

  const vp = useCanvasViewport({
    width,
    height,
    drawable,
    hoveredKey,
    onSelect,
    onHover,
  });

  const selectedItem = useMemo(
    () => (selectedKey ? (drawable.find((d) => d.key === selectedKey) ?? null) : null),
    [drawable, selectedKey],
  );
  const hoveredItem = useMemo(
    () => (hoveredKey ? (drawable.find((d) => d.key === hoveredKey) ?? null) : null),
    [drawable, hoveredKey],
  );
  const activeItem = hoveredItem ?? selectedItem;

  const captureBadgeLabel =
    hasValidScreenshot && screenshot
      ? `${screenshot.captureMode === "software_canvas" ? "SW WebP" : "Live WebP"} · ${screenshot.requestedMaxWidth}px`
      : null;
  const captureBadgeTitle =
    hasValidScreenshot && screenshot
      ? `${screenshot.captureMode} · ${width}×${height} · ${Math.max(1, Math.round(screenshot.byteLength / 1024))} KB${screenshot.captureMs > 0 ? ` · ${screenshot.captureMs} ms` : ""}`
      : undefined;

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      {/* Canvas Header: 3-Mode Display Switcher + Zoom Controls */}
      <div class="dm-subbar flex w-full shrink-0 flex-wrap items-center justify-between gap-1.5 border-b px-2 py-1 font-mono-tabular text-[10px]">
        <fieldset
          class="dm-segmented shrink-0"
          aria-label={t("ui.wireframeCanvas", { width, height })}
        >
          {DISPLAY_MODES.map((m) => {
            const disabled = m.requiresScreen && !hasValidScreenshot;
            const active = effectiveMode === m.id;
            const label = t(m.labelKey);
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                title={disabled ? t("ui.liveUnavailable") : label}
                onClick={() => setDisplayMode(m.id)}
                class={`whitespace-nowrap rounded-[0.3rem] px-1.5 py-0.5 text-[10px] font-medium transition ${
                  active
                    ? "bg-[var(--dm-surface)] text-[var(--dm-text)] shadow-[var(--dm-shadow-sm)]"
                    : "dm-text-secondary hover:text-[var(--dm-text)]"
                } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
              >
                {label}
              </button>
            );
          })}
        </fieldset>

        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={vp.zoom <= MIN_ZOOM}
            onClick={() => vp.applyZoom((z) => z - ZOOM_STEP)}
            title={t("ui.zoomOut")}
            aria-label={t("ui.zoomOut")}
            class="dm-btn p-1"
          >
            <IconZoomOut size={11} />
          </button>
          <button
            type="button"
            onClick={vp.resetView}
            title={t("ui.resetZoom")}
            class="dm-btn min-w-9 px-1 py-0.5 text-[10px]"
          >
            {Math.round(vp.zoom * 100)}%
          </button>
          <button
            type="button"
            disabled={vp.zoom >= MAX_ZOOM}
            onClick={() => vp.applyZoom((z) => z + ZOOM_STEP)}
            title={t("ui.zoomIn")}
            aria-label={t("ui.zoomIn")}
            class="dm-btn p-1"
          >
            <IconZoomIn size={11} />
          </button>
          <button
            type="button"
            disabled={!vp.transformed}
            onClick={vp.resetView}
            title={t("ui.resetZoom")}
            aria-label={t("ui.resetZoom")}
            class="dm-btn p-1"
          >
            {vp.zoom === 1 ? <IconMaximize size={11} /> : <IconRotateCcw size={11} />}
          </button>
        </div>
      </div>

      {/* Slim Meta Strip: Dimensions, Framework Legend, Live WebP Badge */}
      <div class="flex h-6 w-full shrink-0 items-center justify-between gap-1.5 overflow-hidden border-b dm-border bg-[var(--dm-surface)] px-2.5 font-mono-tabular text-[10px]">
        <div class="flex min-w-0 items-center gap-1.5 overflow-hidden">
          <span
            class="shrink-0 font-medium dm-text-secondary"
            title={t("ui.wireframeCanvas", { width, height })}
          >
            {width}×{height}
          </span>
          {effectiveMode !== "screen" && (
            <>
              <span
                class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap dm-text-muted"
                title="Compose"
              >
                <span class="h-2 w-2 rounded-[2px] border border-[var(--dm-info-dot)] bg-[var(--dm-info-bg)]" />
                <span class="hidden xl:inline">Compose</span>
              </span>
              <span
                class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap dm-text-muted"
                title="View"
              >
                <span class="h-2 w-2 rounded-[2px] border border-[var(--dm-success-dot)] bg-[var(--dm-success-bg)]" />
                <span class="hidden xl:inline">View</span>
              </span>
            </>
          )}
        </div>

        {captureBadgeLabel && (
          <span
            title={captureBadgeTitle}
            class={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0 text-[9px] font-medium ${
              showScreen ? "dm-badge-success" : "dm-badge-neutral"
            }`}
          >
            <span
              class={`h-1.5 w-1.5 rounded-full ${
                showScreen ? "bg-[var(--dm-success-dot)]" : "bg-[var(--dm-neutral-dot)]"
              }`}
            />
            <span>{captureBadgeLabel}</span>
            {screenshot && screenshot.captureMs > 0 && (
              <span class="hidden xl:inline opacity-80">· {screenshot.captureMs}ms</span>
            )}
          </span>
        )}
      </div>

      {/* Interactive Dot-Grid Viewport Stage */}
      <div
        ref={vp.stageRef}
        onPointerDown={vp.onPointerDown}
        onPointerMove={vp.onPointerMove}
        onPointerUp={vp.onPointerUp}
        onPointerCancel={vp.onPointerUp}
        onPointerLeave={vp.onPointerLeave}
        class="relative flex flex-1 select-none items-center justify-center overflow-hidden p-3.5"
        style={{
          backgroundImage: "radial-gradient(var(--dm-border-strong) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
          cursor: vp.zoom > 1 ? (vp.panning ? "grabbing" : "grab") : "crosshair",
        }}
      >
        <div
          class="flex flex-col items-center rounded-[22px] border border-[var(--dm-border-strong)] bg-[var(--dm-surface)] p-2 shadow-[var(--dm-shadow-md)]"
          style={{
            transform: `translate3d(${vp.pan.x}px, ${vp.pan.y}px, 0) scale(${vp.zoom})`,
            transformOrigin: "center center",
          }}
        >
          <div
            class="mb-1.5 h-1 w-10 shrink-0 rounded-full bg-[var(--dm-border-strong)]"
            aria-hidden="true"
          />
          <div
            ref={vp.screenRef}
            class="relative overflow-hidden rounded-[12px] border dm-border bg-[var(--dm-code-bg)]"
            style={{ width: `${vp.screenW}px`, height: `${vp.screenH}px` }}
          >
            <UiScreenSvgOverlay
              width={width}
              height={height}
              ariaLabel={t("ui.wireframeCanvas", { width, height })}
              effectiveMode={effectiveMode}
              showScreen={showScreen}
              screenshot={screenshot}
              paintOrdered={paintOrdered}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              selectedItem={selectedItem}
              hoveredItem={hoveredItem}
              activeItem={activeItem}
              onImageError={setImgErrorUrl}
            />
          </div>
          <div
            class="mt-1.5 h-1 w-14 shrink-0 rounded-full bg-[var(--dm-border-strong)]"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Active Node Dimensions & Live Cursor Strip */}
      <div class="dm-subbar flex shrink-0 items-center justify-between gap-2 border-t px-2.5 py-1.5 font-mono-tabular text-[10px]">
        {activeItem ? (
          <>
            <div class="flex min-w-0 items-center gap-1.5">
              <Badge tone={activeItem.node.framework === "compose" ? "info" : "success"}>
                {activeItem.node.framework}
              </Badge>
              <span class="truncate font-semibold dm-text" title={shortNodeTitle(activeItem.node)}>
                {shortNodeTitle(activeItem.node)}
              </span>
              {vp.layerInfo && !hoveredKey && (
                <span class="shrink-0 rounded bg-[var(--dm-hover)] px-1 text-[9px] dm-text-muted">
                  {vp.layerInfo}
                </span>
              )}
            </div>
            <span
              class="shrink-0 whitespace-nowrap dm-text-secondary"
              title={`${activeItem.w}×${activeItem.h} px · [${activeItem.l}, ${activeItem.t}, ${activeItem.l + activeItem.w}, ${activeItem.t + activeItem.h}]`}
            >
              {activeItem.w}×{activeItem.h}
              {vp.cursor && (
                <span class="ml-1.5 dm-text-muted">
                  ({vp.cursor.x},{vp.cursor.y})
                </span>
              )}
            </span>
          </>
        ) : (
          <span class="truncate dm-text-muted">{t("ui.selectNodeHint")}</span>
        )}
      </div>
    </div>
  );
}
