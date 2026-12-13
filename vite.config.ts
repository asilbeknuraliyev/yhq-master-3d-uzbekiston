import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Serves and copies the legacy `assets/` folder alongside `public/` so both
 * `public/models/*.glb` (user-dropped custom GLB cars) and `assets/**`
 * (existing models, textures, fonts, audio) resolve cleanly in dev and build.
 */
function serveAndCopyAssets() {
  const assetsDir = path.resolve(__dirname, 'assets');
  return {
    name: 'yhq-assets-bridge',
    configureServer(server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url || '').split('?')[0];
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
  plugins: [serveAndCopyAssets()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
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
  },
});
