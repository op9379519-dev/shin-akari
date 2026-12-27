import * as THREE from 'three';
import { createRng } from './layout.ts';

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface SignTexture {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

function setupTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

export function createAsphaltTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = createRng(1042);

  ctx.fillStyle = '#25272d';
  ctx.fillRect(0, 0, size, size);

  // Aggregate mineral speckle
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = 28 + Math.floor(rng() * 34);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle dark repair patches & moisture variation
  for (let i = 0; i < 14; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 30 + rng() * 90;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    grad.addColorStop(0, rng() > 0.5 ? 'rgba(18,20,26,0.28)' : 'rgba(56,62,74,0.18)');
    grad.addColorStop(1, 'rgba(37,39,45,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Subtle hairline cracks
  ctx.strokeStyle = 'rgba(14,15,18,0.42)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    let x = rng() * size;
    let y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 32;
      y += (rng() - 0.5) * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return setupTexture(c, 22, 22, true);
}

export function createSidewalkTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = createRng(8821);

  ctx.fillStyle = '#8b8e94';
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const shade = 128 + Math.floor((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      // subtle speckles
      for (let i = 0; i < 45; i++) {
        const px = x + 3 + rng() * (step - 6);
        const py = y + 3 + rng() * (step - 6);
        const sv = shade + (rng() > 0.5 ? 14 : -16);
        ctx.fillStyle = `rgba(${sv},${sv},${sv},0.45)`;
        ctx.fillRect(px, py, 2, 2);
      }
    }
  }
  ctx.strokeStyle = '#606369';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  return setupTexture(c, 1, 1, true);
}

/** Iconic Japanese yellow tactile paving (tenji blocks) */
export function createTenjiBlockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e0b731';
  ctx.fillRect(0, 0, 128, 128);

  // Tile seam border
  ctx.strokeStyle = '#9c7c16';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);

  // Directional raised ridges
  for (let x = 16; x < 120; x += 24) {
    ctx.fillStyle = '#f2cc4d';
    ctx.fillRect(x, 12, 10, 104);
    ctx.fillStyle = '#b48f18';
    ctx.fillRect(x + 10, 12, 3, 104);
  }
  return setupTexture(c, 1, 1, true);
}

