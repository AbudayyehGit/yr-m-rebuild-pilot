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
      // Serves extensionless route URLs (e.g. /tools/quote-builder) from matching .html files in dev.
      {
        name: 'clean-html-urls-dev',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            if (req.url) {
              const [pathname, search = ''] = req.url.split('?');
              if (pathname && pathname !== '/' && !path.extname(pathname) && !pathname.startsWith('/@')) {
                const candidate = path.resolve(__dirname, `.${pathname}.html`);
                if (candidate.startsWith(__dirname) && fs.existsSync(candidate)) {
                  req.url = `${pathname}.html${search ? `?${search}` : ''}`;
                }
              }
            }
            next();
          });
        },
      },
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
          // Preserve direct /assets/css/*, /assets/js/*, and /STARTER_DATA.json URLs in dist/
          for (const dir of ['assets/css', 'assets/js']) {
            const srcDir = path.resolve(__dirname, dir);
            const destDir = path.resolve(distDir, dir);
            if (fs.existsSync(distDir) && fs.existsSync(srcDir)) {
              fs.cpSync(srcDir, destDir, {recursive: true, force: true});
            }
          }
          const starterSrc = path.resolve(__dirname, 'STARTER_DATA.json');
          if (fs.existsSync(distDir) && fs.existsSync(starterSrc)) {
            fs.cpSync(starterSrc, path.resolve(distDir, 'STARTER_DATA.json'), {force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          index: path.resolve(__dirname, 'index.html'),
          la: path.resolve(__dirname, 'la.html'),
          hvac: path.resolve(__dirname, 'hvac.html'),
          electrical: path.resolve(__dirname, 'electrical.html'),
          plumbing: path.resolve(__dirname, 'plumbing.html'),
          portal: path.resolve(__dirname, 'portal.html'),
          admin: path.resolve(__dirname, 'admin.html'),
          quoteBuilder: path.resolve(__dirname, 'tools/quote-builder.html'),
          hvacCalc: path.resolve(__dirname, 'tools/hvac-calc.html'),
          electricalCalc: path.resolve(__dirname, 'tools/electrical-calc.html'),
          plumbingCalc: path.resolve(__dirname, 'tools/plumbing-calc.html'),
          logopsToolbox: path.resolve(__dirname, 'tools/logops-toolbox.html'),
        },
      },
    },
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
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
