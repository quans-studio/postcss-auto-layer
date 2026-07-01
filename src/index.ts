import type { ChildNode, Plugin, Root } from "postcss";
import postcss from "postcss";

export interface PluginOptions {
  /**
   * Layer names to detect from the file path.
   * @example ['app', 'pages', 'widgets', 'features', 'entities', 'shared']
   */
  layers: string[];

  /**
   * Patterns of file paths that should be skipped entirely (not wrapped).
   * @default []
   */
  skipPatterns?: RegExp[];
}

const NODE_MODULES_PATTERN = /\/node_modules\//;

/** Nodes that must stay at the top level and must not be wrapped inside @layer. */
function isUnwrappable(node: ChildNode): boolean {
  const isAtRule = node.type === "atrule";
  const isCharset = isAtRule && node.name === "charset";
  const isImport = isAtRule && node.name === "import";
  const isLayer = isAtRule && node.name === "layer" && !node.nodes?.length;

  return isCharset || isImport || isLayer;
}

function isAlreadyWrapped(root: Root): boolean {
  const wrappable = root.nodes.filter(
    (n) => !isUnwrappable(n) && n.type !== "comment",
  );

  if (wrappable.length !== 1) return false;

  const only = wrappable[0];
  return (
    only.type === "atrule" &&
    only.name === "layer" &&
    Boolean(only.nodes?.length)
  );
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/");
}

function buildDefaultDetector(
  layers: string[],
): (filePath: string) => string | null {
  const layerPattern = new RegExp(
    `\/(${layers
      .filter(Boolean)
      .map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|")})\\/`,
  );

  return (filePath: string): string | null => {
    const normalized = normalizePath(filePath);

    if (NODE_MODULES_PATTERN.test(normalized)) {
      return "vendor";
    }

    const match = normalized.match(layerPattern);
    return match ? (match[1] ?? null) : null;
  };
}

function postcssAutoLayer(opts: PluginOptions): Plugin {
  const { layers, skipPatterns = [] } = opts;

  return {
    postcssPlugin: "postcss-auto-layer",

    Once(root, { result }) {
      const filePath = result.opts.from;

      if (!filePath) return;

      const normalizedPath = normalizePath(filePath);

      if (skipPatterns.some((p) => p.test(normalizedPath))) return;

      const detectLayer = buildDefaultDetector(layers);

      const layer = detectLayer(normalizedPath);

      if (!layer || isAlreadyWrapped(root)) return;

      const nodesToWrap = root.nodes.filter((node) => !isUnwrappable(node));

      if (nodesToWrap.length === 0) return;

      const layerRule = postcss.atRule({
        name: "layer",
        params: layer,
        raws: { afterName: " ", between: " ", after: " " },
      });

      for (let i = 0; i < nodesToWrap.length; i++) {
        const cloned = nodesToWrap[i]!.clone();
        // Force a leading space on the first child so output is `@layer x { .rule { } }`
        // instead of `@layer x {.rule { } }` (PostCSS preserves original raws.before).
        if (i === 0) cloned.raws.before = " ";
        layerRule.append(cloned);
        nodesToWrap[i]!.remove();
      }

      // If there are remaining nodes (e.g. @layer order declarations), add a
      // newline before the wrapper so the output stays readable.
      if (root.nodes.length > 0) layerRule.raws.before = "\n";

      root.append(layerRule);
    },
  };
}

postcssAutoLayer.postcss = true;

export default postcssAutoLayer;
