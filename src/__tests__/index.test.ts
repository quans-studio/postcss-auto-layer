import postcss from "postcss";
import { describe, expect, it } from "vitest";
import plugin, { PluginOptions } from "../index";

const DEFAULT_LAYERS = [
  "app",
  "pages",
  "widgets",
  "features",
  "entities",
  "shared",
];

async function run(
  input: string,
  from: string,
  opts?: Omit<PluginOptions, "layers"> & { layers?: string[] },
): Promise<string> {
  const { layers = DEFAULT_LAYERS, ...restOpts } = opts ?? {};

  const result = await postcss([plugin({ layers, ...restOpts })]).process(
    input,
    { from },
  );
  return result.css;
}

describe("layer detection", () => {
  it("wraps shared layer", async () => {
    const css = ".btn { color: red; }";
    const result = await run(css, "/project/src/shared/ui/button.css");
    expect(result).toBe("@layer shared { .btn { color: red; } }");
  });

  it("wraps features layer", async () => {
    const css = ".modal { display: flex; }";
    const result = await run(css, "/project/src/features/auth/styles.css");
    expect(result).toBe("@layer features { .modal { display: flex; } }");
  });

  it("wraps vendor layer for node_modules", async () => {
    const css = ".lib { margin: 0; }";
    const result = await run(css, "/project/node_modules/some-lib/index.css");
    expect(result).toBe("@layer vendor { .lib { margin: 0; } }");
  });

  it("does not wrap files without a matching layer", async () => {
    const css = ".root { font-size: 16px; }";
    const result = await run(css, "/project/src/main.css");
    expect(result).toBe(css);
  });

  it("does not wrap when filePath is undefined", async () => {
    const css = ".a { color: blue; }";
    const result = await postcss([plugin({ layers: DEFAULT_LAYERS })]).process(
      css,
      { from: undefined },
    );
    expect(result.css).toBe(css);
  });

  it("normalizes Windows paths", async () => {
    const css = ".btn { color: red; }";
    const result = await run(css, "C:\\project\\src\\shared\\ui\\button.css");
    expect(result).toBe("@layer shared { .btn { color: red; } }");
  });
});

describe("@layer order declarations", () => {
  it("keeps @layer order declarations outside the wrapper", async () => {
    const css = "@layer app, shared;\n.btn { color: red; }";
    const result = await run(css, "/project/src/shared/ui/button.css");
    expect(result).toBe(
      "@layer app, shared;\n@layer shared { .btn { color: red; } }",
    );
  });

  it("does not wrap a file that contains only a @layer order declaration", async () => {
    const css = "@layer app, shared;";
    const result = await run(css, "/project/src/shared/ui/button.css");
    expect(result).toBe(css);
  });
});

describe("@import and @charset handling", () => {
  it("does not wrap CSS @import inside @layer", async () => {
    const css = '@import "reset.css";\n.btn { color: red; }';
    const result = await run(css, "/project/src/shared/ui/button.css");
    expect(result).toContain('@import "reset.css"');
    expect(result).not.toMatch(/@layer shared \{[^}]*@import/);
  });

  it("does not wrap @charset inside @layer", async () => {
    const css = '@charset "UTF-8";\n.btn { color: red; }';
    const result = await run(css, "/project/src/shared/ui/button.css");
    expect(result).toContain('@charset "UTF-8"');
    expect(result).not.toMatch(/@layer shared \{[^}]*@charset/);
  });
});

describe("already wrapped detection", () => {
  it("does not double-wrap an already wrapped file", async () => {
    const css = "@layer shared { .btn { color: red; } }";
    const result = await run(css, "/project/src/shared/ui/button.css");
    expect(result).toBe(css);
  });

  it("wraps if there are multiple top-level rules (not already wrapped)", async () => {
    const css = "@layer shared { .a { color: red; } }\n.b { color: blue; }";
    const result = await run(css, "/project/src/shared/ui/button.css");
    expect(result).toContain("@layer shared {");
    expect(result).toContain(".b { color: blue; }");
  });
});

describe("options", () => {
  it("respects custom layers list", async () => {
    const css = ".page { margin: 0; }";
    const result = await run(css, "/project/src/pages/home/styles.css", {
      layers: ["pages", "widgets"],
    });
    expect(result).toBe("@layer pages { .page { margin: 0; } }");
  });

  it("respects skipPatterns", async () => {
    const css = ".global { color: red; }";
    const result = await run(css, "/project/src/shared/styles/main.css", {
      skipPatterns: [/\/shared\/styles\//],
    });
    expect(result).toBe(css);
  });
});
