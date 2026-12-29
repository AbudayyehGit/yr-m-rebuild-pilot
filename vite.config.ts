import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {pathToFileURL} from 'url';
import type {Connect} from 'vite';
import {defineConfig} from 'vite';

const ROOT_DIR = fs.existsSync(path.resolve(import.meta.dirname, 'api'))
  ? import.meta.dirname
  : process.cwd();
const CLEAN_ROUTES = new Set(['/catalog', '/la', '/hvac', '/electrical', '/plumbing', '/examples', '/portal', '/admin', '/terms']);
const REDIRECTS = new Map([['/los-angeles-trade-shops', '/la']]);

const API_ROUTES = new Map([
  ['/api/session', './api/session.js'],
  ['/api/orders', './api/orders.js'],
  ['/api/create-checkout-session', './api/create-checkout-session.js'],
  ['/api/stripe-webhook', './api/stripe-webhook.js'],
  ['/api/checkout-status', './api/checkout-status.js'],
  ['/api/charge-milestone-2', './api/charge-milestone-2.js'],
  ['/api/handoff-zip', './api/handoff-zip.js'],
  ['/api/sandbox-demo', './api/sandbox-demo.js'],
]);

function createRouteMiddleware(): Connect.NextHandleFunction {
  return async (req, res, next) => {
    if (!req.url) return next();
    const qIndex = req.url.indexOf('?');
    const rawPath = qIndex >= 0 ? req.url.slice(0, qIndex) : req.url;
    const search = qIndex >= 0 ? req.url.slice(qIndex) : '';
    const pathname = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;

    const apiModule = API_ROUTES.get(pathname);
    if (apiModule) {
      try {
        const modUrl = pathToFileURL(path.resolve(ROOT_DIR, apiModule)).href;
        const mod = await import(/* @vite-ignore */ modUrl);
        await mod.default(req, res);
      } catch (err) {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              error: {
                code: 'INTERNAL_API_ERROR',
                message: err instanceof Error ? err.message : 'Unexpected server error',
              },
            }),
          );
        }
      }
      return;
    }

    const redirectTarget = REDIRECTS.get(pathname);
    if (redirectTarget) {
      res.writeHead(301, {Location: `${redirectTarget}${search}`});
      res.end();
      return;
    }

    if (CLEAN_ROUTES.has(pathname)) {
      req.url = `${pathname}/index.html${search}`;
    }
    next();
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies unbundled strict-CSP sources and route HTML files into dist/
      // so root-relative module/style URLs resolve identically in production.
      {
        name: 'copy-unbundled-static-site',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const staticEntries = [
            'index.html',
            'src',
            'schemas',
            'vercel.json',
            'netlify.toml',
            'la',
            'hvac',
            'electrical',
            'plumbing',
            'examples',
            'catalog',
            'portal',
            'admin',
            'terms',
          ];
          for (const entry of staticEntries) {
            const from = path.resolve(ROOT_DIR, entry);
            const to = path.resolve(distDir, entry);
            if (fs.existsSync(from)) {
              fs.cpSync(from, to, {recursive: true, force: true});
            }
          }
          // Remove unused Vite-hashed entry bundles since routes load /src/pages/*.js directly
          const distAssetsDir = path.resolve(distDir, 'assets');
          if (fs.existsSync(distAssetsDir)) {
            for (const entry of fs.readdirSync(distAssetsDir)) {
              if (/^index-[A-Za-z0-9_-]+\.(?:js|css)$/.test(entry)) {
                fs.rmSync(path.resolve(distAssetsDir, entry), {force: true});
              }
            }
          }
        },
      },
      {
        name: 'clean-route-rewrite-and-redirects',
        configureServer(server) {
          server.middlewares.use(createRouteMiddleware());
        },
        configurePreviewServer(server) {
          server.middlewares.use(createRouteMiddleware());
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': ROOT_DIR,
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
