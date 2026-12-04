import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

/** Deterministic PRNG so procedural sets look the same every load. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  if (color) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Mottled grey noise used as roughness/colour variation for concrete and asphalt. */
export function noiseTexture(seed: number, base: number, spread: number): Texture {
  const r = rng(seed);
  return canvasTex(256, 256, (ctx) => {
    const img = ctx.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const v = Math.max(0, Math.min(255, base + (r() - 0.5) * spread + (r() < 0.01 ? -spread : 0)));
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
}

/** Building facade with a grid of windows; some lit (emissive map). */
export function facadeTextures(seed: number, cols: number, rows: number): { map: Texture; emissive: Texture } {
  const r = rng(seed);
  const lit: boolean[] = Array.from({ length: cols * rows }, () => r() < 0.25);
  const draw = (emissive: boolean) => (ctx: CanvasRenderingContext2D) => {
    const W = 512;
    const H = 512;
    ctx.fillStyle = emissive ? '#000' : '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const cw = W / cols;
    const ch = H / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const on = lit[y * cols + x];
        if (emissive) ctx.fillStyle = on ? '#ffd9a0' : '#000';
        else ctx.fillStyle = on ? '#e8d2a8' : '#30363d';
        ctx.fillRect(x * cw + cw * 0.18, y * ch + ch * 0.2, cw * 0.64, ch * 0.55);
      }
    }
  };
  return { map: canvasTex(512, 512, draw(false)), emissive: canvasTex(512, 512, draw(true)) };
}

/** Brick pattern for the alley. White-ish so it can be tinted by the material colour. */
export function brickTexture(): Texture {
  const r = rng(7);
  return canvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#5a5a5a';
    ctx.fillRect(0, 0, 512, 512);
    const bh = 32;
    const bw = 64;
    for (let y = 0; y < 512 / bh; y++) {
      for (let x = -1; x < 512 / bw + 1; x++) {
        const off = y % 2 ? bw / 2 : 0;
        const v = 150 + Math.floor((r() - 0.5) * 60);
        ctx.fillStyle = `rgb(${v},${v - 8},${v - 14})`;
        ctx.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
      }
    }
  });
}
