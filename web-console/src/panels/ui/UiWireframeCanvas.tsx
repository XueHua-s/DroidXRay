import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { IconMaximize, IconRotateCcw, IconZoomIn, IconZoomOut } from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { UiScreenshotResult } from "../../transport";
import { type CanvasDisplayMode, UiScreenSvgOverlay } from "./UiScreenSvgOverlay";
import {
  buildCanvasGeometry,
  findHitNodesAtPoint,
  flattenUiNodes,
  type IndexedUiNode,
  shortNodeTitle,
  uiMl,
} from "./uiTreeHelpers";

export { type CanvasDisplayMode, flattenUiNodes, type IndexedUiNode };

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;
const clampZoom = (z: number) => Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100;

const DISPLAY_MODES: readonly {
  id: CanvasDisplayMode;
  labelKey: "modeBoth" | "modeScreen" | "modeWireframe";
  requiresScreen: boolean;
}[] = [
  { id: "both", labelKey: "modeBoth", requiresScreen: true },
  { id: "screen", labelKey: "modeScreen", requiresScreen: true },
  { id: "wireframe", labelKey: "modeWireframe", requiresScreen: false },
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
  const { t, locale } = useI18n();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);

  const [displayMode, setDisplayMode] = useState<CanvasDisplayMode>("both");
  const [imgErrorUrl, setImgErrorUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [stageSize, setStageSize] = useState({ w: 320, h: 520 });
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [layerInfo, setLayerInfo] = useState<string | null>(null);

  const dragRef = useRef({ on: false, moved: false, id: -1, sx: 0, sy: 0, ox: 0, oy: 0 });
  const lastClickRef = useRef<{ x: number; y: number; sig: string; idx: number } | null>(null);

  const hasValidScreenshot = screenshot !== null && imgErrorUrl !== screenshot.objectUrl;
  const effectiveMode: CanvasDisplayMode = hasValidScreenshot ? displayMode : "wireframe";
  const showScreen = hasValidScreenshot && effectiveMode !== "wireframe";

  const { width, height, drawable, paintOrdered } = useMemo(
    () => buildCanvasGeometry(flatNodes, screenshot),
    [flatNodes, screenshot],
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setStageSize({ w: r.width, h: r.height });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const applyZoom = useCallback((fn: (z: number) => number) => {
    setZoom((prev) => {
      const next = clampZoom(fn(prev));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      applyZoom((z) => z + (e.deltaY < 0 ? 0.15 : -0.15));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  const { screenW, screenH } = useMemo(() => {
    const ratio = Math.min(
      Math.max(120, stageSize.w - 48) / width,
      Math.max(180, Math.min(620, stageSize.h - 56)) / height,
    );
    return {
      screenW: Math.max(96, Math.round(width * ratio)),
      screenH: Math.max(140, Math.round(height * ratio)),
    };
  }, [stageSize, width, height]);

  const toDevice = useCallback(
    (cx: number, cy: number) => {
      const r = screenRef.current?.getBoundingClientRect();
      if (!r || r.width <= 0 || r.height <= 0) return null;
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
      return { x: ((cx - r.left) / r.width) * width, y: ((cy - r.top) / r.height) * height };
    },
    [width, height],
  );

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    dragRef.current = {
      on: true,
      moved: false,
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      ox: pan.x,
      oy: pan.y,
    };
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = dragRef.current;
    if (d.on && zoom > 1) {
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) > 4) {
        d.moved = true;
        setPanning(true);
        try {
          stageRef.current?.setPointerCapture(d.id);
        } catch {}
      }
      if (d.moved) {
        const mx = Math.max(60, (screenW * zoom) / 2);
        const my = Math.max(80, (screenH * zoom) / 2);
        setPan({
          x: Math.min(mx, Math.max(-mx, d.ox + dx)),
          y: Math.min(my, Math.max(-my, d.oy + dy)),
        });
        return;
      }
    }

    const pt = toDevice(e.clientX, e.clientY);
    if (!pt) {
      if (cursor !== null) setCursor(null);
      if (hoveredKey !== null) onHover(null);
      return;
    }
    setCursor({ x: Math.round(pt.x), y: Math.round(pt.y) });
    const nextHover = findHitNodesAtPoint(drawable, pt.x, pt.y)[0]?.key ?? null;
    if (nextHover !== hoveredKey) onHover(nextHover);
  };

  const onPointerUp = (e: PointerEvent) => {
    const d = dragRef.current;
    if (!d.on) return;
    const moved = d.moved;
    d.on = false;
    d.moved = false;
    if (moved) {
      setPanning(false);
      try {
        stageRef.current?.releasePointerCapture(d.id);
      } catch {}
      return;
    }
    const pt = toDevice(e.clientX, e.clientY);
    if (!pt) return;
    const hits = findHitNodesAtPoint(drawable, pt.x, pt.y);
    if (hits.length === 0) return setLayerInfo(null);
    const sig = hits.map((h) => h.key).join("|");
    const prev = lastClickRef.current;
    const same =
      prev !== null && prev.sig === sig && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) <= 5;
    const idx = same ? (prev.idx + 1) % hits.length : 0;
    lastClickRef.current = { x: e.clientX, y: e.clientY, sig, idx };
    setLayerInfo(hits.length > 1 ? `${idx + 1}/${hits.length}` : null);
    const chosen = hits[idx];
    if (chosen) onSelect(chosen.key);
  };

  const selectedItem = useMemo(
    () => (selectedKey ? (drawable.find((d) => d.key === selectedKey) ?? null) : null),
    [drawable, selectedKey],
  );
  const hoveredItem = useMemo(
    () => (hoveredKey ? (drawable.find((d) => d.key === hoveredKey) ?? null) : null),
    [drawable, hoveredKey],
  );
  const activeItem = hoveredItem ?? selectedItem;

  const transformed = zoom !== 1 || pan.x !== 0 || pan.y !== 0;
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
            const label = uiMl(locale, m.labelKey);
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                title={disabled ? uiMl(locale, "liveUnavailable") : label}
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
            disabled={zoom <= MIN_ZOOM}
            onClick={() => applyZoom((z) => z - ZOOM_STEP)}
            title={uiMl(locale, "zoomOut")}
            aria-label={uiMl(locale, "zoomOut")}
            class="dm-btn p-1"
          >
            <IconZoomOut size={11} />
          </button>
          <button
            type="button"
            onClick={resetView}
            title={uiMl(locale, "resetZoom")}
            class="dm-btn min-w-9 px-1 py-0.5 text-[10px]"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => applyZoom((z) => z + ZOOM_STEP)}
            title={uiMl(locale, "zoomIn")}
            aria-label={uiMl(locale, "zoomIn")}
            class="dm-btn p-1"
          >
            <IconZoomIn size={11} />
          </button>
          <button
            type="button"
            disabled={!transformed}
            onClick={resetView}
            title={uiMl(locale, "resetZoom")}
            aria-label={uiMl(locale, "resetZoom")}
            class="dm-btn p-1"
          >
            {zoom === 1 ? <IconMaximize size={11} /> : <IconRotateCcw size={11} />}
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
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          if (!dragRef.current.moved) {
            setCursor(null);
            onHover(null);
          }
        }}
        class="relative flex flex-1 select-none items-center justify-center overflow-hidden p-3.5"
        style={{
          backgroundImage: "radial-gradient(var(--dm-border-strong) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
          cursor: zoom > 1 ? (panning ? "grabbing" : "grab") : "crosshair",
        }}
      >
        <div
          class="flex flex-col items-center rounded-[22px] border border-[var(--dm-border-strong)] bg-[var(--dm-surface)] p-2 shadow-[var(--dm-shadow-md)]"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: "center center",
          }}
        >
          <div
            class="mb-1.5 h-1 w-10 shrink-0 rounded-full bg-[var(--dm-border-strong)]"
            aria-hidden="true"
          />
          <div
            ref={screenRef}
            class="relative overflow-hidden rounded-[12px] border dm-border bg-[var(--dm-code-bg)]"
            style={{ width: `${screenW}px`, height: `${screenH}px` }}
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
              {layerInfo && !hoveredKey && (
                <span class="shrink-0 rounded bg-[var(--dm-hover)] px-1 text-[9px] dm-text-muted">
                  {layerInfo}
                </span>
              )}
            </div>
            <span
              class="shrink-0 whitespace-nowrap dm-text-secondary"
              title={`${activeItem.w}×${activeItem.h} px · [${activeItem.l}, ${activeItem.t}, ${activeItem.l + activeItem.w}, ${activeItem.t + activeItem.h}]`}
            >
              {activeItem.w}×{activeItem.h}
              {cursor && (
                <span class="ml-1.5 dm-text-muted">
                  ({cursor.x},{cursor.y})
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