export function createScrambleCrossingTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = createRng(519);

  ctx.fillStyle = '#25272d';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6000; i++) {
    const v = 30 + Math.floor(rng() * 24);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(rng() * size, rng() * size, 2, 2);
  }

  const paint = 'rgba(235, 236, 240, 0.86)';
  ctx.fillStyle = paint;

  // Perimeter zebra stripes on all 4 sides (leaving wide clean corners)
  const stripeLen = 52;
  for (let i = 86; i <= size - 100; i += 28) {
    ctx.fillRect(i, 12, 14, stripeLen);
    ctx.fillRect(i, size - 12 - stripeLen, 14, stripeLen);
    ctx.fillRect(12, i, stripeLen, 14);
    ctx.fillRect(size - 12 - stripeLen, i, stripeLen, 14);
  }

  // Stop lines behind each perimeter crosswalk
  ctx.fillStyle = 'rgba(235, 236, 240, 0.78)';
  ctx.fillRect(68, 72, size - 136, 5);
  ctx.fillRect(68, size - 77, size - 136, 5);
  ctx.fillRect(72, 68, 5, size - 136);
  ctx.fillRect(size - 77, 68, 5, size - 136);

  // Diagonal scramble crosswalk stripes cleanly inside the inner square (no overlap with perimeter zebras!)
  ctx.fillStyle = 'rgba(235, 236, 240, 0.84)';
  const drawDiagonalBand = (angle: number) => {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(angle);
    for (let y = -168; y <= 168; y += 28) {
      // Leave clean center diamond gap where both X lanes meet
      if (Math.abs(y) < 38) continue;
      ctx.fillRect(-30, y - 6, 60, 12);
    }
    ctx.restore();
  };
  drawDiagonalBand(Math.PI / 4);
  drawDiagonalBand(-Math.PI / 4);

  // Slightly scuff marks for realism
  ctx.strokeStyle = 'rgba(34,36,42,0.28)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 140 + i * 48);
    ctx.lineTo(size, 140 + i * 48);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFacadeTextureSet(
  variant: 'glass' | 'tile' | 'dark' | 'concrete' | 'apartment',
  seed: number,
): FacadeTextureSet {
  const w = 512;
  const h = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rctx = rCanvas.getContext('2d')!;

  const rng = createRng(seed);

  const baseColors: Record<typeof variant, { wall: string; mullion: string; cols: number; rows: number }> = {
    glass: { wall: '#283649', mullion: '#53657d', cols: 8, rows: 10 },
    tile: { wall: '#9f968a', mullion: '#6c655c', cols: 6, rows: 8 },
    dark: { wall: '#2a2d34', mullion: '#474c58', cols: 6, rows: 8 },
    concrete: { wall: '#787e88', mullion: '#4e545e', cols: 5, rows: 7 },
    apartment: { wall: '#b0a79b', mullion: '#6a645e', cols: 4, rows: 8 },
  };

  const cfg = baseColors[variant];
  ctx.fillStyle = cfg.wall;
  ctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  rctx.fillStyle = variant === 'glass' ? '#585858' : '#c8c8c8';
  rctx.fillRect(0, 0, w, h);

  // Wall micro-weathering streaks
  for (let i = 0; i < 40; i++) {
    const x = rng() * w;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.035)';
    ctx.fillRect(x, 0, 2 + rng() * 10, h);
  }

  const cw = w / cfg.cols;
  const ch = h / cfg.rows;

  const warmPal = ['#ffd699', '#ffe7bf', '#f5c07d', '#ffdfab'];
  const coolPal = ['#9ed2f7', '#bfe3ff', '#c9f0ef', '#a9c7f0'];

  for (let r = 0; r < cfg.rows; r++) {
    // Horizontal floor slab / spandrel
    ctx.fillStyle = cfg.mullion;
    ctx.fillRect(0, r * ch, w, 6);
    if (variant === 'apartment') {
      ctx.fillStyle = '#8b8379';
      ctx.fillRect(0, r * ch + ch * 0.62, w, ch * 0.34);
    }

    for (let c = 0; c < cfg.cols; c++) {
      const padX = variant === 'glass' ? 5 : 10;
      const padTop = variant === 'glass' ? 9 : 11;
      const padBot = variant === 'apartment' ? ch * 0.4 : 11;
      const wx = c * cw + padX;
      const wy = r * ch + padTop;
      const ww = cw - padX * 2;
      const wh = ch - padTop - padBot;

      const litRoll = rng();
      const litChance = variant === 'glass' ? 0.54 : variant === 'apartment' ? 0.38 : 0.46;
      const isLit = litRoll < litChance;

      // Reflective low roughness for window glass
      rctx.fillStyle = '#1e1e1e';
      rctx.fillRect(wx, wy, ww, wh);

      if (isLit) {
        const useWarm = rng() < (variant === 'glass' ? 0.48 : 0.72);
        const pal = useWarm ? warmPal : coolPal;
        const glowCol = pal[Math.floor(rng() * pal.length)];
        const intensity = 0.55 + rng() * 0.42;

        ctx.fillStyle = glowCol;
        ctx.fillRect(wx, wy, ww, wh);

        // Interior blinds/curtains silhouettes for realism
        ctx.fillStyle = 'rgba(22, 26, 36, 0.35)';
        if (rng() > 0.4) {
          ctx.fillRect(wx, wy, ww, wh * (0.18 + rng() * 0.25));
        }
        if (rng() > 0.5) {
          ctx.fillRect(wx + ww * 0.48, wy, 2, wh);
        }

        ectx.save();
        ectx.globalAlpha = intensity;
        ectx.fillStyle = glowCol;
        ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        if (rng() > 0.45) {
          ectx.fillStyle = 'rgba(0,0,0,0.45)';
          ectx.fillRect(wx, wy, ww, wh * 0.24);
        }
        ectx.restore();
      } else {
        const dShade = 16 + Math.floor(rng() * 18);
        ctx.fillStyle = `rgb(${dShade},${dShade + 8},${dShade + 22})`;
        ctx.fillRect(wx, wy, ww, wh);
        // Subtle sky reflection band on dark windows
        ctx.fillStyle = 'rgba(90, 128, 178, 0.14)';
        ctx.fillRect(wx, wy, ww, wh * 0.42);
      }

      // Window frame
      ctx.strokeStyle = cfg.mullion;
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
    }
  }

  return {
    map: setupTexture(colCanvas, 1, 1, true),
    emissiveMap: setupTexture(emCanvas, 1, 1, true),
    roughnessMap: setupTexture(rCanvas, 1, 1, false),
  };
}

