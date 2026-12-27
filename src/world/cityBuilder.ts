import * as THREE from 'three';
import type { GraphicsEngine } from '../engine/graphics.ts';
import type { PhysicsWorld } from '../engine/physics.ts';
import {
  buildBlockGrid,
  createRng,
  MAIN_ROAD_HALF,
  RING_ROAD_INNER,
  RING_ROAD_OUTER,
  SIDE_ROAD_INNER,
  SIDE_ROAD_OUTER,
  SIDEWALK_HEIGHT,
  SIDEWALK_WIDTH,
  WORLD_HALF_EXTENT,
  type BlockRect,
} from './layout.ts';
import {
  createAsphaltTexture,
  createBillboardTexture,
  createFacadeTextureSet,
  createGravelTexture,
  createKonbiniFasciaTexture,
  createNorenTexture,
  createScrambleCrossingTexture,
  createSidewalkTexture,
  createSignTexture,
  createStoneTexture,
  createTenjiBlockTexture,
  createVendingTexture,
  type SignTexture,
} from './textures.ts';

interface MaterialBank {
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  curb: THREE.MeshStandardMaterial;
  tenji: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  whiteRail: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  vermilion: THREE.MeshStandardMaterial;
  shrineWood: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  shojiGlow: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  sakura: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  whitePaint: THREE.MeshStandardMaterial;
  yellowPaint: THREE.MeshStandardMaterial;
  facades: THREE.MeshStandardMaterial[];
  vendingMats: THREE.MeshStandardMaterial[];
  konbiniMat: THREE.MeshStandardMaterial;
  billboardMat: THREE.MeshStandardMaterial;
  norenMat: THREE.MeshStandardMaterial;
  vSigns: THREE.MeshStandardMaterial[];
  hSigns: THREE.MeshStandardMaterial[];
}

export interface CityBuildResult {
  group: THREE.Group;
  blockCount: number;
}

function makeSignMat(tex: SignTexture, emissiveIntensity = 1.45): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex.map,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: tex.emissiveMap,
    emissiveIntensity,
    roughness: 0.35,
    metalness: 0.1,
  });
}

