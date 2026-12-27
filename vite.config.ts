import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const staticEntries = [
            'index.html',
            'app.js',
            'tokens.css',
            'primitives.css',
            'quote.schema.json',
            'sitemap.xml',
            'vercel.json',
            'netlify.toml',
            'la',
            'hvac',
            'electrical',
            'plumbing',
            'catalog',
            'portal',
            'catalog-data.js',
            'tool-engines.js',
            'auth-gate.js',
            'bag-ui.js',
          ];
          for (const entry of staticEntries) {
            const from = path.resolve(__dirname, entry);
            const to = path.resolve(distDir, entry);
            if (fs.existsSync(from)) {
              fs.cpSync(from, to, {recursive: true, force: true});
            }
          }
          const coreEngineSrc = path.resolve(__dirname, 'src/core-engine.js');
          const coreEngineDistDir = path.resolve(distDir, 'src');
          if (fs.existsSync(coreEngineSrc)) {
            fs.mkdirSync(coreEngineDistDir, {recursive: true});
            fs.copyFileSync(coreEngineSrc, path.resolve(coreEngineDistDir, 'core-engine.js'));
          }
          const staleDrafts = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(staleDrafts)) {
            fs.rmSync(staleDrafts, {recursive: true, force: true});
          }
          const activeLogoSrc = path.resolve(__dirname, 'public/assets/aistudio/YouRadius_Logo_b81a6b0c.png');
          if (fs.existsSync(activeLogoSrc)) {
            fs.mkdirSync(staleDrafts, {recursive: true});
            fs.copyFileSync(activeLogoSrc, path.resolve(staleDrafts, 'YouRadius_Logo_b81a6b0c.png'));
          }
        },
      },
      {
        name: 'clean-route-dev-rewrite',
        apply: 'serve',
        configureServer(server) {
          const cleanRoutes = new Set(['/catalog', '/la', '/hvac', '/electrical', '/plumbing', '/portal']);
          server.middlewares.use((req, _res, next) => {
            if (!req.url) return next();
            const qIndex = req.url.indexOf('?');
            const pathname = qIndex >= 0 ? req.url.slice(0, qIndex) : req.url;
            const search = qIndex >= 0 ? req.url.slice(qIndex) : '';
            if (cleanRoutes.has(pathname)) {
              req.url = `${pathname}/index.html${search}`;
            }
            next();
          });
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
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
