import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { handleApiRequest } from './server/apiRouter.mjs';
import { applySecurityHeaders } from './server/auth.mjs';
import { loadServerEnv } from './server/env.mjs';

loadServerEnv(__dirname);

/**
 * Bridges:
 * 1. Legacy `assets/` folder serving & build copy
 * 2. Server-side `/api/admin/*` and `/api/analytics/event` endpoints (real HttpOnly JWT + scrypt)
 * 3. Dedicated `/admin` route rewrite with strict security & noindex headers
 */
function yhqServerAndAssetsBridge() {
  const assetsDir = path.resolve(__dirname, 'assets');

  const attachMiddlewares = (middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      const urlPath = (req.url || '').split('?')[0];

      // 1. Server-side API routes (/api/admin/* and /api/analytics/event)
      if (urlPath.startsWith('/api/')) {
        handleApiRequest(req, res, next);
        return;
      }

      // 2. Rewrite /admin -> /admin.html with strict security headers
      if (urlPath === '/admin' || urlPath === '/admin/' || urlPath === '/admin.html') {
        applySecurityHeaders(res, true);
        if (urlPath === '/admin' || urlPath === '/admin/') {
          req.url = '/admin.html';
        }
        return next();
      }

      // 3. Legacy /assets/ bridge
      if (!urlPath.startsWith('/assets/')) return next();
      const rel = urlPath.replace(/^\/assets\//, '');
      const full = path.resolve(assetsDir, rel);
      if (!full.startsWith(assetsDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        return next();
      }
      const ext = path.extname(full).toLowerCase();
      const mime: Record<string, string> = {
        '.glb': 'model/gltf-binary',
        '.gltf': 'model/gltf+json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.mp3': 'audio/mpeg',
        '.ttf': 'font/ttf',
        '.txt': 'text/plain',
      };
      res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
      fs.createReadStream(full).pipe(res);
    });
  };

  return {
    name: 'yhq-server-assets-bridge',
    configureServer(server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }) {
      attachMiddlewares(server.middlewares);
    },
    configurePreviewServer(server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }) {
      attachMiddlewares(server.middlewares);
    },
    closeBundle() {
      const outAssets = path.resolve(__dirname, 'dist', 'assets');
      if (fs.existsSync(assetsDir)) {
        fs.cpSync(assetsDir, outAssets, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: 'public',
  plugins: [yhqServerAndAssetsBridge()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        admin: path.resolve(__dirname, 'admin.html'),
      },
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    cors: false,
  },
});
