import { useMemo } from "preact/hooks";
import type { UiNode } from "../../transport";

export interface IndexedUiNode {
  key: string;
  node: UiNode;
  depth: number;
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
  const { width, height, drawable } = useMemo(() => {
    let maxR = 1080;
    let maxB = 1920;
    let foundBounds = false;
    const valid: { key: string; node: UiNode; l: number; t: number; w: number; h: number }[] = [];

    for (const item of flatNodes) {
      const b = item.node.bounds;
      if (b?.length !== 4) {
        continue;
      }
      const [l, t, r, bot] = b;
      const w = r - l;
      const h = bot - t;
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
      valid.push({ key: item.key, node: item.node, l, t, w, h });
    }
    return {
      width: Math.max(320, maxR),
      height: Math.max(480, maxB),
      drawable: valid,
    };
  }, [flatNodes]);

  return (
    <div class="flex h-full flex-col items-center justify-center overflow-auto bg-[#090c11] p-3">
      <div class="mb-2 flex w-full items-center justify-between font-mono-tabular text-[10px] text-zinc-500">
        <span>
          Wireframe Canvas ({width}×{height} px)
        </span>
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center gap-1">
            <span class="h-2 w-2 rounded-xs bg-cyan-400/70" /> Compose
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="h-2 w-2 rounded-xs bg-emerald-400/60" /> View
          </span>
        </div>
      </div>

      <div class="flex flex-1 w-full items-center justify-center min-h-[260px]">
        <div
          class="relative h-full max-h-[620px] max-w-full rounded border border-[#253042] bg-[#0d1118] shadow-inner overflow-hidden"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          {drawable.map(({ key, node, l, t, w, h }) => {
            const isSelected = key === selectedKey;
            const isHovered = key === hoveredKey;
            const isCompose = node.framework === "compose";
            const label = [node.framework, node.role || node.className, node.testTag, node.text]
              .filter(Boolean)
              .join(" · ");

            const borderStyle = isSelected
              ? "border-2 border-amber-400 bg-amber-400/12"
              : isHovered
                ? "border-2 border-white bg-white/10"
                : isCompose
                  ? "border border-cyan-400/60 bg-cyan-400/5 hover:border-cyan-300"
                  : "border border-emerald-400/35 bg-emerald-400/3 hover:border-emerald-300";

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
                  top: `${(t / height) * 100}%`,
                  width: `${(w / width) * 100}%`,
                  height: `${(h / height) * 100}%`,
                }}
                class={`absolute p-0 transition-colors focus:outline-none focus:ring-1 focus:ring-amber-400 ${borderStyle}`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
