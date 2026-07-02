import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs", "esm"],
  dts: true,
  clean: true,
  sourcemap: false,
  minify: false,
  silent: false,
  external: ["postcss"],
  esbuildOptions(options, context) {
    if (context.format === "cjs") {
      options.footer = {
        js: "module.exports = module.exports.default;",
      };
    }
  },
});
