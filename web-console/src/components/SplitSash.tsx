import { useEffect, useRef, useState } from "preact/hooks";
import { useI18n } from "../i18n";
import { IconPanelLeftClose, IconPanelRightClose } from "./Icons";

export type SashPhase = "start" | "move" | "end" | "step";

function lockBodyCursor(cursor: string): void {
  if (typeof document === "undefined") return;
  document.body.style.userSelect = cursor ? "none" : "";
  document.body.style.cursor = cursor;
}

/**
 * Interactive resize divider handle for `SplitPane` and `TripleSplitPane`.
 *
 * Encapsulates pointer capture, `requestAnimationFrame` drag coalescing,
 * global `document.body` cursor/selection locking (always restored on unmount
 * or pointer cancel), double-click reset, and keyboard arrow stepping.
 */
export function SplitSash(p: {
  isH: boolean;
  val: number;
  min: number;
  max: number;
  label: string;
  onDrag: (phase: SashPhase, dx: number) => void;
  onReset: () => void;
  col?: "left" | "right";
  onCol?: () => void;
}) {
  const { t } = useI18n();
  const [drag, setDrag] = useState(false);
  const st = useRef({ pos: null as number | null, dx: 0, raf: null as number | null });
  const cb = useRef(p);
  cb.current = p;

  // Guarantee global body selection/cursor locks and pending animation frames are
  // always cleaned up if the pane unmounts mid-drag (e.g., panel switch).
  useEffect(
    () => () => {
      if (st.current.raf !== null) cancelAnimationFrame(st.current.raf);
      if (st.current.pos !== null) lockBodyCursor("");
    },
    [],
  );

  const axis = (e: PointerEvent) => (p.isH ? e.clientX : e.clientY);

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    st.current = { pos: axis(e), dx: 0, raf: st.current.raf };
    cb.current.onDrag("start", 0);
    // Capture pointer so rapid drags outside the 5px sash hitbox stay locked to this divider.
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag(true);
    lockBodyCursor(p.isH ? "col-resize" : "row-resize");
  };

  const onMove = (e: PointerEvent) => {
    if (st.current.pos === null) return;
    st.current.dx = axis(e) - st.current.pos;
    if (st.current.raf === null) {
      st.current.raf = requestAnimationFrame(() => {
        st.current.raf = null;
        cb.current.onDrag("move", st.current.dx);
      });
    }
  };

  const onUp = (e: PointerEvent) => {
    if (st.current.pos === null) return;
    st.current.pos = null;
    if (st.current.raf !== null) {
      cancelAnimationFrame(st.current.raf);
      st.current.raf = null;
      cb.current.onDrag("move", st.current.dx);
    }
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released by the browser on cancel.
    }
    setDrag(false);
    lockBodyCursor("");
    cb.current.onDrag("end", st.current.dx);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === "0") {
      e.preventDefault();
      return cb.current.onReset();
    }
    const [dec, inc] = p.isH ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    if (e.key === dec || e.key === inc) {
      e.preventDefault();
      cb.current.onDrag("step", (e.shiftKey ? 64 : 24) * (e.key === inc ? 1 : -1));
    }
  };

  const cLbl = t("split.collapsePane");
  const resizeHint = t("split.resizeHint");
  const line = drag
    ? "bg-[var(--dm-accent)]"
    : "bg-[var(--dm-border)] hover:bg-[var(--dm-accent)] has-[:focus-visible]:bg-[var(--dm-accent)]";
  const grip = drag
    ? "bg-[var(--dm-accent)] opacity-100"
    : "bg-[var(--dm-border-strong)] opacity-65 group-hover/sash:bg-[var(--dm-accent)] group-hover/sash:opacity-100";
  const ColIcon = p.col === "left" ? IconPanelLeftClose : IconPanelRightClose;

  return (
    <div
      class={`group/sash relative z-20 shrink-0 transition-colors ${p.isH ? "w-px" : "h-px"} ${line}`}
    >
      <hr
        tabIndex={0}
        aria-orientation={p.isH ? "vertical" : "horizontal"}
        aria-valuenow={p.val}
        aria-valuemin={p.min}
        aria-valuemax={p.max}
        aria-label={p.label}
        title={resizeHint}
        data-dragging={drag ? "true" : undefined}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDblClick={() => cb.current.onReset()}
        onKeyDown={onKey}
        class={`dm-sash ${p.isH ? "dm-sash-h" : "dm-sash-v"}`}
      />
      <span
        aria-hidden="true"
        class={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors ${p.isH ? "h-[22px] w-[3px]" : "h-[3px] w-[22px]"} ${grip}`}
      />
      {p.isH && p.col && p.onCol && (
        <button
          type="button"
          onClick={p.onCol}
          title={cLbl}
          aria-label={cLbl}
          class="absolute -left-2.5 top-2 z-30 flex h-5 w-5 items-center justify-center rounded border border-[var(--dm-border)] bg-[var(--dm-surface)] dm-text-muted opacity-0 shadow-[var(--dm-shadow-sm)] transition hover:border-[var(--dm-accent)] hover:text-[var(--dm-text)] focus-visible:opacity-100 group-hover/sash:opacity-100"
        >
          <ColIcon size={11} />
        </button>
      )}
    </div>
  );
}