function buildMaterialBank(graphics: GraphicsEngine): MaterialBank {
  const asphaltTex = createAsphaltTexture();
  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.52,
    metalness: 0.16,
  });
  graphics.registerRoadMaterial(asphalt);

  const swTex = createSidewalkTexture();
  swTex.repeat.set(10, 10);
  const sidewalk = new THREE.MeshStandardMaterial({
    map: swTex,
    roughness: 0.84,
    metalness: 0.04,
  });

  const tenjiTex = createTenjiBlockTexture();
  tenjiTex.repeat.set(20, 1);

  const facadeSpecs: Array<{
    variant: 'glass' | 'tile' | 'dark' | 'concrete' | 'apartment';
    seed: number;
    emissiveIntensity: number;
    metalness: number;
  }> = [
    { variant: 'glass', seed: 101, emissiveIntensity: 1.05, metalness: 0.42 },
    { variant: 'glass', seed: 202, emissiveIntensity: 0.95, metalness: 0.45 },
    { variant: 'tile', seed: 303, emissiveIntensity: 0.9, metalness: 0.08 },
    { variant: 'dark', seed: 404, emissiveIntensity: 1.15, metalness: 0.25 },
    { variant: 'concrete', seed: 505, emissiveIntensity: 0.85, metalness: 0.1 },
    { variant: 'apartment', seed: 606, emissiveIntensity: 0.88, metalness: 0.05 },
  ];

  const facades = facadeSpecs.map((spec) => {
    const tex = createFacadeTextureSet(spec.variant, spec.seed);
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tex.emissiveMap,
      emissiveIntensity: spec.emissiveIntensity,
      roughnessMap: tex.roughnessMap,
      roughness: spec.variant === 'glass' ? 0.35 : 0.78,
      metalness: spec.metalness,
    });
  });

  const vSignDefs = [
    ['#181c28', '#f5f6fa', '#e8523f', 'ラーメン', '光亭'],
    ['#102636', '#eaf7ff', '#3ac7e0', '電器街', '特売'],
    ['#2b1814', '#ffe9cf', '#f5a623', '喫茶蒼', '珈琲'],
    ['#142922', '#e8fff4', '#28c78b', '薬局', 'みどり'],
    ['#1e1c24', '#fff5de', '#f2b705', 'ゲーム', '零式'],
    ['#2d1a20', '#ffece8', '#e65a4c', '呑み処', '椿'],
    ['#182230', '#edf3fa', '#78b0f0', '書房葵', '24H'],
    ['#212228', '#f5f5f5', '#f5a623', '修理工房', '車・二輪'],
    ['#24242c', '#f5f6f8', '#ff6e42', '洋品銀', '銀座'],
    ['#18262e', '#f2f7fa', '#ffd166', 'ホテル', '暁'],
  ] as const;

  const hSignDefs = [
    ['#1a1e2a', '#ffffff', '#e8523f', '麺屋 光亭', 'SHIN-AKARI RAMEN'],
    ['#0e2438', '#f0f8ff', '#38c7e8', '電器街 AKARI', 'ELECTRONICS • AUDIO'],
    ['#2c1b15', '#fff0db', '#f5a623', '喫茶 蒼', 'ROASTERY & BAKERY'],
    ['#142b23', '#edfff6', '#28c78b', '薬局 みどり', 'DRUG & COSMETICS'],
    ['#1c1d24', '#fff7e5', '#f5b800', '黒鉄モーター', 'AUTO & MOTO GARAGE'],
    ['#26242b', '#f8f9fa', '#e86850', '洋品店 銀', 'TOKYO APPAREL'],
    ['#16202f', '#ffffff', '#f5b800', '交番', 'AKARI KOBAN'],
    ['#201b28', '#ffeef2', '#f2786a', 'ゲームセンター 零', 'ARCADE • PRIZE'],
  ] as const;

  const vSigns = vSignDefs.map(([bg, fg, acc, main, sub]) =>
    makeSignMat(createSignTexture(bg, fg, acc, main, sub, true), 1.55),
  );
  const hSigns = hSignDefs.map(([bg, fg, acc, main, sub]) =>
    makeSignMat(createSignTexture(bg, fg, acc, main, sub, false), 1.4),
  );

  const vendingMats = ['#d94032', '#2684d4', '#1d9a73'].map((accent) =>
    makeSignMat(createVendingTexture(accent), 1.05),
  );

  return {
    asphalt,
    sidewalk,
    curb: new THREE.MeshStandardMaterial({ color: '#7c818a', roughness: 0.88, metalness: 0.05 }),
    tenji: new THREE.MeshStandardMaterial({ map: tenjiTex, roughness: 0.72, metalness: 0.04 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: '#454e5d', roughness: 0.42, metalness: 0.62 }),
    whiteRail: new THREE.MeshStandardMaterial({ color: '#cfd4dc', roughness: 0.42, metalness: 0.35 }),
    concrete: new THREE.MeshStandardMaterial({ color: '#6b707a', roughness: 0.9, metalness: 0.04 }),
    stone: new THREE.MeshStandardMaterial({ map: createStoneTexture(), roughness: 0.86, metalness: 0.05 }),
    gravel: new THREE.MeshStandardMaterial({ map: createGravelTexture(), roughness: 0.96, metalness: 0.0 }),
    vermilion: new THREE.MeshStandardMaterial({ color: '#c93828', roughness: 0.42, metalness: 0.12 }),
    shrineWood: new THREE.MeshStandardMaterial({ color: '#593d2d', roughness: 0.78, metalness: 0.04 }),
    roofTile: new THREE.MeshStandardMaterial({ color: '#2e3440', roughness: 0.56, metalness: 0.25 }),
    shojiGlow: new THREE.MeshStandardMaterial({
      color: '#ffdfad',
      emissive: '#ffbb66',
      emissiveIntensity: 1.25,
      roughness: 0.85,
    }),
    water: new THREE.MeshStandardMaterial({
      color: '#1b3e58',
      roughness: 0.12,
      metalness: 0.75,
    }),
    bark: new THREE.MeshStandardMaterial({ color: '#4a382c', roughness: 0.92 }),
    foliage: new THREE.MeshStandardMaterial({ color: '#395c3d', roughness: 0.84 }),
    sakura: new THREE.MeshStandardMaterial({ color: '#e6b2be', roughness: 0.78 }),
    lampGlow: new THREE.MeshStandardMaterial({
      color: '#fff3d6',
      emissive: '#ffcf87',
      emissiveIntensity: 2.1,
      roughness: 0.2,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: '#ffd9b0',
      emissive: '#ff6f3d',
      emissiveIntensity: 1.9,
      roughness: 0.65,
    }),
    whitePaint: new THREE.MeshStandardMaterial({
      color: '#dfe3ea',
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    yellowPaint: new THREE.MeshStandardMaterial({
      color: '#d9a938',
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    facades,
    vendingMats,
    konbiniMat: makeSignMat(createKonbiniFasciaTexture(), 1.35),
    billboardMat: makeSignMat(createBillboardTexture(), 1.45),
    norenMat: new THREE.MeshStandardMaterial({
      map: createNorenTexture(),
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
    vSigns,
    hSigns,
  };
}

function addBoxMesh(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

export function buildCity(graphics: GraphicsEngine, physics: PhysicsWorld): CityBuildResult {
  const root = new THREE.Group();
  const detailGroup = new THREE.Group();
  const wireGroup = new THREE.Group();
  const mats = buildMaterialBank(graphics);
  const rng = createRng(2026);
  const blocks = buildBlockGrid();

  // Base road plane + giant physics floor
  const roadSize = WORLD_HALF_EXTENT * 2 + 120;
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(roadSize, roadSize), mats.asphalt);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  physics.addStaticBox({ x: 0, y: -0.5, z: 0, hx: roadSize * 0.5, hy: 0.5, hz: roadSize * 0.5 });

  // Outer invisible boundary walls just outside ring road sidewalks
  const bound = RING_ROAD_OUTER + 1.5;
  physics.addStaticBoxBounds(-bound - 2, -bound, 0, 14, -bound - 2, bound + 2);
  physics.addStaticBoxBounds(bound, bound + 2, 0, 14, -bound - 2, bound + 2);
  physics.addStaticBoxBounds(-bound - 2, bound + 2, 0, 14, -bound - 2, -bound);
  physics.addStaticBoxBounds(-bound - 2, bound + 2, 0, 14, bound, bound + 2);

  // Scramble crossing decal at center [0,0]
  const scrambleTex = createScrambleCrossingTexture();
  const scrambleMat = new THREE.MeshStandardMaterial({
    map: scrambleTex,
    roughness: 0.45,
    metalness: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  graphics.registerRoadMaterial(scrambleMat);
  const scramblePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(MAIN_ROAD_HALF * 2, MAIN_ROAD_HALF * 2),
    scrambleMat,
  );
  scramblePlane.rotation.x = -Math.PI / 2;
  scramblePlane.position.y = 0.012;
  scramblePlane.receiveShadow = true;
  root.add(scramblePlane);

  // Road lane markings & crosswalks
  addRoadMarkings(root, mats);

  // Build every block (sidewalk base + tenji paving + buildings + furniture)
  for (const b of blocks) {
    addBlockBase(root, detailGroup, physics, mats, b);
    switch (b.kind) {
      case 'denki':
        buildDenkiBlock(root, detailGroup, graphics, physics, mats, b, rng);
        break;
      case 'shotengai':
        buildShotengaiBlock(root, detailGroup, graphics, physics, mats, b, rng);
        break;
      case 'shrine':
        buildShrineBlock(root, detailGroup, graphics, physics, mats, b, rng);
        break;
      case 'plaza':
        buildPlazaBlock(root, detailGroup, graphics, physics, mats, b, rng);
        break;
      case 'repair':
        buildRepairBlock(root, detailGroup, graphics, physics, mats, b, rng);
        break;
      case 'boutique':
        buildBoutiqueBlock(root, detailGroup, physics, mats, b, rng);
        break;
      case 'koban':
        buildKobanBlock(root, detailGroup, graphics, physics, mats, b, rng);
        break;
      default:
        buildStandardBlock(root, detailGroup, physics, mats, b, rng);
        break;
    }
    addCornerGuardrails(root, physics, mats, b);
  }

  // Streetlights & Japanese cantilevered traffic signals around intersections
  addStreetLightingAndSignals(root, detailGroup, wireGroup, graphics, physics, mats);

  // Perimeter backdrop buildings & distant skyline silhouette
  addBackdropSkyline(root, mats, rng);

  graphics.registerDetailGroup(detailGroup);
  graphics.registerWireGroup(wireGroup);
  root.add(detailGroup);
  root.add(wireGroup);

  graphics.scene.add(root);
  return { group: root, blockCount: blocks.length };
}

function addRoadMarkings(root: THREE.Group, mats: MaterialBank): void {
  const dashGeoX = new THREE.PlaneGeometry(3.2, 0.18);
  const dashGeoZ = new THREE.PlaneGeometry(0.18, 3.2);
  const lineGeoX = new THREE.PlaneGeometry(34, 0.16);
  const lineGeoZ = new THREE.PlaneGeometry(0.16, 34);
  const stripeX = new THREE.PlaneGeometry(0.42, 3.0);
  const stripeZ = new THREE.PlaneGeometry(3.0, 0.42);

  // Main avenue double-yellow centerlines & white lane dashes outside scramble box
  const segments = [
    [-46, -12],
    [12, 46],
    [-96, -60],
    [60, 96],
  ];

  for (const [start, end] of segments) {
    const mid = (start + end) * 0.5;
    // Along X road (z = 0)
    for (const off of [-0.22, 0.22]) {
      const m = new THREE.Mesh(lineGeoX, mats.yellowPaint);
      m.rotation.x = -Math.PI / 2;
      m.position.set(mid, 0.014, off);
      m.scale.x = (end - start) / 34;
      root.add(m);
    }
    // Along Z road (x = 0)
    for (const off of [-0.22, 0.22]) {
      const m = new THREE.Mesh(lineGeoZ, mats.yellowPaint);
      m.rotation.x = -Math.PI / 2;
      m.position.set(off, 0.014, mid);
      m.scale.y = (end - start) / 34;
      root.add(m);
    }

    // Outer lane dashes on main avenues
    for (let p = start + 2; p < end - 2; p += 7) {
      for (const lane of [-4.0, 4.0]) {
        const dx = new THREE.Mesh(dashGeoX, mats.whitePaint);
        dx.rotation.x = -Math.PI / 2;
        dx.position.set(p, 0.014, lane);
        root.add(dx);

        const dz = new THREE.Mesh(dashGeoZ, mats.whitePaint);
        dz.rotation.x = -Math.PI / 2;
        dz.position.set(lane, 0.014, p);
        root.add(dz);
      }
    }
  }

  // Side road dashed centerlines at ±53
  for (const c of [-53, 53]) {
    for (const [start, end] of [
      [-94, -62],
      [-44, -12],
      [12, 44],
      [62, 94],
    ]) {
      for (let p = start; p <= end; p += 6.5) {
        const dx = new THREE.Mesh(dashGeoX, mats.whitePaint);
        dx.rotation.x = -Math.PI / 2;
        dx.position.set(p, 0.013, c);
        root.add(dx);

        const dz = new THREE.Mesh(dashGeoZ, mats.whitePaint);
        dz.rotation.x = -Math.PI / 2;
        dz.position.set(c, 0.013, p);
        root.add(dz);
      }
    }
  }

  // Zebra crosswalks at the inner side intersections (±53, 0) & (0, ±53)
  const addZebra = (x: number, z: number, alongX: boolean, width: number) => {
    const count = Math.floor(width / 1.05);
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) * 0.5) * 1.05;
      const m = new THREE.Mesh(alongX ? stripeX : stripeZ, mats.whitePaint);
      m.rotation.x = -Math.PI / 2;
      m.position.set(alongX ? x + off : x, 0.015, alongX ? z : z + off);
      root.add(m);
    }
  };

  for (const s of [-53, 53]) {
    addZebra(s, 9.8, true, 9.0);
    addZebra(s, -9.8, true, 9.0);
    addZebra(9.8, s, false, 9.0);
    addZebra(-9.8, s, false, 9.0);
    addZebra(s - 7.0, 0, false, 14.5);
    addZebra(s + 7.0, 0, false, 14.5);
    addZebra(0, s - 7.0, true, 14.5);
    addZebra(0, s + 7.0, true, 14.5);
  }
}

function addBlockBase(
  root: THREE.Group,
  detailGroup: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
): void {
  // Raised concrete sidewalk platform
  addBoxMesh(
    root,
    b.w,
    SIDEWALK_HEIGHT,
    b.d,
    b.cx,
    SIDEWALK_HEIGHT * 0.5,
    b.cz,
    mats.sidewalk,
    false,
    true,
  );
  physics.addStaticBoxBounds(b.minX, b.maxX, 0, SIDEWALK_HEIGHT, b.minZ, b.maxZ);

  // Subtle curb lip rim
  const t = 0.24;
  addBoxMesh(detailGroup, b.w, SIDEWALK_HEIGHT + 0.015, t, b.cx, SIDEWALK_HEIGHT * 0.5, b.minZ + t * 0.5, mats.curb, false, true);
  addBoxMesh(detailGroup, b.w, SIDEWALK_HEIGHT + 0.015, t, b.cx, SIDEWALK_HEIGHT * 0.5, b.maxZ - t * 0.5, mats.curb, false, true);
  addBoxMesh(detailGroup, t, SIDEWALK_HEIGHT + 0.015, b.d, b.minX + t * 0.5, SIDEWALK_HEIGHT * 0.5, b.cz, mats.curb, false, true);
  addBoxMesh(detailGroup, t, SIDEWALK_HEIGHT + 0.015, b.d, b.maxX - t * 0.5, SIDEWALK_HEIGHT * 0.5, b.cz, mats.curb, false, true);

  // Iconic Tokyo yellow tactile paving strips (tenji blocks)
  const stripOff = 0.92;
  const stripW = 0.38;
  const stripY = SIDEWALK_HEIGHT + 0.012;
  const lenX = b.w - stripOff * 2;
  const lenZ = b.d - stripOff * 2;
  addBoxMesh(root, lenX, 0.018, stripW, b.cx, stripY, b.minZ + stripOff, mats.tenji, false, true);
  addBoxMesh(root, lenX, 0.018, stripW, b.cx, stripY, b.maxZ - stripOff, mats.tenji, false, true);
  addBoxMesh(root, stripW, 0.018, lenZ, b.minX + stripOff, stripY + 0.002, b.cz, mats.tenji, false, true);
  addBoxMesh(root, stripW, 0.018, lenZ, b.maxX - stripOff, stripY + 0.002, b.cz, mats.tenji, false, true);
}

/** White Tokyo pedestrian guardrails near block corners (openings left for crosswalks) */
function addCornerGuardrails(
  root: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
): void {
  const railY = SIDEWALK_HEIGHT;
  const margin = 0.32;
  const segLen = 6.2;

  const makeRail = (x: number, z: number, len: number, alongX: boolean) => {
    const w = alongX ? len : 0.08;
    const d = alongX ? 0.08 : len;
    // Top and mid rail bars
    addBoxMesh(root, w, 0.07, d, x, railY + 0.82, z, mats.whiteRail, true, false);
    addBoxMesh(root, w, 0.06, d, x, railY + 0.45, z, mats.whiteRail, false, false);
    const posts = 3;
    for (let i = 0; i < posts; i++) {
      const t = (i / (posts - 1) - 0.5) * len;
      const px = alongX ? x + t : x;
      const pz = alongX ? z : z + t;
      addBoxMesh(root, 0.07, 0.86, 0.07, px, railY + 0.43, pz, mats.whiteRail, true, false);
    }
    physics.addStaticBoxBounds(
      x - w * 0.5 - 0.05,
      x + w * 0.5 + 0.05,
      railY,
      railY + 0.9,
      z - d * 0.5 - 0.05,
      z + d * 0.5 + 0.05,
    );
  };

  // Place rails along middle-edge sections near corners so crosswalk entrances stay wide open
  const offset = b.w * 0.5 - 10.5;
  makeRail(b.cx - offset, b.minZ + margin, segLen, true);
  makeRail(b.cx + offset, b.minZ + margin, segLen, true);
  makeRail(b.cx - offset, b.maxZ - margin, segLen, true);
  makeRail(b.cx + offset, b.maxZ - margin, segLen, true);

  makeRail(b.minX + margin, b.cz - offset, segLen, false);
  makeRail(b.minX + margin, b.cz + offset, segLen, false);
  makeRail(b.maxX - margin, b.cz - offset, segLen, false);
  makeRail(b.maxX - margin, b.cz + offset, segLen, false);
}

function addBuildingBox(
  root: THREE.Group,
  detailGroup: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  facadeMat: THREE.MeshStandardMaterial,
  baseHeight = SIDEWALK_HEIGHT,
  addRoofProps = true,
  rng?: () => number,
): void {
  const matClone = facadeMat.clone();
  if (matClone.map) {
    matClone.map = matClone.map.clone();
    matClone.map.needsUpdate = true;
    const rx = Math.max(1, Math.round(Math.max(w, d) / 11));
    const ry = Math.max(1, Math.round(h / 13));
    matClone.map.repeat.set(rx, ry);
    if (matClone.emissiveMap) {
      matClone.emissiveMap = matClone.emissiveMap.clone();
      matClone.emissiveMap.needsUpdate = true;
      matClone.emissiveMap.repeat.set(rx, ry);
    }
    if (matClone.roughnessMap) {
      matClone.roughnessMap = matClone.roughnessMap.clone();
      matClone.roughnessMap.needsUpdate = true;
      matClone.roughnessMap.repeat.set(rx, ry);
    }
  }

  addBoxMesh(root, w, h, d, x, baseHeight + h * 0.5, z, matClone, true, true);
  physics.addStaticBoxBounds(x - w * 0.5, x + w * 0.5, baseHeight, baseHeight + h, z - d * 0.5, z + d * 0.5);

  // Concrete parapet lip on rooftop
  const topY = baseHeight + h;
  const lip = 0.55;
  addBoxMesh(root, w + 0.25, lip, 0.45, x, topY + lip * 0.5, z - d * 0.5, mats.concrete, true, true);
  addBoxMesh(root, w + 0.25, lip, 0.45, x, topY + lip * 0.5, z + d * 0.5, mats.concrete, true, true);
  addBoxMesh(root, 0.45, lip, d + 0.25, x - w * 0.5, topY + lip * 0.5, z, mats.concrete, true, true);
  addBoxMesh(root, 0.45, lip, d + 0.25, x + w * 0.5, topY + lip * 0.5, z, mats.concrete, true, true);

  // Ground-floor awning band / dark plinth trim
  addBoxMesh(root, w + 0.3, 0.35, d + 0.3, x, baseHeight + 3.8, z, mats.darkSteel, true, true);

  if (addRoofProps && rng) {
    // Rooftop mechanical penthouse + AC chiller boxes
    const pw = Math.min(w * 0.42, 6.2);
    const pd = Math.min(d * 0.42, 5.4);
    const ph = 2.1 + rng() * 1.4;
    addBoxMesh(
      detailGroup,
      pw,
      ph,
      pd,
      x + (rng() - 0.5) * w * 0.22,
      topY + ph * 0.5,
      z + (rng() - 0.5) * d * 0.22,
      mats.concrete,
      false,
      true,
    );
    // Rooftop radio mast / aviation warning tip on taller buildings
    if (h > 22) {
      addBoxMesh(detailGroup, 0.14, 5.5, 0.14, x + w * 0.3, topY + 2.75, z + d * 0.3, mats.darkSteel, false, false);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 6),
        mats.lanternGlow,
      );
      beacon.position.set(x + w * 0.3, topY + 5.6, z + d * 0.3);
      detailGroup.add(beacon);
    }
  }
}

function addVerticalSign(
  parent: THREE.Object3D,
  mats: MaterialBank,
  x: number,
  y: number,
  z: number,
  faceAxis: 'x' | 'z',
  outDir: 1 | -1,
  signIdx: number,
  height = 5.4,
): void {
  const mat = mats.vSigns[signIdx % mats.vSigns.length];
  const thick = 0.22;
  const proj = 1.25;
  const w = faceAxis === 'x' ? proj : thick;
  const d = faceAxis === 'x' ? thick : proj;

  const px = faceAxis === 'x' ? x + outDir * (proj * 0.5 + 0.35) : x;
  const pz = faceAxis === 'z' ? z + outDir * (proj * 0.5 + 0.35) : z;
  addBoxMesh(parent, w, height, d, px, y, pz, mat, false, false);

  // Mounting brackets
  const bx = faceAxis === 'x' ? x + outDir * 0.25 : x;
  const bz = faceAxis === 'z' ? z + outDir * 0.25 : z;
  const bw = faceAxis === 'x' ? 0.55 : 0.1;
  const bd = faceAxis === 'z' ? 0.55 : 0.1;
  addBoxMesh(parent, bw, 0.12, bd, bx, y + height * 0.32, bz, mats.darkSteel, false, false);
  addBoxMesh(parent, bw, 0.12, bd, bx, y - height * 0.32, bz, mats.darkSteel, false, false);
}

function addHorizontalSign(
  parent: THREE.Object3D,
  mats: MaterialBank,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  rotY: number,
  signIdx: number,
): void {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.18),
    mats.hSigns[signIdx % mats.hSigns.length],
  );
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
}

