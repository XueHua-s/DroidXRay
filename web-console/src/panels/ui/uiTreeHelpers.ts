import type { LocaleId, TranslationParams } from "../../i18n";
import type { UiNode, UiScreenshotResult } from "../../transport";

export interface IndexedUiNode {
  key: string;
  node: UiNode;
  depth: number;
}

export interface DrawableUiNode {
  key: string;
  node: UiNode;
  depth: number;
  order: number;
  l: number;
  t: number;
  w: number;
  h: number;
  area: number;
}

export interface SearchState {
  matchedKeys: Set<string>;
  visibleSubtreeKeys: Set<string>;
  matchCount: number;
}

export interface TapCommandInfo {
  cx: number;
  cy: number;
  cmd: string;
}

export interface CanvasGeometry {
  width: number;
  height: number;
  drawable: DrawableUiNode[];
  paintOrdered: DrawableUiNode[];
}

export function buildCanvasGeometry(
  flatNodes: IndexedUiNode[],
  screenshot: UiScreenshotResult | null,
): CanvasGeometry {
  let maxR = 1080;
  let maxB = 1920;
  let found = false;
  const valid: DrawableUiNode[] = [];

  for (let i = 0; i < flatNodes.length; i++) {
    const item = flatNodes[i];
    const b = item?.node.bounds;
    if (!item || b?.length !== 4) continue;
    const [l, top, r, bot] = b;
    const w = r - l;
    const h = bot - top;
    if (w <= 0 || h <= 0) continue;
    if (!found) {
      maxR = r;
      maxB = bot;
      found = true;
    } else {
      if (r > maxR) maxR = r;
      if (bot > maxB) maxB = bot;
    }
    valid.push({
      key: item.key,
      node: item.node,
      depth: item.depth,
      order: i,
      l,
      t: top,
      w,
      h,
      area: w * h,
    });
  }
  const paintOrdered = [...valid].sort((a, b) => b.area - a.area || a.depth - b.depth);
  const shotW = screenshot && screenshot.screenWidth > 0 ? screenshot.screenWidth : 0;
  const shotH = screenshot && screenshot.screenHeight > 0 ? screenshot.screenHeight : 0;
  return {
    width: shotW > 0 ? shotW : Math.max(320, maxR),
    height: shotH > 0 ? shotH : Math.max(480, maxB),
    drawable: valid,
    paintOrdered,
  };
}

export function flattenUiNodes(roots: UiNode[]): IndexedUiNode[] {
  const list: IndexedUiNode[] = [];
  const walk = (node: UiNode, path: string, depth: number) => {
    list.push({ key: path, node, depth });
    const children = node.children ?? [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child) walk(child, `${path}.${i}`, depth + 1);
    }
  };
  for (let i = 0; i < roots.length; i++) {
    const root = roots[i];
    if (root) walk(root, String(i), 0);
  }
  return list;
}

export function nodeLabel(node: UiNode): string {
  if (node.role) return node.role;
  if (node.className) {
    const parts = node.className.split(".");
    return parts[parts.length - 1] ?? node.className;
  }
  return node.framework === "compose" ? "ComposeNode" : "View";
}

export function shortNodeTitle(node: UiNode): string {
  const base = nodeLabel(node);
  if (node.testTag) return `${base}#${node.testTag}`;
  if (node.resourceId) {
    const slash = node.resourceId.lastIndexOf("/");
    const idShort = slash >= 0 ? node.resourceId.slice(slash + 1) : node.resourceId;
    return `${base}#${idShort}`;
  }
  return base;
}

function matchesSearch(node: UiNode, q: string): boolean {
  return [
    node.text,
    node.testTag,
    node.resourceId,
    node.className,
    node.role,
    node.contentDescription,
  ].some((v) => typeof v === "string" && v.length > 0 && v.toLowerCase().includes(q));
}

export function buildSearchState(roots: UiNode[], rawQuery: string): SearchState | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;
  const matchedKeys = new Set<string>();
  const visibleSubtreeKeys = new Set<string>();

  const walk = (node: UiNode, path: string): boolean => {
    const selfHit = matchesSearch(node, q);
    if (selfHit) matchedKeys.add(path);
    let childHit = false;
    const children = node.children ?? [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child && walk(child, `${path}.${i}`)) childHit = true;
    }
    if (selfHit || childHit) {
      visibleSubtreeKeys.add(path);
      return true;
    }
    return false;
  };

  for (let i = 0; i < roots.length; i++) {
    const root = roots[i];
    if (root) walk(root, String(i));
  }
  return { matchedKeys, visibleSubtreeKeys, matchCount: matchedKeys.size };
}

export function collectParentKeys(roots: UiNode[]): string[] {
  const keys: string[] = [];
  const walk = (node: UiNode, path: string) => {
    const children = node.children ?? [];
    if (children.length === 0) return;
    keys.push(path);
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child) walk(child, `${path}.${i}`);
    }
  };
  for (let i = 0; i < roots.length; i++) {
    const root = roots[i];
    if (root) walk(root, String(i));
  }
  return keys;
}

export function ancestorKeysOf(nodeKey: string): string[] {
  const parts = nodeKey.split(".");
  const out: string[] = [];
  for (let i = 1; i < parts.length; i++) {
    out.push(parts.slice(0, i).join("."));
  }
  return out;
}

export function parentKeyOf(nodeKey: string): string | null {
  const dot = nodeKey.lastIndexOf(".");
  return dot === -1 ? null : nodeKey.slice(0, dot);
}

