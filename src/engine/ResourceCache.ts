import * as THREE from 'three';
import { SignCategory } from '../types';

export interface SignFallbackMeta {
  code: string;
  category: SignCategory;
  nameUz: string;
}

/**
 * Draws a crisp, accurate vector fallback sign onto a 256x256 canvas so that
 * NO traffic sign is EVER blank or invisible — even before async SVG decode
 * finishes or if a browser fails to rasterize a specific SVG feature.
 */
function drawFallbackSignCanvas(ctx: CanvasRenderingContext2D, meta?: SignFallbackMeta): void {
  const S = 256;
  const C = S / 2;
  ctx.clearRect(0, 0, S, S);

  const code = meta?.code ?? '!';
  const cat = meta?.category ?? 'warning';

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (code === '2.5') {
    // Red octagon STOP
    ctx.beginPath();
    const r = 108;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = C + Math.cos(a) * r;
      const y = C + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 62px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('STOP', C, C + 3);
  } else if (code === '2.4') {
    // Inverted red/white Give Way triangle
    ctx.beginPath();
    ctx.moveTo(C, 232);
    ctx.lineTo(24, 34);
    ctx.lineTo(232, 34);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#dc2626';
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else if (code === '2.1') {
    // Yellow diamond Main Road
    ctx.beginPath();
    ctx.moveTo(C, 18);
    ctx.lineTo(238, C);
    ctx.lineTo(C, 238);
    ctx.lineTo(18, C);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#111827';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(C, 54);
    ctx.lineTo(202, C);
    ctx.lineTo(C, 202);
    ctx.lineTo(54, C);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#111827';
    ctx.stroke();
  } else if (cat === 'warning') {
    // Upright red/white warning triangle
    ctx.beginPath();
    ctx.moveTo(C, 24);
    ctx.lineTo(232, 224);
    ctx.lineTo(24, 224);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#dc2626';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(code, C, 168);
  } else if (cat === 'prohibitory') {
    // White circle with thick red border
    ctx.beginPath();
    ctx.arc(C, C, 106, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 24;
    ctx.strokeStyle = '#dc2626';
    ctx.stroke();
    const speedMatch = meta?.nameUz.match(/(\d{2,3})/);
    ctx.fillStyle = '#111827';
    ctx.font = speedMatch ? '800 84px "Plus Jakarta Sans", sans-serif' : '800 52px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(speedMatch ? speedMatch[1] : code, C, C + 4);
  } else if (cat === 'mandatory') {
    // Solid blue circle
    ctx.beginPath();
    ctx.arc(C, C, 108, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(code, C, C + 4);
  } else if (cat === 'info' || cat === 'service') {
    // Rounded blue square
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(22, 22, 212, 212, 24);
    ctx.fill();
    ctx.stroke();
    if (cat === 'service') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(54, 48, 148, 124);
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(code, C, 112);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(code, C, C + 4);
    }
  } else {
    // Additional white plate with black border
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(18, 62, 220, 132, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = '800 48px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(code, C, C + 3);
  }

  ctx.restore();
}

/**
 * Global GPU Resource Cache (TextureCache, GeometryCache, MaterialCache).
 * Guarantees zero redundant GPU allocations across level reloads and zero
 * per-frame allocations inside the 60 FPS game loop.
 */
class ResourceCacheImpl {
  private textures = new Map<string, THREE.Texture>();
  private geometries = new Map<string, THREE.BufferGeometry>();
  private materials = new Map<string, THREE.Material>();
  private textureLoader = new THREE.TextureLoader();
  private maxAnisotropy = 4;

  public setMaxAnisotropy(maxAniso: number): void {
    this.maxAnisotropy = Math.max(1, Math.min(16, maxAniso));
    for (const tex of this.textures.values()) {
      tex.anisotropy = this.maxAnisotropy;
      tex.needsUpdate = true;
    }
  }

  public getMaxAnisotropy(): number {
    return this.maxAnisotropy;
  }

  public getTexture(key: string, factory: () => THREE.Texture): THREE.Texture {
    const existing = this.textures.get(key);
    if (existing) return existing;
    const tex = factory();
    tex.userData.sharedResource = true;
    this.textures.set(key, tex);
    return tex;
  }

  public loadRepeatingTexture(url: string, repeatX = 1, repeatY = 1): THREE.Texture {
    const key = `rep:${url}:${repeatX}:${repeatY}`;
    return this.getTexture(key, () => {
      const tex = this.textureLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = this.maxAnisotropy;
      return tex;
    });
  }

  /**
   * Procedural realistic dark charcoal gray asphalt (#2F343D) with subtle aggregate noise.
   * Never suffers from dark-texture x dark-color pitch-black multiplication!
   */
  public getProceduralAsphaltTexture(): THREE.CanvasTexture {
    return this.getTexture('proc:asphalt-v2', () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#2F343D';
      ctx.fillRect(0, 0, size, size);

      // Deterministic fine aggregate grain & subtle tire wear tracks
      let seed = 1337;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      // Subtle lighter/darker mineral speckles
      for (let i = 0; i < 4800; i++) {
        const x = Math.floor(rnd() * size);
        const y = Math.floor(rnd() * size);
        const bright = rnd() > 0.48;
        ctx.fillStyle = bright ? 'rgba(130, 142, 160, 0.14)' : 'rgba(20, 24, 30, 0.22)';
        ctx.fillRect(x, y, rnd() > 0.7 ? 2 : 1, rnd() > 0.7 ? 2 : 1);
      }

      // Faint longitudinal lane polish streaks
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(42, 0, 34, size);
      ctx.fillRect(180, 0, 34, size);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = this.maxAnisotropy;
      return tex;
    }) as THREE.CanvasTexture;
  }

  /**
   * Procedural light concrete gray sidewalk tiles (#94A3B8) with clean paver joints.
   */
  public getProceduralSidewalkTexture(): THREE.CanvasTexture {
    return this.getTexture('proc:sidewalk-v2', () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(0, 0, size, size);

      let seed = 4242;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      // Concrete subtle speckle
      for (let i = 0; i < 2400; i++) {
        const x = Math.floor(rnd() * size);
        const y = Math.floor(rnd() * size);
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(241, 245, 249, 0.16)' : 'rgba(51, 65, 85, 0.14)';
        ctx.fillRect(x, y, 2, 2);
      }

      // Crisp paving stone grid lines
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
      ctx.lineWidth = 2;
      for (let g = 0; g <= size; g += 64) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(size, g);
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 1);
      tex.anisotropy = this.maxAnisotropy;
      return tex;
    }) as THREE.CanvasTexture;
  }

  /**
   * Procedural natural green grass terrain texture (#3F7D3E) with soft organic variation.
   */
  public getProceduralGrassTexture(): THREE.CanvasTexture {
    return this.getTexture('proc:grass-v2', () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#3F7D3E';
      ctx.fillRect(0, 0, size, size);

      let seed = 7777;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      for (let i = 0; i < 3600; i++) {
        const x = Math.floor(rnd() * size);
        const y = Math.floor(rnd() * size);
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(102, 187, 106, 0.2)' : 'rgba(30, 80, 36, 0.24)';
        ctx.fillRect(x, y, 2, 3);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(36, 36);
      tex.anisotropy = this.maxAnisotropy;
      return tex;
    }) as THREE.CanvasTexture;
  }

  /**
   * Loads an official SVG sign from `public/signs/*.svg` onto a print-grade 512x512
   * offscreen <canvas> with SRGBColorSpace and max anisotropy.
   *
   * Bulletproof guarantees:
   * 1. Draws a crisp 2x vector fallback synchronously FIRST so no sign is EVER blank.
   * 2. Fetches the SVG text, normalizes explicit pixel width/height attributes,
   *    rasterizes via safe Blob URL onto a 512x512 test canvas, verifies non-empty alpha,
   *    and copies onto the live CanvasTexture.
   * 3. If any SVG fails to load or rasterize, keeps the crisp 512x512 fallback intact.
   */
  public loadSignSvgTexture(imagePath: string, fallbackMeta?: SignFallbackMeta): THREE.Texture {
    const key = `sign-svg-512:${imagePath}`;
    return this.getTexture(key, () => {
      const S = 512;
      const canvas = document.createElement('canvas');
      canvas.width = S;
      canvas.height = S;
      const ctx = canvas.getContext('2d')!;

      // Immediate synchronous crisp 2x vector fallback so sign is never invisible
      ctx.save();
      ctx.scale(2, 2);
      drawFallbackSignCanvas(ctx, fallbackMeta);
      ctx.restore();

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.maxAnisotropy;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;

      // Async upgrade to official Wikimedia SVG rasterized at crisp 512x512 print-grade DPI
      void (async () => {
        try {
          const res = await fetch(imagePath);
          if (!res.ok) return;
          let svgText = await res.text();
          if (!svgText.includes('<svg')) return;

          svgText = svgText.replace(/<svg([^>]*)>/i, (_full, attrs: string) => {
            let next = attrs;
            if (!/\bwidth\s*=/i.test(next)) next += ` width="${S}"`;
            if (!/\bheight\s*=/i.test(next)) next += ` height="${S}"`;
            return `<svg${next}>`;
          });

          const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
          const blobUrl = URL.createObjectURL(blob);

          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('SVG decode failed'));
              el.src = blobUrl;
            });

            const testCanvas = document.createElement('canvas');
            testCanvas.width = S;
            testCanvas.height = S;
            const tctx = testCanvas.getContext('2d')!;
            tctx.clearRect(0, 0, S, S);
            tctx.imageSmoothingEnabled = true;
            tctx.imageSmoothingQuality = 'high';

            const iw = img.naturalWidth || S;
            const ih = img.naturalHeight || S;
            const pad = 16;
            const avail = S - pad * 2;
            const scale = Math.min(avail / iw, avail / ih);
            const dw = iw * scale;
            const dh = ih * scale;
            tctx.drawImage(img, (S - dw) / 2, (S - dh) / 2, dw, dh);

            // Verify rasterized image actually drew visible pixels before replacing fallback
            const sample = tctx.getImageData(0, 0, S, S).data;
            let visiblePixels = 0;
            for (let i = 3; i < sample.length; i += 256) {
              if (sample[i] > 20) visiblePixels++;
            }
            if (visiblePixels > 30) {
              ctx.clearRect(0, 0, S, S);
              ctx.drawImage(testCanvas, 0, 0);
              tex.needsUpdate = true;
            }
          } finally {
            URL.revokeObjectURL(blobUrl);
          }
        } catch {
          // Keep crisp fallback sign already rendered on canvas
        }
      })();

      return tex;
    });
  }

  public getGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
    const existing = this.geometries.get(key);
    if (existing) return existing as T;
    const geo = factory();
    geo.userData.sharedResource = true;
    this.geometries.set(key, geo);
    return geo;
  }

  public getMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
    const existing = this.materials.get(key);
    if (existing) return existing as T;
    const mat = factory();
    mat.userData.sharedResource = true;
    this.materials.set(key, mat);
    return mat;
  }

  public disposeAll(): void {
    for (const tex of this.textures.values()) tex.dispose();
    for (const geo of this.geometries.values()) geo.dispose();
    for (const mat of this.materials.values()) mat.dispose();
    this.textures.clear();
    this.geometries.clear();
    this.materials.clear();
  }
}

export const ResourceCache = new ResourceCacheImpl();
