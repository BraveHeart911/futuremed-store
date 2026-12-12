import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    "BASE_PATH environment variable is required but was not provided.",
  );
}

export default defineConfig({
  base: basePath,
  plugins: [
    {
      name: "private-product-source-files",
      configureServer(server) {
        server.middlewares.use((req,res,next)=>{
          // Product files are served ONLY by the API's per-record authorization route.
          let pathname: string;
          try { pathname=decodeURIComponent(new URL(req.url ?? "/", "http://dev.invalid").pathname); }
          catch { res.statusCode=404;res.end();return; }
          if (pathname.includes("/product-images/")) {
            const raw=new URL(req.url ?? "/", "http://dev.invalid").pathname;
            const source=raw.slice(raw.indexOf("/product-images/"));
            res.statusCode=302;res.setHeader("Cache-Control","no-store");
            res.setHeader("Location",`${basePath}api/catalog-image-source?path=${encodeURIComponent(source)}`);
            res.end();return;
          }
          if (pathname.includes("/admin/store-preview")) { res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive"); }
          next();
        });
      },
    },
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    // Local (non-Replit) development: forward /api to the API server when API_PROXY is set.
    ...(process.env.API_PROXY ? { proxy: { "/api": { target: process.env.API_PROXY, changeOrigin: false } } } : {}),
    fs: {
      strict: true,
      // Only the storefront, its one shared client package and installed dependencies may be served through /@fs.
      // Without this, Vite allows the whole pnpm workspace: server source, SQL scripts and notes were readable
      // from the public Development preview URL.
      allow: [
        path.resolve(import.meta.dirname),
        path.resolve(import.meta.dirname, "..", "..", "lib", "api-client-react"),
        path.resolve(import.meta.dirname, "..", "..", "node_modules"),
        path.resolve(import.meta.dirname, "node_modules"),
      ],
      // Keep Vite's defaults and forbid private workspace material through /@fs.
      deny: [
        ".env", ".env.*", "*.{crt,pem}", "**/.git/**",
        "**/db-backups/**", "**/integration-staging/**",
        "**/generated-artifacts/**", "**/attached_assets/**",
        "**/.local/**", "**/.agents/**",
        "**/product-images/**",
      ],
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