function addVendingMachine(
  parent: THREE.Object3D,
  physics: PhysicsWorld,
  mats: MaterialBank,
  x: number,
  z: number,
  rotY: number,
  variantIdx: number,
): void {
  const group = new THREE.Group();
  group.position.set(x, SIDEWALK_HEIGHT, z);
  group.rotation.y = rotY;

  const frontMat = mats.vendingMats[variantIdx % mats.vendingMats.length];
  const bodyMats = [
    mats.whiteRail,
    mats.whiteRail,
    mats.whiteRail,
    mats.darkSteel,
    frontMat,
    mats.whiteRail,
  ];
  const vm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.88, 0.72), bodyMats);
  vm.position.y = 0.94;
  vm.castShadow = true;
  vm.receiveShadow = true;
  group.add(vm);
  parent.add(group);

  physics.addStaticBoxBounds(x - 0.56, x + 0.56, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + 1.9, z - 0.56, z + 0.56);
}

function addTree(
  parent: THREE.Object3D,
  physics: PhysicsWorld,
  mats: MaterialBank,
  x: number,
  y: number,
  z: number,
  sakura = false,
  scale = 1.0,
): void {
  // Planter stone curb
  addBoxMesh(parent, 1.7 * scale, 0.34, 1.7 * scale, x, y + 0.17, z, mats.stone, true, true);
  physics.addStaticBoxBounds(x - 0.85 * scale, x + 0.85 * scale, y, y + 0.45, z - 0.85 * scale, z + 0.85 * scale);

  const trunkH = 2.8 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.25 * scale, trunkH, 7),
    mats.bark,
  );
  trunk.position.set(x, y + 0.3 + trunkH * 0.5, z);
  trunk.castShadow = true;
  parent.add(trunk);
  physics.addStaticCylinder({ x, y: y + trunkH * 0.5, z, halfHeight: trunkH * 0.5, radius: 0.28 * scale });

  const leafMat = sakura ? mats.sakura : mats.foliage;
  const puffs = [
    [0, 0.25, 0, 1.55, 1.15, 0.72, 1.05],
    [1.05, -0.1, 0.35, 1.12, 1.08, 0.74, 1.0],
    [-0.98, 0.05, -0.32, 1.18, 1.1, 0.72, 0.96],
    [0.12, 0.65, -0.62, 1.02, 1.0, 0.7, 1.05],
    [-0.2, 0.42, 0.85, 0.96, 1.05, 0.68, 0.95],
  ];
  for (const [ox, oy, oz, r, sx, sy, sz] of puffs) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), leafMat);
    puff.position.set(x + ox * scale, y + trunkH + 0.8 * scale + oy * scale, z + oz * scale);
    puff.scale.set(sx, sy, sz);
    puff.castShadow = true;
    puff.receiveShadow = true;
    parent.add(puff);
  }
}

