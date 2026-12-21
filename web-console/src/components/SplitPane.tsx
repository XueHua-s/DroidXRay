import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useI18n } from "../i18n";
import { IconChevronDown, IconPanelLeftOpen, IconPanelRightOpen } from "./Icons";
import { type SashPhase, SplitSash } from "./SplitSash";

/**
 * Resizable 2-pane (`SplitPane`) and 3-pane (`TripleSplitPane`) layout primitives.
 *
 * Shared `SplitFrame` hides `localStorage` persistence (validating `px` vs ratio mode
 * and bounds on load so schema changes never corrupt layout), container-proportional
 * minimum clamps (`30%`/`35%`/`45%`) preventing zero-width pane collapse in compact
 * `1024×768` viewports, collapsible edge rails, and `< 768px` vertical stacking.
 */
export interface SplitPaneProps {
  storageKey?: string;
  direction?: "horizontal" | "vertical";
  defaultRatio?: number;
  defaultFirstPx?: number;
  minFirstPx?: number;
  minSecondPx?: number;
  maxFirstPx?: number;
  collapsibleFirst?: boolean;
  collapsibleSecond?: boolean;
  secondHidden?: boolean;
  first: ComponentChildren;
  second: ComponentChildren;
  class?: string;
}

export interface TripleSplitPaneProps {
  storageKey?: string;
  defaultLeftRatio?: number;
  defaultRightRatio?: number;
  minLeftPx?: number;
  minCenterPx?: number;
  minRightPx?: number;
  collapsibleLeft?: boolean;
  collapsibleRight?: boolean;
  left: ComponentChildren;
  center: ComponentChildren;
  right: ComponentChildren;
  class?: string;
}

type FrameState = { a: number; b: number; ca: boolean; cb: boolean };
interface FrameCfg {
  isH: boolean;
  px: boolean;
  tri: boolean;
  hideB?: boolean;
  key?: string;
  def: FrameState;
  mins: [number, number, number];
  maxFirstPx?: number;
  colA: boolean;
  colB: boolean;
  panes: [ComponentChildren, ComponentChildren, ComponentChildren?];
  cls?: string;
}

// Defensive clamp: if container shrinks below `lo + hi`, prefer `lo` so flex math never returns NaN/negative.
const clamp = (v: number, lo: number, hi: number) => (hi < lo ? lo : Math.min(hi, Math.max(lo, v)));
const r4 = (n: number) => Number(n.toFixed(4));

function readStore(key: string | undefined, px: boolean, tri: boolean, fb: FrameState): FrameState {
  try {
    const raw = key && typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    const s = raw ? (JSON.parse(raw) as Partial<FrameState & { px?: boolean }>) : null;
    const a = Number(s?.a);
    if (!s || Boolean(s.px) !== px || !Number.isFinite(a)) return fb;
    if ((px && a < 40) || (!px && (a <= 0.05 || a >= 0.95))) return fb;
    if (!tri) return { a, b: 0, ca: Boolean(s.ca), cb: Boolean(s.cb) };
    const b = Number(s.b);
    return Number.isFinite(b) && a >= 0.08 && b >= 0.08 && a + b <= 0.88
      ? { a, b, ca: Boolean(s.ca), cb: Boolean(s.cb) }
      : fb;
  } catch {
    return fb;
  }
}

