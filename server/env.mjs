import fs from 'node:fs';
import path from 'node:path';

let loaded = false;

/**
 * Lightweight zero-dependency server-side .env loader.
 * Loads `.env.local` then `.env` into process.env without overriding existing OS/Vercel env vars.
 */
export function loadServerEnv(rootDir = process.cwd()) {
  if (loaded) return;
  loaded = true;

  const candidates = ['.env.local', '.env'];
  for (const file of candidates) {
    const fullPath = path.resolve(rootDir, file);
    if (!fs.existsSync(fullPath)) continue;
    try {
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }
    } catch {
      // Ignore unreadable env files
    }
  }
}