function addBench(
  parent: THREE.Object3D,
  physics: PhysicsWorld,
  mats: MaterialBank,
  x: number,
  y: number,
  z: number,
  rotY: number,
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  addBoxMesh(g, 1.9, 0.1, 0.56, 0, 0.46, 0, mats.shrineWood, true, true);
  addBoxMesh(g, 1.9, 0.38, 0.08, 0, 0.74, -0.25, mats.shrineWood, true, true);
  addBoxMesh(g, 0.1, 0.46, 0.48, -0.78, 0.23, 0, mats.darkSteel, true, false);
  addBoxMesh(g, 0.1, 0.46, 0.48, 0.78, 0.23, 0, mats.darkSteel, true, false);
  parent.add(g);

  const hx = Math.abs(Math.cos(rotY)) > 0.5 ? 0.98 : 0.32;
  const hz = Math.abs(Math.cos(rotY)) > 0.5 ? 0.32 : 0.98;
  physics.addStaticBoxBounds(x - hx, x + hx, y, y + 0.85, z - hz, z + hz);
}

/** NW Inner Block: Denki Quarter electronics tower, giant curved-style billboard & arcade */
function buildDenkiBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  rng: () => number,
): void {
  // Corner hero tower facing Scramble Crossing
  addBuildingBox(root, detailGroup, physics, mats, b.cx + 4.5, b.cz + 4.5, 22, 22, 34, mats.facades[0], SIDEWALK_HEIGHT, true, rng);
  // Glowing crown accent band around the tower top
  addBoxMesh(root, 22.6, 0.55, 22.6, b.cx + 4.5, SIDEWALK_HEIGHT + 33.4, b.cz + 4.5, mats.lampGlow, false, false);

  // Setback annex tower on west/north corner
  addBuildingBox(root, detailGroup, physics, mats, b.cx - 8.2, b.cz - 7.8, 16, 16.5, 22, mats.facades[3], SIDEWALK_HEIGHT, true, rng);
  // Mid-rise electronics hall
  addBuildingBox(root, detailGroup, physics, mats, b.cx + 5.2, b.cz - 9.8, 16, 11.5, 16, mats.facades[1], SIDEWALK_HEIGHT, true, rng);

  // Giant billboard facing Scramble Crossing! (diagonal corner frame)
  const bb = new THREE.Mesh(new THREE.BoxGeometry(15.6, 7.8, 0.45), mats.billboardMat);
  bb.position.set(b.maxX - 8.2, SIDEWALK_HEIGHT + 13.5, b.maxZ - 4.4);
  bb.rotation.y = Math.PI * 0.14;
  root.add(bb);

  // Projecting vertical neon signs lining east & south sides
  addVerticalSign(root, mats, b.maxX - 4.2, 8.8, b.cz + 9.5, 'x', 1, 1, 6.2);
  addVerticalSign(root, mats, b.maxX - 4.2, 13.5, b.cz + 3.2, 'x', 1, 4, 5.8);
  addVerticalSign(root, mats, b.maxX - 4.2, 9.2, b.cz - 7.2, 'x', 1, 6, 5.2);
  addVerticalSign(root, mats, b.cx + 9.5, 7.8, b.maxZ - 4.2, 'z', 1, 1, 5.2);
  addVerticalSign(root, mats, b.cx - 2.0, 9.6, b.maxZ - 4.2, 'z', 1, 4, 5.8);

  // Storefront horizontal signs
  addHorizontalSign(root, mats, b.cx + 4.5, 4.7, b.maxZ - 4.3, 12.5, 2.0, 0, 1);
  addHorizontalSign(root, mats, b.maxX - 4.3, 4.7, b.cz + 4.5, 10.0, 1.9, Math.PI * 0.5, 7);

  // Glowing konbini awning corner on south-west face
  addHorizontalSign(root, mats, b.cx - 8.2, 4.0, b.maxZ - 11.4, 8.6, 1.3, 0, 3);
  addVendingMachine(root, physics, mats, b.maxX - 3.6, b.cz + 0.5, Math.PI * 0.5, 0);
  addVendingMachine(root, physics, mats, b.maxX - 3.6, b.cz + 1.8, Math.PI * 0.5, 1);
  addTree(root, physics, mats, b.minX + 5.8, SIDEWALK_HEIGHT, b.maxZ - 5.2, false, 0.95);

  const glow = new THREE.PointLight('#6fb8f5', 14, 24, 1.8);
  glow.position.set(b.maxX - 3.0, 7.5, b.maxZ - 3.0);
  root.add(glow);
  graphics.registerPointLight(glow);
}

