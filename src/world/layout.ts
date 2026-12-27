import type { DistrictInfo } from '../engine/types.ts';

export interface BlockRect {
  gx: number;
  gz: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cz: number;
  w: number;
  d: number;
  kind:
    | 'denki'
    | 'shotengai'
    | 'shrine'
    | 'plaza'
    | 'repair'
    | 'boutique'
    | 'koban'
    | 'commercial'
    | 'apartment'
    | 'office';
}

export const WORLD_HALF_EXTENT = 108;
export const SIDEWALK_HEIGHT = 0.16;
export const SIDEWALK_WIDTH = 3.6;

export const MAIN_ROAD_HALF = 8; // [-8, 8] -> 16m wide
export const SIDE_ROAD_INNER = 48;
export const SIDE_ROAD_OUTER = 58; // 10m wide
export const RING_ROAD_INNER = 98;
export const RING_ROAD_OUTER = 108; // 10m wide

const BLOCK_SPANS: Array<[number, number]> = [
  [-98, -58],
  [-48, -8],
  [8, 48],
  [58, 98],
];

export const PLAYER_SPAWN = {
  x: -11.4,
  y: SIDEWALK_HEIGHT,
  z: 12.2,
};

export interface MapLandmark {
  id: string;
  label: string;
  jp: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export const MAP_LANDMARKS: MapLandmark[] = [
  { id: 'scramble', label: 'Scramble', jp: '交差点', color: '#e04f3a', x: -11.4, y: SIDEWALK_HEIGHT, z: 12.2, yaw: 0.7 },
  { id: 'denki', label: 'Denki Quarter', jp: '電器街', color: '#38bdf8', x: -12.0, y: SIDEWALK_HEIGHT, z: -14.0, yaw: 0.9 },
  { id: 'shotengai', label: 'Shotengai Alley', jp: '商店街', color: '#f59e0b', x: 28.0, y: SIDEWALK_HEIGHT, z: -10.5, yaw: 0.0 },
  { id: 'shrine', label: 'Akari Shrine', jp: '灯り神社', color: '#ef4444', x: 9.8, y: SIDEWALK_HEIGHT, z: 28.0, yaw: Math.PI * 0.5 },
  { id: 'plaza', label: 'Mizuho Plaza', jp: '瑞穂広場', color: '#22c55e', x: -16.5, y: SIDEWALK_HEIGHT, z: 23.0, yaw: 0.9 },
  { id: 'repair', label: 'Garage', jp: '修理工房', color: '#eab308', x: -64.0, y: SIDEWALK_HEIGHT, z: 38.0, yaw: 0.4 },
  { id: 'boutique', label: 'Boutique', jp: '洋品銀', color: '#f472b6', x: -28.0, y: SIDEWALK_HEIGHT, z: 62.0, yaw: 0.0 },
  { id: 'koban', label: 'Koban', jp: '交番', color: '#60a5fa', x: 64.0, y: SIDEWALK_HEIGHT, z: -22.0, yaw: 1.55 },
];

export const DISTRICTS: DistrictInfo[] = [
  {
    id: 'scramble',
    name: 'Akari Scramble Crossing',
    jp: '灯りスクランブル交差点',
    minX: -14,
    maxX: 14,
    minZ: -14,
    maxZ: 14,
  },
  {
    id: 'denki',
    name: 'Denki Electric Quarter',
    jp: '電器街',
    minX: -52,
    maxX: -8,
    minZ: -52,
    maxZ: -8,
  },
  {
    id: 'shotengai',
    name: 'Kurogane Shotengai',
    jp: '黒鉄商店街',
    minX: 8,
    maxX: 52,
    minZ: -52,
    maxZ: -8,
  },
  {
    id: 'shrine',
    name: 'Akari Jinja Shrine',
    jp: '灯り神社',
    minX: 8,
    maxX: 52,
    minZ: 8,
    maxZ: 52,
  },
  {
    id: 'plaza',
    name: 'Mizuho Park Plaza',
    jp: '瑞穂公園広場',
    minX: -52,
    maxX: -8,
    minZ: 8,
    maxZ: 52,
  },
  {
    id: 'north',
    name: 'Kitaguchi Terrace',
    jp: '北口テラス',
    minX: -108,
    maxX: 108,
    minZ: -108,
    maxZ: -52,
  },
  {
    id: 'south',
    name: 'Minami Avenue',
    jp: '南通り',
    minX: -108,
    maxX: 108,
    minZ: 52,
    maxZ: 108,
  },
  {
    id: 'east',
    name: 'Higashi Wards',
    jp: '東地区',
    minX: 52,
    maxX: 108,
    minZ: -52,
    maxZ: 52,
  },
  {
    id: 'west',
    name: 'Nishi Residential',
    jp: '西住宅街',
    minX: -108,
    maxX: -52,
    minZ: -52,
    maxZ: 52,
  },
];

export function resolveDistrict(x: number, z: number): DistrictInfo {
  for (const d of DISTRICTS) {
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
      return d;
    }
  }
  return {
    id: 'shin-akari',
    name: 'Shin-Akari Central',
    jp: '新灯り区',
    minX: -108,
    maxX: 108,
    minZ: -108,
    maxZ: 108,
  };
}

export function buildBlockGrid(): BlockRect[] {
  const blocks: BlockRect[] = [];
  for (let gx = 0; gx < 4; gx++) {
    for (let gz = 0; gz < 4; gz++) {
      const [minX, maxX] = BLOCK_SPANS[gx];
      const [minZ, maxZ] = BLOCK_SPANS[gz];

      let kind: BlockRect['kind'] = 'commercial';
      // 4 iconic inner blocks around the Scramble Crossing
      if (gx === 1 && gz === 1) kind = 'denki';
      else if (gx === 2 && gz === 1) kind = 'shotengai';
      else if (gx === 2 && gz === 2) kind = 'shrine';
      else if (gx === 1 && gz === 2) kind = 'plaza';
      // Outer themed blocks ready for Phases 3-5
      else if (gx === 0 && gz === 2) kind = 'repair';
      else if (gx === 1 && gz === 3) kind = 'boutique';
      else if (gx === 3 && gz === 1) kind = 'koban';
      else if (gx === 0 && gz === 0) kind = 'office';
      else if (gx === 3 && gz === 0) kind = 'office';
      else if (gx === 0 && gz === 3) kind = 'apartment';
      else if (gx === 3 && gz === 3) kind = 'apartment';
      else if (gx === 2 && gz === 0) kind = 'commercial';
      else if (gx === 1 && gz === 0) kind = 'office';
      else if (gx === 2 && gz === 3) kind = 'apartment';
      else if (gx === 3 && gz === 2) kind = 'apartment';
      else if (gx === 0 && gz === 1) kind = 'commercial';

      blocks.push({
        gx,
        gz,
        minX,
        maxX,
        minZ,
        maxZ,
        cx: (minX + maxX) * 0.5,
        cz: (minZ + maxZ) * 0.5,
        w: maxX - minX,
        d: maxZ - minZ,
        kind,
      });
    }
  }
  return blocks;
}

/** Simple deterministic PRNG for consistent procedural placement */
export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