export function buildBreadcrumbPath(
  nodeMap: Map<string, IndexedUiNode>,
  nodeKey: string | null,
): IndexedUiNode[] {
  if (!nodeKey) return [];
  const out: IndexedUiNode[] = [];
  for (const key of [...ancestorKeysOf(nodeKey), nodeKey]) {
    const item = nodeMap.get(key);
    if (item) out.push(item);
  }
  return out;
}

export function buildVisibleKeyList(
  roots: UiNode[],
  collapsed: Record<string, boolean>,
  visibleSubtreeKeys: Set<string> | null,
): string[] {
  const visible: string[] = [];
  const searching = visibleSubtreeKeys !== null;
  const walk = (node: UiNode, path: string) => {
    if (visibleSubtreeKeys && !visibleSubtreeKeys.has(path)) return;
    visible.push(path);
    if (!collapsed[path] || searching) {
      const children = node.children ?? [];
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child) walk(child, `${path}.${i}`);
      }
    }
  };
  for (let i = 0; i < roots.length; i++) {
    const root = roots[i];
    if (root) walk(root, String(i));
  }
  return visible;
}

export function findHitNodesAtPoint(
  drawable: DrawableUiNode[],
  x: number,
  y: number,
): DrawableUiNode[] {
  const hits: DrawableUiNode[] = [];
  for (const d of drawable) {
    if (x >= d.l && x <= d.l + d.w && y >= d.t && y <= d.t + d.h) hits.push(d);
  }
  hits.sort((a, b) => a.area - b.area || b.depth - a.depth || b.order - a.order);
  return hits;
}

export function computeTapCommand(bounds: UiNode["bounds"]): TapCommandInfo | null {
  if (bounds?.length !== 4) return null;
  const [l, top, r, bot] = bounds;
  if (r <= l || bot <= top) return null;
  const cx = Math.round((l + r) / 2);
  const cy = Math.round((top + bot) / 2);
  return { cx, cy, cmd: `adb shell input tap ${cx} ${cy}` };
}

export function serializeNodeForCopy(node: UiNode): string {
  const { children, ...rest } = node;
  const payload = children?.length ? { ...rest, childCount: children.length } : rest;
  return JSON.stringify(payload, null, 2);
}

/* Compact 8-locale micro-map for UI Inspector tooltips/labels */
const LOCALES: readonly LocaleId[] = ["en", "zh-CN", "zh-TW", "ja", "ko", "es", "fr", "de"];
type T8 = readonly [string, string, string, string, string, string, string, string];

const LABELS = {
  expandAll: [
    "Expand all",
    "全部展开",
    "全部展開",
    "すべて展開",
    "모두 펼치기",
    "Expandir",
    "Déplier",
    "Aufklappen",
  ],
  collapseAll: [
    "Collapse all",
    "全部折叠",
    "全部摺疊",
    "すべて折畳",
    "모두 접기",
    "Contraer",
    "Replier",
    "Zuklappen",
  ],
  matches: [
    "{count} matched",
    "匹配 {count}",
    "符合 {count}",
    "{count} 件一致",
    "{count}개 일치",
    "{count} coinc.",
    "{count} corr.",
    "{count} Treffer",
  ],
  zoomIn: ["Zoom in", "放大", "放大", "拡大", "확대", "Acercar", "Zoomer", "Vergrößern"],
  zoomOut: ["Zoom out", "缩小", "縮小", "縮小", "축소", "Alejar", "Dézoomer", "Verkleinern"],
  resetZoom: [
    "Fit & reset",
    "重置视图",
    "重設檢視",
    "リセット",
    "초기화",
    "Ajustar",
    "Réinit.",
    "Zurücksetzen",
  ],
  tapCmd: [
    "Tap cmd",
    "点击命令",
    "點擊命令",
    "Tap コマンド",
    "Tap 명령",
    "Cmd tap",
    "Cmd tap",
    "Tap-Befehl",
  ],
  modeBoth: [
    "Live + Boxes",
    "实机+线框",
    "實機+線框",
    "実機+枠",
    "실기+박스",
    "Real+Cajas",
    "Écran+Cadres",
    "Live+Rahmen",
  ],
  modeScreen: [
    "Live Screen",
    "仅实机",
    "僅實機",
    "実機のみ",
    "실기만",
    "Pantalla",
    "Écran seul",
    "Nur Screen",
  ],
  modeWireframe: [
    "Wireframe",
    "仅线框",
    "僅線框",
    "枠のみ",
    "와이어",
    "Wireframe",
    "Filaire",
    "Drahtgitter",
  ],
  liveUnavailable: [
    "Live screen unavailable — showing wireframe",
    "实机画面暂不可用 — 当前仅显示线框",
    "實機畫面暫不可用 — 目前僅顯示線框",
    "実機画面を取得できません",
    "실기 화면을 사용할 수 없습니다",
    "Pantalla en vivo no disponible",
    "Écran en direct indisponible",
    "Live-Bild nicht verfügbar",
  ],
} as const satisfies Record<string, T8>;

export type UiMicroLabelKey = keyof typeof LABELS;

export function uiMl(locale: LocaleId, key: UiMicroLabelKey, params?: TranslationParams): string {
  const idx = LOCALES.indexOf(locale);
  const entry = LABELS[key];
  const tpl = entry[Math.max(idx, 0)] ?? entry[0];
  if (!params) return tpl;
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) =>
    params[k] === undefined ? m : String(params[k]),
  );
}