/** NE Inner Block: Kurogane Shotengai — walkable pedestrian market alley with arched skylights, ramen & lanterns */
function buildShotengaiBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  rng: () => number,
): void {
  // Split block into West row & East row with a 5.6m walkable Shotengai alley down center (x = b.cx)
  const leftW = 13.0;
  const rightW = 13.0;
  const leftX = b.cx - 9.4;
  const rightX = b.cx + 9.4;

  // South-side & North-side shop units along both sides of the alley
  addBuildingBox(root, detailGroup, physics, mats, leftX, b.cz + 8.5, leftW, 13.2, 13.5, mats.facades[2], SIDEWALK_HEIGHT, true, rng);
  addBuildingBox(root, detailGroup, physics, mats, leftX, b.cz - 8.2, leftW, 14.0, 17.5, mats.facades[3], SIDEWALK_HEIGHT, true, rng);
  addBuildingBox(root, detailGroup, physics, mats, rightX, b.cz + 8.5, rightW, 13.2, 15.0, mats.facades[4], SIDEWALK_HEIGHT, true, rng);
  addBuildingBox(root, detailGroup, physics, mats, rightX, b.cz - 8.2, rightW, 14.0, 19.5, mats.facades[2], SIDEWALK_HEIGHT, true, rng);

  // Overhead Shotengai entrance arches + arched skylight steel ribs running N-S
  const archSpan = 5.9;
  const archY = SIDEWALK_HEIGHT + 6.4;
  for (let z = b.minZ + 6.5; z <= b.maxZ - 6.5; z += 4.6) {
    // Left & right support beam ribs
    addBoxMesh(root, 0.24, 0.3, 0.24, b.cx - archSpan * 0.5, archY, z, mats.darkSteel, false, false);
    addBoxMesh(root, 0.24, 0.3, 0.24, b.cx + archSpan * 0.5, archY, z, mats.darkSteel, false, false);
    addBoxMesh(root, archSpan + 0.4, 0.22, 0.22, b.cx, archY + 1.0, z, mats.darkSteel, false, false);
    // Warm strip light hanging underneath arch
    addBoxMesh(root, 3.6, 0.12, 0.16, b.cx, archY + 0.72, z, mats.lampGlow, false, false);
  }
  // Translucent arcade roof ridge
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#34495e',
    roughness: 0.25,
    metalness: 0.35,
    transparent: true,
    opacity: 0.42,
  });
  addBoxMesh(root, archSpan + 0.5, 0.12, b.d - 11.5, b.cx, archY + 1.15, b.cz, canopyMat, false, false);

  // Hanging red paper izakaya lanterns (chochin) down the Shotengai alley!
  for (let z = b.minZ + 8; z <= b.maxZ - 8; z += 4.2) {
    for (const side of [-2.4, 2.4]) {
      const lantern = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.28, 4, 8),
        mats.lanternGlow,
      );
      lantern.position.set(b.cx + side, SIDEWALK_HEIGHT + 4.35, z);
      root.add(lantern);
    }
  }

  // Iconic Shotengai entry signs facing the crossing & main road
  addHorizontalSign(root, mats, b.cx, SIDEWALK_HEIGHT + 6.9, b.maxZ - 5.2, 6.2, 1.55, 0, 0);
  addHorizontalSign(root, mats, b.cx, SIDEWALK_HEIGHT + 6.9, b.minZ + 5.2, 6.2, 1.55, Math.PI, 2);

  // Konbini glowing fascia facing the west main avenue
  const konbini = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.45, 9.6), mats.konbiniMat);
  konbini.position.set(b.minX + 4.05, SIDEWALK_HEIGHT + 3.6, b.cz + 8.5);
  root.add(konbini);

  // Ramen noren cloth curtain hanging in the alley entrance
  const noren = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), mats.norenMat);
  noren.position.set(b.cx - 2.8, SIDEWALK_HEIGHT + 2.75, b.cz + 6.5);
  noren.rotation.y = Math.PI * 0.5;
  root.add(noren);

  // Projecting shop signs along the main avenue & alley
  addVerticalSign(root, mats, b.minX + 4.1, 8.2, b.cz + 2.8, 'x', -1, 0, 5.2);
  addVerticalSign(root, mats, b.minX + 4.1, 10.6, b.cz - 8.2, 'x', -1, 2, 5.4);
  addVerticalSign(root, mats, b.cx - 2.9, 6.2, b.cz + 3.0, 'x', 1, 5, 4.0);
  addVerticalSign(root, mats, b.cx + 2.9, 6.4, b.cz - 4.0, 'x', -1, 3, 4.2);

  addVendingMachine(root, physics, mats, b.cx - 2.4, b.cz + 13.8, Math.PI * 0.5, 2);
  addVendingMachine(root, physics, mats, b.cx + 2.4, b.cz - 12.2, -Math.PI * 0.5, 0);

  const alleyLightA = new THREE.PointLight('#ff9b54', 18, 22, 1.8);
  alleyLightA.position.set(b.cx, 5.2, b.cz + 7.5);
  root.add(alleyLightA);
  graphics.registerPointLight(alleyLightA);

  const alleyLightB = new THREE.PointLight('#ffaa66', 16, 22, 1.8);
  alleyLightB.position.set(b.cx, 5.2, b.cz - 7.5);
  root.add(alleyLightB);
  graphics.registerPointLight(alleyLightB);
}