export function createSignTexture(
  bg: string,
  fg: string,
  accent: string,
  mainText: string,
  subText: string,
  vertical: boolean,
): SignTexture {
  const w = vertical ? 160 : 512;
  const h = vertical ? 512 : 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Clean border framing
  ctx.strokeStyle = accent;
  ctx.lineWidth = vertical ? 10 : 8;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  if (vertical) {
    ctx.fillStyle = accent;
    ctx.fillRect(14, 14, w - 28, 56);
    ctx.fillStyle = '#0e1014';
    ctx.font = '700 22px "Noto Sans JP", "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subText, w / 2, 42);

    ctx.fillStyle = fg;
    ctx.font = '700 66px "Noto Sans JP", "Inter", sans-serif';
    const chars = Array.from(mainText);
    const availH = h - 110;
    const step = availH / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, w / 2, 92 + step * (idx + 0.5));
    });
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(10, 10, 18, h - 20);

    ctx.fillStyle = fg;
    ctx.font = '700 62px "Noto Sans JP", "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(mainText, 46, h * 0.44);

    ctx.fillStyle = accent;
    ctx.font = '600 26px "Inter", "Noto Sans JP", sans-serif';
    ctx.fillText(subText, 48, h * 0.78);
  }

  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap: map };
}

export function createBillboardTexture(): SignTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 768, 384);
  grad.addColorStop(0, '#0f1e35');
  grad.addColorStop(0.55, '#193558');
  grad.addColorStop(1, '#31253a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 384);

  // Geometric skyline motif (no trademarks)
  ctx.fillStyle = 'rgba(245, 166, 35, 0.22)';
  ctx.beginPath();
  ctx.arc(590, 192, 132, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ff6b4a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(590, 192, 104, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8f9fc';
  ctx.font = '700 84px "Inter", sans-serif';
  ctx.fillText('SHIN-AKARI', 46, 152);

  ctx.fillStyle = '#ffd166';
  ctx.font = '700 50px "Noto Sans JP", sans-serif';
  ctx.fillText('新灯り・電器街', 48, 232);

  ctx.fillStyle = '#d4e6f9';
  ctx.font = '500 26px "Inter", sans-serif';
  ctx.fillText('CENTRAL DISTRICT • 24H NIGHT MARKET', 50, 296);

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 744, 360);

  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap: map };
}

export function createKonbiniFasciaTexture(): SignTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#189e74';
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillStyle = '#f07b28';
  ctx.fillRect(0, 26, 512, 14);
  ctx.fillStyle = '#189e74';
  ctx.fillRect(0, 104, 512, 24);

  ctx.fillStyle = '#152522';
  ctx.font = '700 44px "Noto Sans JP", "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('マルトク 24H MART', 256, 72);

  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap: map };
}

export function createVendingTexture(accent: string): SignTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rng = createRng(accent.length * 913 + accent.charCodeAt(1));

  ctx.fillStyle = '#f0f2f5';
  ctx.fillRect(0, 0, 160, 256);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 160, 34);
  ctx.fillRect(0, 178, 160, 78);

  // Drink display window
  ctx.fillStyle = '#d8e8f5';
  ctx.fillRect(10, 42, 140, 126);

  const drinkColors = ['#e04632', '#26a67b', '#f2b705', '#2a7de1', '#f79c34', '#4d3a2c', '#9ec9f2'];
  for (let row = 0; row < 3; row++) {
    const y = 52 + row * 39;
    ctx.fillStyle = '#334155';
    ctx.fillRect(10, y + 26, 140, 4);
    for (let col = 0; col < 6; col++) {
      const x = 16 + col * 22;
      ctx.fillStyle = drinkColors[Math.floor(rng() * drinkColors.length)];
      ctx.fillRect(x, y + 4, 15, 22);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(x + 2, y + 5, 4, 20);
    }
  }

  // Dispenser bay
  ctx.fillStyle = '#14171c';
  ctx.fillRect(22, 198, 116, 40);

  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap: map };
}

export function createStoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rng = createRng(7711);

  ctx.fillStyle = '#73767a';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = -32; x < 256; x += 64) {
      const v = 104 + Math.floor((rng() - 0.5) * 26);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      ctx.fillRect(x + offset + 2, y + 2, 60, 28);
    }
  }
  return setupTexture(c, 3, 2, true);
}

export function createGravelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rng = createRng(9933);

  ctx.fillStyle = '#9b968c';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle raked Zen lines
  for (let y = 0; y < 256; y += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 256, 4);
  }
  for (let i = 0; i < 4000; i++) {
    const v = 128 + Math.floor(rng() * 58);
    ctx.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  return setupTexture(c, 6, 6, true);
}

export function createNorenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f2d47';
  ctx.fillRect(0, 0, 256, 96);

  // Split gaps between cloth panels
  ctx.fillStyle = '#0d1016';
  for (let x = 64; x < 256; x += 64) {
    ctx.fillRect(x - 2, 18, 4, 78);
  }

  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 42px "Noto Sans JP", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = ['麺', '屋', '光', '亭'];
  chars.forEach((ch, idx) => ctx.fillText(ch, 32 + idx * 64, 52));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
