import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, type UserConfig } from "vite";

const local = process.env.OPENHEARD_LOCAL === "1";

export default defineConfig(({ mode }): UserConfig => {
  const chainWorker = mode === "chain-preview" || mode === "chain-production";
  if (chainWorker && local) throw new Error("Chain must use Cloudflare bindings");
  if (mode === "chain-local" && !local) throw new Error("Chain local review requires SQLite");
  return {
    ...(chainWorker ? {
      envDir: false,
      define: { __CHAIN_SOURCE_REVISION__: JSON.stringify(process.env.CHAIN_SOURCE_REVISION ?? "") },
    } : {}),
    server: {
      port: 3001,
    },
    build: {
      modulePreload: { polyfill: false },
      rollupOptions: {
        // resolved by workerd at runtime; node builds cannot bundle it
        external: local ? [] : ["cloudflare:workers"],
      },
      rolldownOptions: {
        external: local ? [] : ["cloudflare:workers"],
        output: {
          codeSplitting: {
            groups: [
              {
                name: "react-vendor",
                test: /[\\/]node_modules[\\/](react|react-dom)[\\/]/,
              },
            ],
          },
        },
      },
    },
    resolve: {
      tsconfigPaths: true,
      alias: local
        ? { "cloudflare:workers": fileURLToPath(new URL("../../packages/env/src/local.ts", import.meta.url)) }
        : {},
    },
    ssr: chainWorker
      ? { noExternal: true, resolve: { conditions: ["workerd", "worker", "module", "node", "production"] } }
      : { external: ["@libsql/client", "libsql"] }, // native sqlite stays external in local mode
    environments: {
      ssr: {
        build: {
          // One server file. Split chunks can import each other in a cycle on workerd
          // and evaluate a drizzle table before its base class exists.
          rolldownOptions: { output: { codeSplitting: false } },
        },
      },
    },
    plugins: [tailwindcss(), tanstackStart(), viteReact({ compiler: true })],
  };
});