/** SE Inner Block: Akari Jinja Shrine on elevated granite terrace with Torii gates, lanterns & Sakura trees */
function buildShrineBlock(
  root: THREE.Group,
  _detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  _rng: () => number,
): void {
  const terraceH = 0.72;
  const terraceY = SIDEWALK_HEIGHT + terraceH;
  const tw = b.w - 9.4;
  const td = b.d - 9.4;

  // Raised stone terrace + gravel courtyard
  addBoxMesh(root, tw, terraceH, td, b.cx, SIDEWALK_HEIGHT + terraceH * 0.5, b.cz, mats.stone, true, true);
  addBoxMesh(root, tw - 1.2, 0.06, td - 1.2, b.cx, terraceY + 0.03, b.cz, mats.gravel, false, true);
  physics.addStaticBoxBounds(
    b.cx - tw * 0.5,
    b.cx + tw * 0.5,
    SIDEWALK_HEIGHT,
    terraceY,
    b.cz - td * 0.5,
    b.cz + td * 0.5,
  );

  // Smooth stone ramp stairs on West side facing Main Avenue & North side facing Scramble/Sidewalk
  const buildStairs = (sx: number, sz: number, width: number, alongX: boolean, dir: -1 | 1) => {
    const steps = 4;
    const run = 2.6;
    for (let i = 0; i < steps; i++) {
      const sh = ((i + 1) / steps) * terraceH;
      const offset = (run / steps) * (steps - 0.5 - i) * dir;
      const px = alongX ? sx + offset : sx;
      const pz = alongX ? sz : sz + offset;
      const bw = alongX ? run / steps : width;
      const bd = alongX ? width : run / steps;
      addBoxMesh(root, bw, sh, bd, px, SIDEWALK_HEIGHT + sh * 0.5, pz, mats.stone, true, true);
    }
    // Clean stepped colliders matching each visual step (Rapier autostep glides smoothly up 0.18m rises)
    for (let i = 0; i < steps; i++) {
      const sh = ((i + 1) / steps) * terraceH;
      const offset = (run / steps) * (steps - 0.5 - i) * dir;
      if (alongX) {
        physics.addStaticBoxBounds(
          sx + offset - run / (steps * 2),
          sx + offset + run / (steps * 2),
          SIDEWALK_HEIGHT,
          SIDEWALK_HEIGHT + sh,
          sz - width * 0.5,
          sz + width * 0.5,
        );
      } else {
        physics.addStaticBoxBounds(
          sx - width * 0.5,
          sx + width * 0.5,
          SIDEWALK_HEIGHT,
          SIDEWALK_HEIGHT + sh,
          sz + offset - run / (steps * 2),
          sz + offset + run / (steps * 2),
        );
      }
    }
  };

  buildStairs(b.cx - tw * 0.5, b.cz, 6.4, true, -1);
  buildStairs(b.cx, b.cz - td * 0.5, 6.4, false, -1);

  // Flagstone walkway across gravel
  addBoxMesh(root, tw * 0.56, 0.08, 3.6, b.cx - tw * 0.22, terraceY + 0.04, b.cz, mats.stone, false, true);
  addBoxMesh(root, 3.6, 0.08, td * 0.56, b.cx, terraceY + 0.04, b.cz - td * 0.22, mats.stone, false, true);

  // Classic vermilion Torii gates
  const buildTorii = (tx: number, tz: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(tx, terraceY, tz);
    g.rotation.y = rotY;
    // Stone pillar pedestals (nemaki)
    for (const px of [-2.15, 2.15]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.72, 10), mats.darkSteel);
      base.position.set(px, 0.36, 0);
      g.add(base);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.2, 10), mats.vermilion);
      col.position.set(px, 2.8, 0);
      col.castShadow = true;
      g.add(col);
    }
    // Lower tie beam (nuki)
    addBoxMesh(g, 5.8, 0.3, 0.24, 0, 4.45, 0, mats.vermilion, true, false);
    // Center plaque (gakuzuka)
    addBoxMesh(g, 0.58, 0.85, 0.16, 0, 4.92, 0, mats.darkSteel, false, false);
    // Upper lintel (kasagi) + dark roof cap
    addBoxMesh(g, 6.7, 0.38, 0.44, 0, 5.45, 0, mats.vermilion, true, false);
    addBoxMesh(g, 7.1, 0.2, 0.62, 0, 5.7, 0, mats.roofTile, true, false);
    root.add(g);

    const dx = Math.abs(Math.cos(rotY)) > 0.5 ? 2.15 : 0;
    const dz = Math.abs(Math.cos(rotY)) > 0.5 ? 0 : 2.15;
    physics.addStaticCylinder({ x: tx + dx, y: terraceY + 2.6, z: tz + dz, halfHeight: 2.6, radius: 0.34 });
    physics.addStaticCylinder({ x: tx - dx, y: terraceY + 2.6, z: tz - dz, halfHeight: 2.6, radius: 0.34 });
  };

  buildTorii(b.cx - tw * 0.5 + 1.4, b.cz, Math.PI * 0.5);
  buildTorii(b.cx, b.cz - td * 0.5 + 1.4, 0);

  // Shrine Worship Pavilion (Haiden) on the southeast inner courtyard
  const hx = b.cx + 5.2;
  const hz = b.cz + 5.2;
  addBoxMesh(root, 11.4, 0.75, 9.2, hx, terraceY + 0.38, hz, mats.shrineWood, true, true);
  addBoxMesh(root, 9.8, 3.6, 7.2, hx, terraceY + 2.55, hz, mats.shrineWood, true, true);
  // Glowing shoji paper sliding screens
  addBoxMesh(root, 6.4, 2.4, 0.14, hx, terraceY + 2.4, hz - 3.62, mats.shojiGlow, false, false);
  addBoxMesh(root, 0.14, 2.4, 4.6, hx - 4.92, terraceY + 2.4, hz, mats.shojiGlow, false, false);
  // Vermilion columns across the front
  for (const ox of [-4.2, -1.6, 1.6, 4.2]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 8), mats.vermilion);
    p.position.set(hx + ox, terraceY + 2.55, hz - 4.0);
    p.castShadow = true;
    root.add(p);
  }
  // Tiered dark tiled hip-gable roof
  const roof1 = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.75, 10.6), mats.roofTile);
  roof1.position.set(hx, terraceY + 4.7, hz);
  roof1.castShadow = true;
  root.add(roof1);
  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(8.2, 3.2, 4), mats.roofTile);
  roof2.position.set(hx, terraceY + 6.6, hz);
  roof2.rotation.y = Math.PI * 0.25;
  roof2.scale.set(1.12, 1.0, 0.92);
  roof2.castShadow = true;
  root.add(roof2);
  addBoxMesh(root, 7.2, 0.28, 0.34, hx, terraceY + 8.05, hz, mats.vermilion, true, false);

  physics.addStaticBoxBounds(hx - 5.7, hx + 5.7, terraceY, terraceY + 5.0, hz - 4.6, hz + 4.6);

  // Carved stone lanterns (Toro) with warm glowing windows
  const addToro = (lx: number, lz: number) => {
    addBoxMesh(root, 0.85, 0.35, 0.85, lx, terraceY + 0.18, lz, mats.stone, true, true);
    addBoxMesh(root, 0.42, 1.25, 0.42, lx, terraceY + 0.95, lz, mats.stone, true, true);
    addBoxMesh(root, 0.65, 0.52, 0.65, lx, terraceY + 1.82, lz, mats.lanternGlow, false, false);
    addBoxMesh(root, 1.05, 0.24, 1.05, lx, terraceY + 2.18, lz, mats.stone, true, false);
    physics.addStaticBoxBounds(lx - 0.45, lx + 0.45, terraceY, terraceY + 2.2, lz - 0.45, lz + 0.45);
  };

  addToro(b.cx - 8.2, b.cz - 3.2);
  addToro(b.cx - 8.2, b.cz + 3.2);
  addToro(b.cx - 3.2, b.cz - 8.2);
  addToro(b.cx + 3.2, b.cz - 8.2);

  // Sakura blossom trees framing the serene shrine!
  addTree(root, physics, mats, b.cx - 9.4, terraceY, b.cz - 9.2, true, 1.15);
  addTree(root, physics, mats, b.cx + 9.2, terraceY, b.cz - 9.0, true, 1.22);
  addTree(root, physics, mats, b.cx - 9.2, terraceY, b.cz + 9.4, true, 1.1);

  const shrineGlow = new THREE.PointLight('#ff9a52', 18, 28, 1.6);
  shrineGlow.position.set(hx - 2.0, terraceY + 3.8, hz - 3.0);
  root.add(shrineGlow);
  graphics.registerPointLight(shrineGlow);
}