function writeStore(key: string | undefined, px: boolean, st: FrameState): void {
  try {
    if (key && typeof window !== "undefined") {
      window.localStorage.setItem(key, JSON.stringify({ ...st, px }));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() =>
    Boolean(typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches),
  );
  useEffect(() => {
    const mq = typeof window !== "undefined" ? window.matchMedia?.("(max-width: 767px)") : null;
    if (!mq) return;
    setNarrow(mq.matches);
    const fn = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return narrow;
}

function SplitFrame({ cfg: p }: { cfg: FrameCfg }) {
  const { t } = useI18n();
  const narrow = useNarrow();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const snap = useRef({ tot: 1000, a: p.def.a, b: p.def.b, na: p.def.a, nb: p.def.b });
  const [st, setSt] = useState<FrameState>(() => {
    const s = readStore(p.key, p.px, p.tri, p.def);
    return { ...s, ca: p.colA && s.ca, cb: p.colB && s.cb };
  });

  if (p.isH && narrow && !p.hideB) {
    const items = p.tri ? p.panes : [p.panes[0], p.panes[1]];
    return (
      <div class={`flex h-full w-full min-h-0 min-w-0 flex-col overflow-y-auto ${p.cls ?? ""}`}>
        {items.map((pane, i) => (
          <div
            key={i}
            class={`min-h-[220px] overflow-hidden ${i < items.length - 1 ? "shrink-0 border-b border-[var(--dm-border)]" : "flex-1"}`}
          >
            {pane}
          </div>
        ))}
      </div>
    );
  }

  const commit = (next: FrameState) => {
    setSt(next);
    writeStore(p.key, p.px, next);
  };
  const totalOf = () => {
    const r = boxRef.current?.getBoundingClientRect();
    return Math.max(1, ((p.isH ? r?.width : r?.height) ?? 900) - (p.tri ? 2 : 1));
  };

  // Clamp against container-proportional minimums (30%/35%/45%) so resizing inside
  // compact windows still preserves every visible pane's minimum usable width.
  const calc = (sash: 1 | 2, dx: number, tot: number, sa: number, sb: number) => {
    if (!p.tri) {
      const m1 = Math.min(p.mins[0], Math.max(60, tot * 0.45));
      const m2 = Math.min(p.mins[1], Math.max(60, tot * 0.45));
      const v = clamp(
        (p.px ? sa : sa * tot) + dx,
        m1,
        Math.min(p.maxFirstPx ?? tot, Math.max(m1, tot - m2)),
      );
      return { a: p.px ? Math.round(v) : r4(v / tot), b: 0 };
    }
    const minL = st.ca ? 0 : Math.min(p.mins[0], tot * 0.3);
    const minC = Math.min(p.mins[1], tot * 0.35);
    const minR = st.cb ? 0 : Math.min(p.mins[2], tot * 0.3);
    const [lw, rw] = [st.ca ? 0 : sa * tot, st.cb ? 0 : sb * tot];
    return sash === 1
      ? { a: r4(clamp(lw + dx, minL, Math.max(minL, tot - rw - minC)) / tot), b: sb }
      : { a: sa, b: r4(clamp(rw - dx, minR, Math.max(minR, tot - lw - minC)) / tot) };
  };

  const onDrag = (sash: 1 | 2) => (phase: SashPhase, dx: number) => {
    if (phase === "start") {
      snap.current = { tot: totalOf(), a: st.a, b: st.b, na: st.a, nb: st.b };
    } else if (phase === "move") {
      const n = calc(sash, dx, snap.current.tot, snap.current.a, snap.current.b);
      snap.current.na = n.a;
      snap.current.nb = n.b;
      setSt((prev) => ({ ...prev, a: n.a, b: n.b }));
    } else if (phase === "end") {
      writeStore(p.key, p.px, { ...st, a: snap.current.na, b: snap.current.nb });
    } else {
      commit({ ...st, ...calc(sash, dx, totalOf(), st.a, st.b) });
    }
  };

  const expandLabel = t("split.expandPane");
  const resizeHint = t("split.resizeHint");

  const rail = (side: "first" | "second", isH: boolean, open: () => void) => {
    const edge = isH
      ? `w-6 flex-col justify-start pt-2.5 ${side === "first" ? "border-r" : "border-l"}`
      : `h-6 w-full justify-center ${side === "first" ? "border-b" : "border-t"}`;
    const Icon = !isH ? IconChevronDown : side === "first" ? IconPanelLeftOpen : IconPanelRightOpen;
    return (
      <button
        type="button"
        onClick={open}
        title={expandLabel}
        aria-label={expandLabel}
        class={`flex shrink-0 items-center border-[var(--dm-border)] bg-[var(--dm-subtle)] dm-text-muted transition hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)] ${edge}`}
      >
        <Icon size={13} class={!isH && side === "second" ? "rotate-180" : ""} />
      </button>
    );
  };

  const sash = (which: 1 | 2, col?: "left" | "right", onCol?: () => void) => (
    <SplitSash
      isH={which === 2 || p.isH}
      val={
        which === 1 ? (p.px ? Math.round(st.a) : Math.round(st.a * 100)) : Math.round(st.b * 100)
      }
      min={p.tri ? 8 : 0}
      max={which === 1 && p.px ? (p.maxFirstPx ?? 1600) : p.tri ? 80 : 100}
      label={resizeHint}
      onDrag={onDrag(which)}
      onReset={() => commit({ ...p.def })}
      col={col}
      onCol={onCol}
    />
  );

  const basisA = p.px ? `${st.a}px` : `${(st.a * 100).toFixed(4)}%`;
  const minA = `min(${p.mins[0]}px, ${p.tri ? 30 : 45}%)`;
  const maxA = p.tri
    ? undefined
    : p.maxFirstPx
      ? `min(${p.maxFirstPx}px, calc(100% - min(${p.mins[1]}px, 45%)))`
      : `calc(100% - min(${p.mins[1]}px, 45%))`;
  const firstFull = Boolean(p.hideB || (!p.tri && st.cb));
  const styleA = firstFull
    ? undefined
    : p.isH
      ? { flex: `0 0 ${basisA}`, minWidth: minA, maxWidth: maxA }
      : { flex: `0 0 ${basisA}`, minHeight: minA, maxHeight: maxA };
  const s1Col = p.colA ? "left" : !p.tri && p.colB ? "right" : undefined;

  return (
    <div
      ref={boxRef}
      class={`flex h-full w-full min-h-0 min-w-0 overflow-hidden ${p.isH ? "flex-row" : "flex-col"} ${p.cls ?? ""}`}
    >
      {!p.hideB && st.ca ? (
        rail("first", p.isH, () => commit({ ...st, ca: false }))
      ) : (
        <div style={styleA} class={`min-h-0 min-w-0 overflow-hidden ${firstFull ? "flex-1" : ""}`}>
          {p.panes[0]}
        </div>
      )}
      {!p.hideB &&
        !st.ca &&
        (p.tri || !st.cb) &&
        sash(
          1,
          s1Col,
          s1Col
            ? () => commit(s1Col === "left" ? { ...st, ca: true } : { ...st, cb: true })
            : undefined,
        )}
      {!p.hideB &&
        (!p.tri && st.cb ? (
          rail("second", p.isH, () => commit({ ...st, cb: false }))
        ) : (
          <div
            style={p.tri ? { minWidth: `min(${p.mins[1]}px, 35%)` } : undefined}
            class="min-h-0 min-w-0 flex-1 overflow-hidden"
          >
            {p.panes[1]}
          </div>
        ))}
      {p.tri &&
        (st.cb ? (
          rail("second", true, () => commit({ ...st, cb: false }))
        ) : (
          <>
            {sash(
              2,
              p.colB ? "right" : undefined,
              p.colB ? () => commit({ ...st, cb: true }) : undefined,
            )}
            <div
              style={{
                flex: `0 0 ${(st.b * 100).toFixed(4)}%`,
                minWidth: `min(${p.mins[2]}px, 30%)`,
              }}
              class="min-h-0 min-w-0 overflow-hidden"
            >
              {p.panes[2]}
            </div>
          </>
        ))}
    </div>
  );
}

export function SplitPane(p: SplitPaneProps) {
  const px = p.defaultFirstPx !== undefined;
  const a = px ? (p.defaultFirstPx ?? 240) : clamp(p.defaultRatio ?? 0.5, 0.1, 0.9);
  return (
    <SplitFrame
      cfg={{
        isH: (p.direction ?? "horizontal") === "horizontal",
        px,
        tri: false,
        hideB: p.secondHidden,
        key: p.storageKey ? `droidxray.split.${p.storageKey}` : undefined,
        def: { a, b: 0, ca: false, cb: false },
        mins: [p.minFirstPx ?? 180, p.minSecondPx ?? 180, 0],
        maxFirstPx: p.maxFirstPx,
        colA: Boolean(p.collapsibleFirst),
        colB: Boolean(p.collapsibleSecond),
        panes: [p.first, p.second],
        cls: p.class,
      }}
    />
  );
}

export function TripleSplitPane(p: TripleSplitPaneProps) {
  return (
    <SplitFrame
      cfg={{
        isH: true,
        px: false,
        tri: true,
        key: p.storageKey ? `droidxray.split3.${p.storageKey}` : undefined,
        def: {
          a: p.defaultLeftRatio ?? 0.38,
          b: p.defaultRightRatio ?? 0.26,
          ca: false,
          cb: false,
        },
        mins: [p.minLeftPx ?? 200, p.minCenterPx ?? 220, p.minRightPx ?? 200],
        colA: Boolean(p.collapsibleLeft),
        colB: Boolean(p.collapsibleRight),
        panes: [p.left, p.center, p.right],
        cls: p.class,
      }}
    />
  );
}
