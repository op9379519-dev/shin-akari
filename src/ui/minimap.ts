import { buildBlockGrid, MAP_LANDMARKS, WORLD_HALF_EXTENT, type BlockRect, type MapLandmark } from '../world/layout.ts';

function blockFill(kind: BlockRect['kind']): string {
  switch (kind) {
    case 'denki':
      return '#224568';
    case 'shotengai':
      return '#5c4128';
    case 'shrine':
      return '#6b2824';
    case 'plaza':
      return '#244e39';
    case 'repair':
      return '#594a22';
    case 'boutique':
      return '#582f4c';
    case 'koban':
      return '#223b5e';
    case 'office':
      return '#2d3544';
    case 'apartment':
      return '#3a3a42';
    default:
      return '#313641';
  }
}

export class MinimapRenderer {
  private miniCanvas: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;
  private fullCanvas: HTMLCanvasElement;
  private fullCtx: CanvasRenderingContext2D;
  private blocks: BlockRect[];

  constructor(miniCanvas: HTMLCanvasElement, fullCanvas: HTMLCanvasElement) {
    this.miniCanvas = miniCanvas;
    this.miniCtx = miniCanvas.getContext('2d')!;
    this.fullCanvas = fullCanvas;
    this.fullCtx = fullCanvas.getContext('2d')!;
    this.blocks = buildBlockGrid();
  }