/** SW Inner Block: Mizuho Park Plaza with reflecting pool, benches, cherry trees & minimalist pavilion */
function buildPlazaBlock(
  root: THREE.Group,
  _detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  _rng: () => number,
): void {
  // Reflecting pool with stone coping border
  const poolW = 14.0;
  const poolD = 10.5;
  addBoxMesh(root, poolW + 1.0, 0.36, poolD + 1.0, b.cx + 4.0, SIDEWALK_HEIGHT + 0.18, b.cz - 4.0, mats.stone, true, true);
  addBoxMesh(root, poolW, 0.08, poolD, b.cx + 4.0, SIDEWALK_HEIGHT + 0.35, b.cz - 4.0, mats.water, false, true);
  physics.addStaticBoxBounds(
    b.cx + 4.0 - poolW * 0.5 - 0.5,
    b.cx + 4.0 + poolW * 0.5 + 0.5,
    SIDEWALK_HEIGHT,
    SIDEWALK_HEIGHT + 0.48,
    b.cz - 4.0 - poolD * 0.5 - 0.5,
    b.cz - 4.0 + poolD * 0.5 + 0.5,
  );

  // Sleek concrete-and-glass corner cafe kiosk / pavilion on SW corner
  addBuildingBox(root, _detailGroup, physics, mats, b.cx - 8.0, b.cz + 7.5, 13.5, 12.0, 5.2, mats.facades[0], SIDEWALK_HEIGHT, false);
  addHorizontalSign(root, mats, b.cx - 8.0, SIDEWALK_HEIGHT + 4.5, b.cz + 1.4, 8.8, 1.35, Math.PI, 2);

  // Warm glowing plaza bollard lights
  for (const [ox, oz] of [
    [13.5, -13.5],
    [13.5, 2.5],
    [-2.5, -13.5],
    [12.0, 12.0],
  ]) {
    const bx = b.cx + ox;
    const bz = b.cz + oz;
    addBoxMesh(root, 0.24, 0.85, 0.24, bx, SIDEWALK_HEIGHT + 0.43, bz, mats.darkSteel, true, false);
    addBoxMesh(root, 0.26, 0.22, 0.26, bx, SIDEWALK_HEIGHT + 0.92, bz, mats.lampGlow, false, false);
    physics.addStaticBoxBounds(bx - 0.16, bx + 0.16, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + 1.05, bz - 0.16, bz + 0.16);
  }

  // Park benches facing the reflecting pool
  addBench(root, physics, mats, b.cx + 4.0, SIDEWALK_HEIGHT, b.cz + 3.2, Math.PI);
  addBench(root, physics, mats, b.cx + 8.5, SIDEWALK_HEIGHT, b.cz + 3.2, Math.PI);
  addBench(root, physics, mats, b.cx - 4.8, SIDEWALK_HEIGHT, b.cz - 4.0, Math.PI * 0.5);

  // Mix of green ginkgo and sakura trees
  addTree(root, physics, mats, b.cx + 12.2, SIDEWALK_HEIGHT, b.cz + 8.5, true, 1.08);
  addTree(root, physics, mats, b.cx + 12.2, SIDEWALK_HEIGHT, b.cz - 11.2, false, 1.05);
  addTree(root, physics, mats, b.cx - 11.5, SIDEWALK_HEIGHT, b.cz - 11.2, true, 1.12);
  addTree(root, physics, mats, b.cx + 1.5, SIDEWALK_HEIGHT, b.cz + 11.5, false, 0.96);

  const plazaLight = new THREE.PointLight('#ffd699', 15, 24, 1.8);
  plazaLight.position.set(b.cx + 3.5, 4.2, b.cz - 2.0);
  root.add(plazaLight);
  graphics.registerPointLight(plazaLight);
}

/** Outer specialty block: Auto & Moto Repair Garage (for Phase 3!) */
function buildRepairBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  rng: () => number,
): void {
  addBuildingBox(root, detailGroup, physics, mats, b.cx - 2.5, b.cz - 4.5, 23, 17, 10.5, mats.facades[4], SIDEWALK_HEIGHT, true, rng);
  addHorizontalSign(root, mats, b.cx - 2.5, SIDEWALK_HEIGHT + 5.6, b.cz + 4.15, 11.5, 1.8, 0, 4);
  // Open steel garage bay canopy (ready to drive into in Phase 3)
  addBoxMesh(root, 18.0, 0.45, 7.5, b.cx - 1.5, SIDEWALK_HEIGHT + 4.8, b.cz + 7.5, mats.darkSteel, true, true);
  for (const ox of [-9.5, 6.5]) {
    addBoxMesh(root, 0.45, 4.8, 0.45, b.cx + ox, SIDEWALK_HEIGHT + 2.4, b.cz + 10.8, mats.darkSteel, true, false);
    physics.addStaticBoxBounds(b.cx + ox - 0.3, b.cx + ox + 0.3, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + 4.8, b.cz + 10.5, b.cz + 11.1);
  }
  const garageGlow = new THREE.PointLight('#ffbd69', 14, 22, 1.8);
  garageGlow.position.set(b.cx - 1.5, 4.2, b.cz + 7.5);
  root.add(garageGlow);
  graphics.registerPointLight(garageGlow);
}

/** Outer specialty block: Boutique / Clothes Store (for Phase 5!) */
function buildBoutiqueBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  rng: () => number,
): void {
  addBuildingBox(root, detailGroup, physics, mats, b.cx, b.cz - 1.5, 25, 21, 14, mats.facades[0], SIDEWALK_HEIGHT, true, rng);
  addHorizontalSign(root, mats, b.cx, SIDEWALK_HEIGHT + 4.8, b.cz - 12.15, 11.0, 1.75, Math.PI, 5);
  addVerticalSign(root, mats, b.cx + 12.6, 8.8, b.cz - 4.0, 'x', 1, 8, 5.2);
  addTree(root, physics, mats, b.minX + 5.2, SIDEWALK_HEIGHT, b.maxZ - 5.2, false, 0.95);
  addTree(root, physics, mats, b.maxX - 5.2, SIDEWALK_HEIGHT, b.maxZ - 5.2, false, 0.95);
}

/** Outer specialty block: Koban Police Box (for Phase 4!) */
function buildKobanBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  rng: () => number,
): void {
  addBuildingBox(root, detailGroup, physics, mats, b.cx + 4.0, b.cz - 3.5, 19, 19, 16, mats.facades[1], SIDEWALK_HEIGHT, true, rng);
  // Iconic Japanese Koban police box pavilion on the west corner
  addBuildingBox(root, detailGroup, physics, mats, b.minX + 8.5, b.cz + 6.5, 8.0, 7.2, 4.4, mats.facades[0], SIDEWALK_HEIGHT, false);
  addHorizontalSign(root, mats, b.minX + 8.5, SIDEWALK_HEIGHT + 4.6, b.cz + 2.8, 5.4, 1.15, Math.PI, 6);
  const redOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#e83e32', emissive: '#ff3b30', emissiveIntensity: 2.3 }),
  );
  redOrb.position.set(b.minX + 4.5, SIDEWALK_HEIGHT + 3.2, b.cz + 3.1);
  root.add(redOrb);
  const kobanLight = new THREE.PointLight('#ff4f45', 10, 14, 2.0);
  kobanLight.position.set(b.minX + 4.2, SIDEWALK_HEIGHT + 3.5, b.cz + 3.1);
  root.add(kobanLight);
  graphics.registerPointLight(kobanLight);
}

/** Standard outer Tokyo commercial / apartment / office blocks */
function buildStandardBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
  rng: () => number,
): void {
  const pad = SIDEWALK_WIDTH + 1.4;
  const usableW = b.w - pad * 2;
  const usableD = b.d - pad * 2;

  const isTall = b.kind === 'office';
  const facadePool =
    b.kind === 'apartment'
      ? [mats.facades[5], mats.facades[2]]
      : b.kind === 'office'
        ? [mats.facades[0], mats.facades[1], mats.facades[3]]
        : [mats.facades[2], mats.facades[3], mats.facades[4]];

  // Split into 2 realistic neighboring lots so blocks never look like monolithic cubes
  const splitAlongX = rng() > 0.5;
  const gap = 2.6;
  for (let i = 0; i < 2; i++) {
    const bw = splitAlongX ? (usableW - gap) * 0.5 : usableW * (0.78 + rng() * 0.16);
    const bd = splitAlongX ? usableD * (0.78 + rng() * 0.16) : (usableD - gap) * 0.5;
    const bx = splitAlongX ? b.cx + (i === 0 ? -(bw + gap) * 0.5 : (bw + gap) * 0.5) : b.cx;
    const bz = splitAlongX ? b.cz : b.cz + (i === 0 ? -(bd + gap) * 0.5 : (bd + gap) * 0.5);
    const bh = isTall ? 24 + rng() * 20 : b.kind === 'apartment' ? 14 + rng() * 11 : 12 + rng() * 14;
    const fac = facadePool[Math.floor(rng() * facadePool.length)];
    addBuildingBox(root, detailGroup, physics, mats, bx, bz, bw, bd, bh, fac, SIDEWALK_HEIGHT, true, rng);

    // Add projecting vertical signs to commercial lots
    if (b.kind === 'commercial') {
      const signX = bx + (i === 0 ? -bw * 0.5 : bw * 0.5);
      addVerticalSign(root, mats, signX, 7.6 + rng() * 3.0, bz, 'x', i === 0 ? -1 : 1, Math.floor(rng() * mats.vSigns.length));
    }
  }

  // Occasional sidewalk vending machine or street tree
  if (rng() > 0.35) {
    addVendingMachine(root, physics, mats, b.minX + 3.6, b.cz, Math.PI * 0.5, Math.floor(rng() * 3));
  }
  addTree(root, physics, mats, b.maxX - 4.4, SIDEWALK_HEIGHT, b.maxZ - 4.4, rng() > 0.65, 0.94);
}

