import type { UiScreenshotResult } from "../../transport";
import type { DrawableUiNode } from "./uiTreeHelpers";

export type CanvasDisplayMode = "both" | "screen" | "wireframe";

export interface UiScreenSvgOverlayProps {
  width: number;
  height: number;
  ariaLabel: string;
  effectiveMode: CanvasDisplayMode;
  showScreen: boolean;
  screenshot: UiScreenshotResult | null;
  paintOrdered: DrawableUiNode[];
  selectedKey: string | null;
  hoveredKey: string | null;
  selectedItem: DrawableUiNode | null;
  hoveredItem: DrawableUiNode | null;
  activeItem: DrawableUiNode | null;
  onImageError: (objectUrl: string) => void;
}

export function UiScreenSvgOverlay({
  width,
  height,
  ariaLabel,
  effectiveMode,
  showScreen,
  screenshot,
  paintOrdered,
  selectedKey,
  hoveredKey,
  selectedItem,
  hoveredItem,
  activeItem,
  onImageError,
}: UiScreenSvgOverlayProps) {
  return (
    <>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        class="pointer-events-none block h-full w-full"
        role="img"
        aria-label={ariaLabel}
      >
        {showScreen && screenshot && (
          <image
            href={screenshot.objectUrl}
            x={0}
            y={0}
            width={width}
            height={height}
            preserveAspectRatio="none"
            onError={() => onImageError(screenshot.objectUrl)}
          />
        )}

        {effectiveMode !== "screen" &&
          paintOrdered.map(({ key, node, l, t: top, w, h }) => {
            if (key === selectedKey || key === hoveredKey) return null;
            const isCompose = node.framework === "compose";
            const isFlutter = node.framework === "flutter";
            const strokeColor = isCompose
              ? "var(--dm-info-dot)"
              : isFlutter
                ? "var(--dm-purple-dot)"
                : "var(--dm-success-dot)";
            return (
              <rect
                key={key}
                x={l}
                y={top}
                width={w}
                height={h}
                fill={showScreen ? "transparent" : strokeColor}
                fill-opacity={showScreen ? 0 : isCompose ? 0.14 : 0.1}
                stroke={strokeColor}
                stroke-opacity={showScreen ? 0.28 : isCompose ? 0.65 : 0.55}
                stroke-width={1}
                vector-effect="non-scaling-stroke"
              />
            );
          })}

        {hoveredItem && hoveredItem.key !== selectedKey && (
          <g>
            {showScreen && (
              <rect
                x={hoveredItem.l}
                y={hoveredItem.t}
                width={hoveredItem.w}
                height={hoveredItem.h}
                fill="none"
                stroke="#ffffff"
                stroke-opacity={0.9}
                stroke-width={3.5}
                vector-effect="non-scaling-stroke"
              />
            )}
            <rect
              x={hoveredItem.l}
              y={hoveredItem.t}
              width={hoveredItem.w}
              height={hoveredItem.h}
              fill={showScreen ? "#f59e0b" : "var(--dm-warning-dot)"}
              fill-opacity={showScreen ? 0.12 : 0.2}
              stroke={showScreen ? "#f59e0b" : "var(--dm-warning-dot)"}
              stroke-width={1.75}
              vector-effect="non-scaling-stroke"
            />
          </g>
        )}

        {selectedItem && (
          <g>
            <rect
              x={selectedItem.l}
              y={selectedItem.t}
              width={selectedItem.w}
              height={selectedItem.h}
              fill="none"
              stroke={showScreen ? "#ffffff" : "var(--dm-surface)"}
              stroke-opacity={showScreen ? 0.95 : 1}
              stroke-width={4}
              vector-effect="non-scaling-stroke"
            />
            <rect
              x={selectedItem.l}
              y={selectedItem.t}
              width={selectedItem.w}
              height={selectedItem.h}
              fill={showScreen ? "#2563eb" : "var(--dm-accent)"}
              fill-opacity={showScreen ? 0.12 : 0.16}
              stroke={showScreen ? "#2563eb" : "var(--dm-accent)"}
              stroke-width={2}
              vector-effect="non-scaling-stroke"
            />
          </g>
        )}
      </svg>

      {activeItem &&
        (() => {
          const topPct = (activeItem.t / height) * 100;
          const placeAbove = topPct >= 7;
          return (
            <div
              class={`pointer-events-none absolute z-40 whitespace-nowrap rounded px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold shadow-[var(--dm-shadow-sm)] ${
                hoveredKey && hoveredKey !== selectedKey
                  ? "border border-[#f59e0b] bg-[#09090b]/92 text-[#fcd34d]"
                  : showScreen
                    ? "border border-[#3b82f6] bg-[#09090b]/92 text-[#93c5fd]"
                    : "border border-[var(--dm-accent)] bg-[var(--dm-surface)]/95 text-[var(--dm-accent-text)]"
              }`}
              style={{
                left: `${Math.min(66, Math.max(2, (activeItem.l / width) * 100))}%`,
                top: `${Math.min(92, Math.max(2, topPct))}%`,
                transform: placeAbove ? "translateY(calc(-100% - 3px))" : undefined,
              }}
            >
              {activeItem.w}×{activeItem.h}
            </div>
          );
        })()}
    </>
  );
}
