import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { type DrawableUiNode, findHitNodesAtPoint } from "./uiTreeHelpers";

export const MIN_ZOOM = 0.75;
export const MAX_ZOOM = 3;
export const ZOOM_STEP = 0.25;

const clampZoom = (z: number) => Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100;

/**
 * Interactive viewport controller for the UI Inspector wireframe/screenshot stage.
 *
 * Encapsulates `ResizeObserver` aspect-fit sizing, non-passive Ctrl/Meta-wheel zoom,
 * pointer-capture pan clamping (with a 4 px drag threshold so clicks still pick nodes),
 * screen-to-device coordinate projection, and overlapping-layer click cycling.
 */
export function useCanvasViewport({
  width,
  height,
  drawable,
  hoveredKey,
  onSelect,
  onHover,
}: {
  width: number;
  height: number;
  drawable: DrawableUiNode[];
  hoveredKey: string | null;
  onSelect: (key: string) => void;
  onHover: (key: string | null) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [stageSize, setStageSize] = useState({ w: 320, h: 520 });
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [layerInfo, setLayerInfo] = useState<string | null>(null);

  const dragRef = useRef({ on: false, moved: false, id: -1, sx: 0, sy: 0, ox: 0, oy: 0 });
  const lastClickRef = useRef<{ x: number; y: number; sig: string; idx: number } | null>(null);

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
    // Must be non-passive so `preventDefault()` suppresses browser pinch-zoom.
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
      // Wait for a 4 px drag delta before capturing the pointer so regular clicks
      // while zoomed in still trigger node hit-testing on pointerup.
      if (!d.moved && Math.hypot(dx, dy) > 4) {
        d.moved = true;
        setPanning(true);
        try {
          stageRef.current?.setPointerCapture(d.id);
        } catch {
          // Ignore if pointer already ended.
        }
      }
      if (d.moved) {
        // Clamp pan travel to half the scaled device extent so the frame never leaves the stage.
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
      } catch {
        // Ignore if capture was released externally.
      }
      return;
    }
    const pt = toDevice(e.clientX, e.clientY);
    if (!pt) return;
    const hits = findHitNodesAtPoint(drawable, pt.x, pt.y);
    if (hits.length === 0) return setLayerInfo(null);

    // Repeated clicks within 5 px on the same hit stack cycle through overlapping layers.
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

  const onPointerLeave = () => {
    if (!dragRef.current.moved) {
      setCursor(null);
      onHover(null);
    }
  };

  return {
    stageRef,
    screenRef,
    screenW,
    screenH,
    zoom,
    pan,
    panning,
    transformed: zoom !== 1 || pan.x !== 0 || pan.y !== 0,
    cursor,
    layerInfo,
    applyZoom,
    resetView,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerLeave,
  };
}