/** Japanese curved streetlights, cantilevered traffic signals, and overhead utility wires */
function addStreetLightingAndSignals(
  root: THREE.Group,
  detailGroup: THREE.Group,
  wireGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
): void {
  const signalPositions: Array<[number, number, number]> = [
    [-9.2, -9.2, 0],
    [9.2, -9.2, -Math.PI * 0.5],
    [9.2, 9.2, Math.PI],
    [-9.2, 9.2, Math.PI * 0.5],
  ];

  const redMat = new THREE.MeshStandardMaterial({ color: '#4f2024', emissive: '#6e1915', emissiveIntensity: 0.12 });
  const greenMat = new THREE.MeshStandardMaterial({ color: '#2ec4b6', emissive: '#26e6a6', emissiveIntensity: 1.9 });
  const amberMat = new THREE.MeshStandardMaterial({ color: '#4d3a20', emissive: '#ffaa33', emissiveIntensity: 0.0 });

  // 4 Hero Japanese cantilevered traffic signal poles at the Scramble Crossing
  for (const [sx, sz, rotY] of signalPositions) {
    const g = new THREE.Group();
    g.position.set(sx, SIDEWALK_HEIGHT, sz);
    g.rotation.y = rotY;

    // Tall pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 8), mats.darkSteel);
    pole.position.y = 3.1;
    pole.castShadow = true;
    g.add(pole);

    // Horizontal cantilever arm reaching over the intersection
    addBoxMesh(g, 5.2, 0.12, 0.12, 2.55, 5.5, 0, mats.darkSteel, true, false);
    // Horizontal signal housing (authentic Japanese style!)
    addBoxMesh(g, 1.35, 0.44, 0.34, 3.6, 5.25, 0, mats.darkSteel, false, false);
    for (const [ox, mat] of [
      [-0.4, greenMat],
      [0, amberMat],
      [0.4, redMat],
    ] as const) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat);
      lamp.position.set(3.6 + ox, 5.25, 0.17);
      g.add(lamp);
    }

    // Pedestrian signal box lower on pole
    addBoxMesh(g, 0.36, 0.72, 0.28, 0.32, 3.15, 0, mats.darkSteel, false, false);
    const pedGreen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), greenMat);
    pedGreen.position.set(0.32, 2.98, 0.15);
    g.add(pedGreen);

    // Integrated streetlamp head at top of pole
    addBoxMesh(g, 1.4, 0.08, 0.08, 0.65, 6.25, 0, mats.darkSteel, false, false);
    addBoxMesh(g, 0.56, 0.08, 0.26, 1.25, 6.2, 0, mats.lampGlow, false, false);

    root.add(g);
    physics.addStaticCylinder({ x: sx, y: SIDEWALK_HEIGHT + 3.0, z: sz, halfHeight: 3.0, radius: 0.18 });
  }

  // Street lamps along main avenue and side avenues
  const lampCoords: Array<[number, number, number]> = [
    [-9.2, -32, 0],
    [9.2, -32, Math.PI],
    [-9.2, 32, 0],
    [9.2, 32, Math.PI],
    [-32, -9.2, -Math.PI * 0.5],
    [32, -9.2, -Math.PI * 0.5],
    [-32, 9.2, Math.PI * 0.5],
    [32, 9.2, Math.PI * 0.5],
    [-59, -32, 0],
    [59, -32, Math.PI],
    [-59, 32, 0],
    [59, 32, Math.PI],
  ];

  for (let i = 0; i < lampCoords.length; i++) {
    const [lx, lz, rotY] = lampCoords[i];
    const g = new THREE.Group();
    g.position.set(lx, SIDEWALK_HEIGHT, lz);
    g.rotation.y = rotY;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.6, 8), mats.darkSteel);
    p.position.y = 3.3;
    p.castShadow = i < 8;
    g.add(p);
    addBoxMesh(g, 1.6, 0.08, 0.08, 0.78, 6.55, 0, mats.darkSteel, false, false);
    addBoxMesh(g, 0.62, 0.08, 0.28, 1.48, 6.48, 0, mats.lampGlow, false, false);
    detailGroup.add(g);
    physics.addStaticCylinder({ x: lx, y: SIDEWALK_HEIGHT + 3.2, z: lz, halfHeight: 3.2, radius: 0.14 });

    if (i < 4) {
      const l = new THREE.PointLight('#ffdca8', 12, 24, 1.7);
      l.position.set(lx + Math.cos(rotY) * 1.4, 6.1, lz - Math.sin(rotY) * 1.4);
      root.add(l);
      graphics.registerPointLight(l);
    }
  }

  // Subtle Japanese utility wires overhead along the side roads (hidden on Low preset)
  const wireMat = new THREE.LineBasicMaterial({ color: '#1b2029', transparent: true, opacity: 0.75 });
  const wireAnchors: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-9.2, 6.8, -32), new THREE.Vector3(-9.2, 6.8, -9.2)],
    [new THREE.Vector3(9.2, 6.8, -32), new THREE.Vector3(9.2, 6.8, -9.2)],
    [new THREE.Vector3(-9.2, 6.8, 9.2), new THREE.Vector3(-9.2, 6.8, 32)],
    [new THREE.Vector3(9.2, 6.8, 9.2), new THREE.Vector3(9.2, 6.8, 32)],
    [new THREE.Vector3(-32, 6.8, -9.2), new THREE.Vector3(-9.2, 6.8, -9.2)],
    [new THREE.Vector3(9.2, 6.8, -9.2), new THREE.Vector3(32, 6.8, -9.2)],
  ];
  for (const [a, b] of wireAnchors) {
    for (const yOff of [0, -0.35]) {
      const pts: THREE.Vector3[] = [];
      for (let t = 0; t <= 10; t++) {
        const u = t / 10;
        const p = new THREE.Vector3().lerpVectors(a, b, u);
        p.y += yOff - Math.sin(u * Math.PI) * 0.42;
        pts.push(p);
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat);
      wireGroup.add(line);
    }
  }

  // Exported constants check for readability
  void SIDE_ROAD_INNER;
  void SIDE_ROAD_OUTER;
  void RING_ROAD_INNER;
}

/** Atmospheric Tokyo perimeter towers & distant skyline silhouettes so the horizon never ends abruptly */
function addBackdropSkyline(root: THREE.Group, mats: MaterialBank, rng: () => number): void {
  const skyMat = new THREE.MeshStandardMaterial({
    color: '#1b2436',
    roughness: 0.72,
    metalness: 0.25,
  });

  const ringDist = 132;
  for (let i = -4; i <= 4; i++) {
    const pos = i * 32;
    const placements: Array<[number, number]> = [
      [pos, -ringDist],
      [pos, ringDist],
      [-ringDist, pos],
      [ringDist, pos],
    ];
    for (const [x, z] of placements) {
      const w = 18 + rng() * 14;
      const d = 18 + rng() * 14;
      const h = 26 + rng() * 48;
      const useLit = rng() > 0.45;
      addBoxMesh(
        root,
        w,
        h,
        d,
        x + (rng() - 0.5) * 6,
        h * 0.5,
        z + (rng() - 0.5) * 6,
        useLit ? mats.facades[Math.floor(rng() * 3)] : skyMat,
        false,
        false,
      );
    }
  }
}
