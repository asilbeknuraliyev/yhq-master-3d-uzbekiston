import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadServerEnv } from './env.mjs';
import { applySecurityHeaders } from './auth.mjs';
import { handleApiRequest } from './apiRouter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

loadServerEnv(ROOT_DIR);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg',
  '.ttf': 'font/ttf',
  '.json': 'application/json; charset=utf-8',
};

const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath.startsWith('/api/')) {
    handleApiRequest(req, res, () => {
      applySecurityHeaders(res, true);
      res.statusCode = 404;
      res.end('Not found');
    });
    return;
  }

  // Dedicated /admin route served with strict noindex & security headers
  if (urlPath === '/admin' || urlPath === '/admin/') {
    const adminHtml = path.join(DIST_DIR, 'admin.html');
    if (fs.existsSync(adminHtml)) {
      applySecurityHeaders(res, true);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      fs.createReadStream(adminHtml).pipe(res);
      return;
    }
  }

  const safeRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const fullPath = path.resolve(DIST_DIR, safeRel);
  if (!fullPath.startsWith(DIST_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.statusCode = 404;
    res.end('Topilmadi');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  applySecurityHeaders(res, safeRel === 'admin.html');
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`YHQ Master 3D server ishga tushdi: http://localhost:${PORT} (Admin: /admin)`);
});