  /** Draw rotating radar centered on player; cameraYaw=0 faces North (-Z) */
  drawMini(playerX: number, playerZ: number, cameraYaw: number, playerYaw: number): void {
    const c = this.miniCanvas;
    const ctx = this.miniCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.max(96, Math.round(c.clientWidth || 108));
    if (c.width !== size * dpr || c.height !== size * dpr) {
      c.width = size * dpr;
      c.height = size * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = cx - 2;
    const scale = 1.05; // px per meter

    // Circular radar mask
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Base road tarmac
    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, size, size);

    // Transform world into player-relative rotated space (forward = UP!)
    ctx.save();
    ctx.translate(cx, cy);
    // In camera.ts, forward = (-sin(cameraYaw), -cos(cameraYaw)). Rotate by +cameraYaw so forward maps to (0,-1).
    ctx.rotate(cameraYaw);
    ctx.scale(scale, scale);
    ctx.translate(-playerX, -playerZ);

    // Outer world bounds tint
    ctx.fillStyle = '#232834';
    ctx.fillRect(-WORLD_HALF_EXTENT, -WORLD_HALF_EXTENT, WORLD_HALF_EXTENT * 2, WORLD_HALF_EXTENT * 2);

    // Roads cut cleanly
    ctx.fillStyle = '#14171f';
    ctx.fillRect(-8, -110, 16, 220);
    ctx.fillRect(-110, -8, 220, 16);
    for (const s of [-53, 53, -103, 103]) {
      ctx.fillRect(s - 5, -110, 10, 220);
      ctx.fillRect(-110, s - 5, 220, 10);
    }

    // Center lane hairline
    ctx.strokeStyle = 'rgba(219, 168, 52, 0.45)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.lineTo(0, 108);
    ctx.moveTo(-108, 0);
    ctx.lineTo(108, 0);
    ctx.stroke();

    // Scramble Crossing X stripes
    ctx.strokeStyle = 'rgba(240, 243, 248, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(6, 6);
    ctx.moveTo(6, -6);
    ctx.lineTo(-6, 6);
    ctx.stroke();

    // City blocks
    for (const b of this.blocks) {
      ctx.fillStyle = blockFill(b.kind);
      ctx.fillRect(b.minX, b.minZ, b.w, b.d);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(b.minX, b.minZ, b.w, b.d);
    }

    // Shotengai pedestrian alley cut
    ctx.fillStyle = '#e5a34e';
    ctx.fillRect(25.6, -42, 4.8, 28);

    // Mizuho reflecting pool
    ctx.fillStyle = '#3885b8';
    ctx.fillRect(-31, 18.8, 14, 10.5);

    // Landmark pins
    for (const lm of MAP_LANDMARKS) {
      if (lm.id === 'scramble') continue;
      ctx.fillStyle = lm.color;
      ctx.beginPath();
      ctx.arc(lm.x, lm.z, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Orbiting North indicator on rim
    const northAngle = cameraYaw - Math.PI * 0.5;
    const nx = cx + Math.cos(northAngle) * (r - 8);
    const ny = cy + Math.sin(northAngle) * (r - 8);
    ctx.fillStyle = '#0f131b';
    ctx.beginPath();
    ctx.arc(nx, ny, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e04f3a';
    ctx.font = '700 8.5px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);

    // Player chevron centered (relative angle to camera forward)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(cameraYaw - (playerYaw + Math.PI));
    ctx.fillStyle = '#f5f6f8';
    ctx.strokeStyle = '#e04f3a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.2, 5.5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-5.2, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Crisp rim ring
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /** Draw full-screen North-up map and return screen-pixel positions of tappable landmarks */
  drawFull(playerX: number, playerZ: number, playerYaw: number): Array<{ lm: MapLandmark; sx: number; sy: number }> {
    const c = this.fullCanvas;
    const ctx = this.fullCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(200, Math.round(c.clientWidth || 320));
    const h = Math.max(200, Math.round(c.clientHeight || 320));
    if (c.width !== w * dpr || c.height !== h * dpr) {
      c.width = w * dpr;
      c.height = h * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, w, h);

    const pad = 18;
    const mapSpan = WORLD_HALF_EXTENT * 2 + 12;
    const s = Math.min(w - pad * 2, h - pad * 2) / mapSpan;
    const ox = w * 0.5;
    const oy = h * 0.5;
    const wx = (x: number) => ox + x * s;
    const wz = (z: number) => oy + z * s;

    // Roads backdrop
    ctx.fillStyle = '#0e121a';
    ctx.fillRect(wx(-108), wz(-108), 216 * s, 216 * s);

    // Blocks
    for (const b of this.blocks) {
      ctx.fillStyle = blockFill(b.kind);
      ctx.fillRect(wx(b.minX), wz(b.minZ), b.w * s, b.d * s);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(wx(b.minX), wz(b.minZ), b.w * s, b.d * s);
    }

    // Centerlines
    ctx.strokeStyle = 'rgba(219,168,52,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(wx(0), wz(-108));
    ctx.lineTo(wx(0), wz(108));
    ctx.moveTo(wx(-108), wz(0));
    ctx.lineTo(wx(108), wz(0));
    ctx.stroke();

    // Shotengai & reflecting pool
    ctx.fillStyle = '#e5a34e';
    ctx.fillRect(wx(25.6), wz(-42), 4.8 * s, 28 * s);
    ctx.fillStyle = '#3885b8';
    ctx.fillRect(wx(-31), wz(18.8), 14 * s, 10.5 * s);

    // Landmarks with clean non-overlapping pill labels
    const labelOffsets: Record<string, [number, number]> = {
      scramble: [0, -13],
      denki: [-18, -12],
      shotengai: [-2, -14],
      shrine: [22, 16],
      plaza: [-22, 16],
      repair: [0, -12],
      boutique: [0, 17],
      koban: [0, -12],
    };
    const hitTargets: Array<{ lm: MapLandmark; sx: number; sy: number }> = [];
    for (const lm of MAP_LANDMARKS) {
      const sx = wx(lm.x);
      const sy = wz(lm.z);
      ctx.fillStyle = lm.color;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const [ox, oy] = labelOffsets[lm.id] ?? [0, -12];
      ctx.font = '600 9.5px Inter, sans-serif';
      const tw = ctx.measureText(lm.label).width;
      const lx = sx + ox;
      const ly = sy + oy;
      ctx.fillStyle = 'rgba(11, 14, 21, 0.84)';
      ctx.beginPath();
      ctx.roundRect(lx - tw * 0.5 - 4, ly - 7, tw + 8, 13, 4);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f4f6f9';
      ctx.fillText(lm.label, lx, ly);
      hitTargets.push({ lm, sx, sy });
    }

    // Player arrow
    const px = wx(playerX);
    const py = wz(playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-(playerYaw + Math.PI));
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e04f3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 6.5);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6.5, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    return hitTargets;
  }
}
