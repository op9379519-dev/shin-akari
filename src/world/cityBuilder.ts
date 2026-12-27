import * as THREE from 'three';
import type { LoadedAssets } from '../engine/assets.ts';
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
  createBillboardTexture,
  createFacadeTextureSet,
  createGravelTexture,
  createKonbiniFasciaTexture,
  createNorenTexture,
  createScrambleCrossingTexture,
  createSignTexture,
  createStoneTexture,
  createTenjiBlockTexture,
  createVendingTexture,
  type SignTexture,
} from './textures.ts';

interface MaterialBank {
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  paver: THREE.MeshStandardMaterial;
  curb: THREE.MeshStandardMaterial;
  tenji: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  bronzeFrame: THREE.MeshStandardMaterial;
  whiteRail: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  vermilion: THREE.MeshStandardMaterial;
  shrineWood: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  shojiGlow: THREE.MeshStandardMaterial;
  shopGlassWarm: THREE.MeshStandardMaterial;
  shopGlassCool: THREE.MeshStandardMaterial;
  awnings: THREE.MeshStandardMaterial[];
  water: THREE.MeshStandardMaterial;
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

function makeSignMat(tex: SignTexture, emissiveIntensity = 1.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex.map,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: tex.emissiveMap,
    emissiveIntensity,
    roughness: 0.34,
    metalness: 0.12,
  });
}

function createRoadArrowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(235, 238, 242, 0.85)';
  ctx.beginPath();
  ctx.moveTo(64, 24);
  ctx.lineTo(106, 94);
  ctx.lineTo(79, 94);
  ctx.lineTo(79, 232);
  ctx.lineTo(49, 232);
  ctx.lineTo(49, 94);
  ctx.lineTo(22, 94);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMaterialBank(graphics: GraphicsEngine, assets: LoadedAssets): MaterialBank {
  // Real Poly Haven CC0 photoscanned asphalt PBR maps
  const asphalt = new THREE.MeshStandardMaterial({
    map: assets.asphaltPbr.map,
    normalMap: assets.asphaltPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: assets.asphaltPbr.roughnessMap,
    color: '#2e323a', // deep realistic wet Tokyo tarmac
    roughness: 0.52,
    metalness: 0.14,
  });
  graphics.registerRoadMaterial(asphalt);

  // Real Poly Haven CC0 brushed concrete sidewalk PBR maps
  const sidewalk = new THREE.MeshStandardMaterial({
    map: assets.concretePbr.map,
    normalMap: assets.concretePbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: assets.concretePbr.roughnessMap,
    color: '#9aa0aa',
    roughness: 0.88,
    metalness: 0.04,
  });

  // Real Poly Haven CC0 brick/stone plaza pavers for Shotengai & Mizuho Plaza
  const paver = new THREE.MeshStandardMaterial({
    map: assets.paverPbr.map,
    normalMap: assets.paverPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: assets.paverPbr.roughnessMap,
    color: '#b4afa8',
    roughness: 0.82,
    metalness: 0.05,
  });

  const tenjiTex = createTenjiBlockTexture();
  tenjiTex.repeat.set(22, 1);

  const facadeSpecs: Array<{
    variant: 'glass' | 'tile' | 'dark' | 'concrete' | 'apartment';
    seed: number;
    emissiveIntensity: number;
    metalness: number;
  }> = [
    { variant: 'glass', seed: 101, emissiveIntensity: 0.96, metalness: 0.55 },
    { variant: 'glass', seed: 202, emissiveIntensity: 0.9, metalness: 0.58 },
    { variant: 'tile', seed: 303, emissiveIntensity: 0.86, metalness: 0.1 },
    { variant: 'dark', seed: 404, emissiveIntensity: 1.08, metalness: 0.34 },
    { variant: 'concrete', seed: 505, emissiveIntensity: 0.84, metalness: 0.14 },
    { variant: 'apartment', seed: 606, emissiveIntensity: 0.86, metalness: 0.06 },
  ];

  const facades = facadeSpecs.map((spec) => {
    const tex = createFacadeTextureSet(spec.variant, spec.seed);
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tex.emissiveMap,
      emissiveIntensity: spec.emissiveIntensity,
      roughnessMap: tex.roughnessMap,
      roughness: spec.variant === 'glass' ? 0.24 : 0.76,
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

  return {
    asphalt,
    sidewalk,
    paver,
    curb: new THREE.MeshStandardMaterial({ color: '#787e88', roughness: 0.86, metalness: 0.06 }),
    tenji: new THREE.MeshStandardMaterial({ map: tenjiTex, roughness: 0.72, metalness: 0.04 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: '#475060', roughness: 0.38, metalness: 0.65 }),
    bronzeFrame: new THREE.MeshStandardMaterial({ color: '#3b3733', roughness: 0.42, metalness: 0.55 }),
    whiteRail: new THREE.MeshStandardMaterial({ color: '#d5dae2', roughness: 0.4, metalness: 0.38 }),
    concrete: new THREE.MeshStandardMaterial({
      map: assets.concretePbr.map,
      color: '#888d96',
      roughness: 0.9,
      metalness: 0.04,
    }),
    stone: new THREE.MeshStandardMaterial({ map: createStoneTexture(), roughness: 0.84, metalness: 0.05 }),
    gravel: new THREE.MeshStandardMaterial({ map: createGravelTexture(), roughness: 0.96, metalness: 0.0 }),
    vermilion: new THREE.MeshStandardMaterial({ color: '#c93828', roughness: 0.38, metalness: 0.14 }),
    shrineWood: new THREE.MeshStandardMaterial({ color: '#5c3f2e', roughness: 0.76, metalness: 0.04 }),
    roofTile: new THREE.MeshStandardMaterial({ color: '#2b3240', roughness: 0.48, metalness: 0.3 }),
    shojiGlow: new THREE.MeshStandardMaterial({
      color: '#ffe1b5',
      emissive: '#ffbc6b',
      emissiveIntensity: 1.25,
      roughness: 0.85,
    }),
    shopGlassWarm: new THREE.MeshStandardMaterial({
      color: '#ffe2b8',
      emissive: '#ffca85',
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.45,
    }),
    shopGlassCool: new THREE.MeshStandardMaterial({
      color: '#c9e8ff',
      emissive: '#9bd2ff',
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.55,
    }),
    awnings: [
      new THREE.MeshStandardMaterial({ color: '#8f3028', roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: '#204d45', roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: '#23324a', roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: '#4d3b2b', roughness: 0.84 }),
    ],
    water: new THREE.MeshStandardMaterial({
      color: '#1e4664',
      roughness: 0.06,
      metalness: 0.88,
    }),
    lampGlow: new THREE.MeshStandardMaterial({
      color: '#fff4dc',
      emissive: '#ffd28e',
      emissiveIntensity: 1.9,
      roughness: 0.18,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: '#ffdbba',
      emissive: '#ff6f3c',
      emissiveIntensity: 1.75,
      roughness: 0.65,
    }),
    whitePaint: new THREE.MeshStandardMaterial({
      color: '#e1e5ec',
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    yellowPaint: new THREE.MeshStandardMaterial({
      color: '#dba834',
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    facades,
    vendingMats: ['#d94032', '#2684d4', '#1d9a73'].map((accent) =>
      makeSignMat(createVendingTexture(accent), 1.05),
    ),
    konbiniMat: makeSignMat(createKonbiniFasciaTexture(), 1.3),
    billboardMat: makeSignMat(createBillboardTexture(), 1.4),
    norenMat: new THREE.MeshStandardMaterial({
      map: createNorenTexture(),
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
    vSigns: vSignDefs.map(([bg, fg, acc, main, sub]) =>
      makeSignMat(createSignTexture(bg, fg, acc, main, sub, true), 1.45),
    ),
    hSigns: hSignDefs.map(([bg, fg, acc, main, sub]) =>
      makeSignMat(createSignTexture(bg, fg, acc, main, sub, false), 1.35),
    ),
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

function placeProp(
  parent: THREE.Object3D,
  proto: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  scale = 1,
): THREE.Object3D {
  const c = proto.clone(true);
  c.position.set(x, y, z);
  c.rotation.y = rotY;
  c.scale.setScalar(scale);
  parent.add(c);
  return c;
}

export function buildCity(
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  assets: LoadedAssets,
): CityBuildResult {
  const root = new THREE.Group();
  const detailGroup = new THREE.Group();
  const wireGroup = new THREE.Group();
  const mats = buildMaterialBank(graphics, assets);
  const rng = createRng(2026);
  const blocks = buildBlockGrid();

  // Base road plane + giant physics floor
  const roadSize = WORLD_HALF_EXTENT * 2 + 160;
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(roadSize, roadSize), mats.asphalt);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.receiveShadow = true;
  root.add(roadMesh);
  physics.addStaticBox({ x: 0, y: -0.5, z: 0, hx: roadSize * 0.5, hy: 0.5, hz: roadSize * 0.5 });

  // Outer boundary walls just outside ring road sidewalks
  const bound = RING_ROAD_OUTER + 1.5;
  physics.addStaticBoxBounds(-bound - 2, -bound, 0, 14, -bound - 2, bound + 2);
  physics.addStaticBoxBounds(bound, bound + 2, 0, 14, -bound - 2, bound + 2);
  physics.addStaticBoxBounds(-bound - 2, bound + 2, 0, 14, -bound - 2, -bound);
  physics.addStaticBoxBounds(-bound - 2, bound + 2, 0, 14, bound, bound + 2);

  // Scramble crossing decal at center [0,0]
  const scrambleTex = createScrambleCrossingTexture();
  const scrambleMat = new THREE.MeshStandardMaterial({
    map: scrambleTex,
    roughness: 0.44,
    metalness: 0.14,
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

  addRoadMarkings(root, mats);

  // Build every city block with varied multi-tier architecture & CC0 props
  for (const b of blocks) {
    addBlockBase(root, detailGroup, physics, mats, b);
    switch (b.kind) {
      case 'denki':
        buildDenkiBlock(root, detailGroup, graphics, physics, mats, assets, b, rng);
        break;
      case 'shotengai':
        buildShotengaiBlock(root, detailGroup, graphics, physics, mats, assets, b, rng);
        break;
      case 'shrine':
        buildShrineBlock(root, graphics, physics, mats, assets, b);
        break;
      case 'plaza':
        buildPlazaBlock(root, detailGroup, graphics, physics, mats, assets, b, rng);
        break;
      case 'repair':
        buildRepairBlock(root, detailGroup, graphics, physics, mats, assets, b, rng);
        break;
      case 'boutique':
        buildBoutiqueBlock(root, detailGroup, physics, mats, assets, b, rng);
        break;
      case 'koban':
        buildKobanBlock(root, detailGroup, graphics, physics, mats, assets, b, rng);
        break;
      default:
        buildStandardBlock(root, detailGroup, physics, mats, assets, b, rng);
        break;
    }
    addCornerGuardrails(root, physics, mats, b);
  }

  addStreetLightingAndSignals(root, detailGroup, wireGroup, graphics, physics, mats, assets);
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
  const arrowTex = createRoadArrowTexture();
  const arrowMat = new THREE.MeshStandardMaterial({
    map: arrowTex,
    transparent: true,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    depthWrite: false,
  });
  const arrowGeo = new THREE.PlaneGeometry(1.5, 3.6);

  const segments = [
    [-46, -12],
    [12, 46],
    [-96, -60],
    [60, 96],
  ];

  for (const [start, end] of segments) {
    const mid = (start + end) * 0.5;
    for (const off of [-0.22, 0.22]) {
      const mx = new THREE.Mesh(lineGeoX, mats.yellowPaint);
      mx.rotation.x = -Math.PI / 2;
      mx.position.set(mid, 0.015, off);
      mx.scale.x = (end - start) / 34;
      root.add(mx);

      const mz = new THREE.Mesh(lineGeoZ, mats.yellowPaint);
      mz.rotation.x = -Math.PI / 2;
      mz.position.set(off, 0.015, mid);
      mz.scale.y = (end - start) / 34;
      root.add(mz);
    }

    for (let p = start + 2; p < end - 2; p += 7) {
      for (const lane of [-4.0, 4.0]) {
        const dx = new THREE.Mesh(dashGeoX, mats.whitePaint);
        dx.rotation.x = -Math.PI / 2;
        dx.position.set(p, 0.015, lane);
        root.add(dx);

        const dz = new THREE.Mesh(dashGeoZ, mats.whitePaint);
        dz.rotation.x = -Math.PI / 2;
        dz.position.set(lane, 0.015, p);
        root.add(dz);
      }
    }
  }

  // Painted directional arrows approaching Scramble Crossing (left-hand traffic like Japan!)
  const arrowDefs: Array<[number, number, number]> = [
    [-2.2, 16.5, 0],
    [-5.6, 16.5, 0],
    [2.2, -16.5, Math.PI],
    [5.6, -16.5, Math.PI],
    [-16.5, -2.2, -Math.PI * 0.5],
    [16.5, 2.2, Math.PI * 0.5],
  ];
  for (const [ax, az, rot] of arrowDefs) {
    const a = new THREE.Mesh(arrowGeo, arrowMat);
    a.rotation.x = -Math.PI / 2;
    a.rotation.z = rot;
    a.position.set(ax, 0.018, az);
    root.add(a);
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
        dx.position.set(p, 0.014, c);
        root.add(dx);

        const dz = new THREE.Mesh(dashGeoZ, mats.whitePaint);
        dz.rotation.x = -Math.PI / 2;
        dz.position.set(c, 0.014, p);
        root.add(dz);
      }
    }
  }

  // Manhole covers along main avenue edges
  const manholeGeo = new THREE.CircleGeometry(0.42, 14);
  for (const [mx, mz] of [
    [-6.6, 22],
    [6.6, -24],
    [24, 6.6],
    [-26, -6.6],
  ]) {
    const mh = new THREE.Mesh(manholeGeo, mats.darkSteel);
    mh.rotation.x = -Math.PI / 2;
    mh.position.set(mx, 0.014, mz);
    root.add(mh);
  }

  const addZebra = (x: number, z: number, alongX: boolean, width: number) => {
    const count = Math.floor(width / 1.05);
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) * 0.5) * 1.05;
      const m = new THREE.Mesh(alongX ? stripeX : stripeZ, mats.whitePaint);
      m.rotation.x = -Math.PI / 2;
      m.position.set(alongX ? x + off : x, 0.016, alongX ? z : z + off);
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
  const baseMat = b.kind === 'plaza' || b.kind === 'shotengai' ? mats.paver : mats.sidewalk;
  addBoxMesh(root, b.w, SIDEWALK_HEIGHT, b.d, b.cx, SIDEWALK_HEIGHT * 0.5, b.cz, baseMat, false, true);
  physics.addStaticBoxBounds(b.minX, b.maxX, 0, SIDEWALK_HEIGHT, b.minZ, b.maxZ);

  // Subtle curb lip rim
  const t = 0.28;
  addBoxMesh(detailGroup, b.w, SIDEWALK_HEIGHT + 0.018, t, b.cx, SIDEWALK_HEIGHT * 0.5, b.minZ + t * 0.5, mats.curb, false, true);
  addBoxMesh(detailGroup, b.w, SIDEWALK_HEIGHT + 0.018, t, b.cx, SIDEWALK_HEIGHT * 0.5, b.maxZ - t * 0.5, mats.curb, false, true);
  addBoxMesh(detailGroup, t, SIDEWALK_HEIGHT + 0.018, b.d, b.minX + t * 0.5, SIDEWALK_HEIGHT * 0.5, b.cz, mats.curb, false, true);
  addBoxMesh(detailGroup, t, SIDEWALK_HEIGHT + 0.018, b.d, b.maxX - t * 0.5, SIDEWALK_HEIGHT * 0.5, b.cz, mats.curb, false, true);

  // Yellow Tokyo tenji tactile paving strips (tiny Y offset avoids corner flicker)
  const stripOff = 0.96;
  const stripW = 0.38;
  const stripY = SIDEWALK_HEIGHT + 0.012;
  const lenX = b.w - stripOff * 2;
  const lenZ = b.d - stripOff * 2;
  addBoxMesh(root, lenX, 0.018, stripW, b.cx, stripY, b.minZ + stripOff, mats.tenji, false, true);
  addBoxMesh(root, lenX, 0.018, stripW, b.cx, stripY, b.maxZ - stripOff, mats.tenji, false, true);
  addBoxMesh(root, stripW, 0.018, lenZ, b.minX + stripOff, stripY + 0.002, b.cz, mats.tenji, false, true);
  addBoxMesh(root, stripW, 0.018, lenZ, b.maxX - stripOff, stripY + 0.002, b.cz, mats.tenji, false, true);
}

function addCornerGuardrails(
  root: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  b: BlockRect,
): void {
  const railY = SIDEWALK_HEIGHT;
  const margin = 0.34;
  const segLen = 6.2;

  const makeRail = (x: number, z: number, len: number, alongX: boolean) => {
    const w = alongX ? len : 0.08;
    const d = alongX ? 0.08 : len;
    addBoxMesh(root, w, 0.075, d, x, railY + 0.84, z, mats.whiteRail, true, false);
    addBoxMesh(root, w, 0.06, d, x, railY + 0.46, z, mats.whiteRail, false, false);
    for (let i = 0; i < 3; i++) {
      const t = (i / 2 - 0.5) * len;
      addBoxMesh(
        root,
        0.075,
        0.88,
        0.075,
        alongX ? x + t : x,
        railY + 0.44,
        alongX ? z : z + t,
        mats.whiteRail,
        true,
        false,
      );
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

/**
 * Multi-layered realistic Tokyo building generator (NO plain boxes!):
 * - Ground-floor recessed storefront plinth + glowing shop glass + angled awnings
 * - Corner vertical structural pilasters/fins
 * - Optional balcony ledges (manshon) or stepped upper tower setback
 * - Concrete parapet, rooftop penthouse, and CC0 Quaternius AC units & antennas
 */
const facadeMatCache = new Map<string, THREE.MeshStandardMaterial>();

function getScaledFacadeMat(
  facadeMat: THREE.MeshStandardMaterial,
  rx: number,
  ry: number,
): THREE.MeshStandardMaterial {
  const key = `${facadeMat.uuid}_${rx}_${ry}`;
  const cached = facadeMatCache.get(key);
  if (cached) return cached;

  const matClone = facadeMat.clone();
  if (matClone.map) {
    matClone.map = matClone.map.clone();
    matClone.map.needsUpdate = true;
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
  facadeMatCache.set(key, matClone);
  return matClone;
}

function addTokyoBuilding(
  root: THREE.Group,
  detailGroup: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  facadeMat: THREE.MeshStandardMaterial,
  options: {
    baseHeight?: number;
    hasStorefront?: boolean;
    hasBalconies?: boolean;
    hasSetback?: boolean;
    awningIdx?: number;
    rng?: () => number;
  } = {},
): void {
  const baseH = options.baseHeight ?? SIDEWALK_HEIGHT;
  const rng = options.rng ?? Math.random;
  const groundH = options.hasStorefront !== false ? Math.min(3.8, h * 0.35) : 0;
  const upperH = h - groundH;

  const rx = Math.max(1, Math.round(Math.max(w, d) / 10));
  const ry = Math.max(1, Math.round(upperH / 12));
  const matClone = getScaledFacadeMat(facadeMat, rx, ry);

  // 1) Ground-floor recessed commercial storefront plinth + illuminated display windows
  if (groundH > 0) {
    addBoxMesh(root, w - 0.16, groundH, d - 0.16, x, baseH + groundH * 0.5, z, mats.bronzeFrame, true, true);
    const glassMat = rng() > 0.45 ? mats.shopGlassWarm : mats.shopGlassCool;
    // Recessed glowing storefront glazing bands on all 4 faces
    addBoxMesh(root, w - 1.6, groundH - 1.1, d - 0.02, x, baseH + (groundH - 0.5) * 0.5, z, glassMat, false, false);
    addBoxMesh(root, w - 0.02, groundH - 1.1, d - 1.6, x, baseH + (groundH - 0.5) * 0.5, z, glassMat, false, false);

    // Protruding angled shop awnings on street faces
    const awningMat = mats.awnings[(options.awningIdx ?? Math.floor(rng() * mats.awnings.length)) % mats.awnings.length];
    const awZ = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 0.14, 1.35), awningMat);
    awZ.position.set(x, baseH + groundH - 0.35, z + d * 0.5 + 0.55);
    awZ.rotation.x = 0.24;
    awZ.castShadow = true;
    root.add(awZ);
    const awZ2 = awZ.clone();
    awZ2.position.z = z - d * 0.5 - 0.55;
    awZ2.rotation.x = -0.24;
    root.add(awZ2);

    // Crisp belt cornice between storefront and upper floors
    addBoxMesh(root, w + 0.36, 0.38, d + 0.36, x, baseH + groundH + 0.05, z, mats.concrete, true, true);
  }

  // 2) Main upper body
  const bodyBottom = baseH + groundH;
  addBoxMesh(root, w, upperH, d, x, bodyBottom + upperH * 0.5, z, matClone, true, true);

  // Corner architectural pilasters/fins (adds crisp shadow depth and breaks flat box edges)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBoxMesh(
        detailGroup,
        0.55,
        upperH + 0.4,
        0.55,
        x + sx * (w * 0.5 - 0.1),
        bodyBottom + upperH * 0.5,
        z + sz * (d * 0.5 - 0.1),
        mats.concrete,
        true,
        true,
      );
    }
  }

  // 3) Balcony ledges on Japanese apartment ("manshon") buildings
  if (options.hasBalconies && upperH > 8) {
    const floorStep = 3.2;
    for (let fy = bodyBottom + floorStep; fy < baseH + h - 1.5; fy += floorStep) {
      addBoxMesh(detailGroup, w + 0.9, 0.24, 0.65, x, fy, z + d * 0.5 + 0.22, mats.concrete, true, true);
      addBoxMesh(detailGroup, w + 0.9, 0.95, 0.1, x, fy + 0.52, z + d * 0.5 + 0.5, mats.whiteRail, false, true);
      addBoxMesh(detailGroup, w + 0.9, 0.24, 0.65, x, fy, z - d * 0.5 - 0.22, mats.concrete, false, true);
    }
  }

  // 4) Optional stepped upper setback tower on taller buildings
  let topY = baseH + h;
  if (options.hasSetback && h > 16) {
    const sw = w * 0.72;
    const sd = d * 0.72;
    const sh = Math.max(4.5, h * 0.24);
    addBoxMesh(root, sw, sh, sd, x, topY + sh * 0.5, z, matClone, true, true);
    addBoxMesh(root, sw + 0.3, 0.45, sd + 0.3, x, topY + sh + 0.22, z, mats.concrete, true, true);
    topY += sh;
  }

  // Roof parapet rim
  const lip = 0.55;
  const rw = options.hasSetback && h > 16 ? w * 0.72 : w;
  const rd = options.hasSetback && h > 16 ? d * 0.72 : d;
  addBoxMesh(root, rw + 0.24, lip, 0.42, x, topY + lip * 0.5, z - rd * 0.5, mats.concrete, true, true);
  addBoxMesh(root, rw + 0.24, lip, 0.42, x, topY + lip * 0.5, z + rd * 0.5, mats.concrete, true, true);
  addBoxMesh(root, 0.42, lip, rd + 0.24, x - rw * 0.5, topY + lip * 0.5, z, mats.concrete, true, true);
  addBoxMesh(root, 0.42, lip, rd + 0.24, x + rw * 0.5, topY + lip * 0.5, z, mats.concrete, true, true);

  // 5) Real CC0 Quaternius rooftop mechanical penthouse, AC units & antennas
  const pw = Math.min(rw * 0.42, 5.8);
  const pd = Math.min(rd * 0.42, 5.2);
  const ph = 2.0 + rng() * 1.4;
  addBoxMesh(
    detailGroup,
    pw,
    ph,
    pd,
    x + (rng() - 0.5) * rw * 0.16,
    topY + ph * 0.5,
    z + (rng() - 0.5) * rd * 0.16,
    mats.concrete,
    false,
    true,
  );
  placeProp(detailGroup, assets.acStacked, x - rw * 0.26, topY, z + rd * 0.22, rng() * Math.PI * 2, 1.05);
  placeProp(detailGroup, assets.acUnit, x + rw * 0.24, topY, z - rd * 0.24, rng() * Math.PI * 2, 1.0);
  if (h > 19) {
    placeProp(detailGroup, assets.antenna, x + rw * 0.28, topY, z + rd * 0.26, rng() * Math.PI, 1.15);
  }
  // Wall-mounted AC unit near street corner alley
  placeProp(detailGroup, assets.acUnit, x + w * 0.5 + 0.28, baseH + 1.4, z + (rng() - 0.5) * d * 0.3, Math.PI * 0.5, 0.85);

  // Physics collider covers the solid footprint cleanly
  physics.addStaticBoxBounds(x - w * 0.5, x + w * 0.5, baseH, baseH + h, z - d * 0.5, z + d * 0.5);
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

  const px = faceAxis === 'x' ? x + outDir * (proj * 0.5 + 0.38) : x;
  const pz = faceAxis === 'z' ? z + outDir * (proj * 0.5 + 0.38) : z;
  addBoxMesh(parent, w, height, d, px, y, pz, mat, false, false);

  const bx = faceAxis === 'x' ? x + outDir * 0.24 : x;
  const bz = faceAxis === 'z' ? z + outDir * 0.24 : z;
  addBoxMesh(parent, faceAxis === 'x' ? 0.52 : 0.1, 0.12, faceAxis === 'z' ? 0.52 : 0.1, bx, y + height * 0.32, bz, mats.darkSteel, false, false);
  addBoxMesh(parent, faceAxis === 'x' ? 0.52 : 0.1, 0.12, faceAxis === 'z' ? 0.52 : 0.1, bx, y - height * 0.32, bz, mats.darkSteel, false, false);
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

/** Real CC0 Quaternius organic sculpted trees with stone planter curb & optional plaza bush */
function addRealTree(
  parent: THREE.Object3D,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  x: number,
  y: number,
  z: number,
  kind: 'common' | 'sakura' | 'birch',
  scale = 1.0,
): void {
  addBoxMesh(parent, 1.85 * scale, 0.34, 1.85 * scale, x, y + 0.17, z, mats.stone, true, true);
  // Dark soil bed
  addBoxMesh(parent, 1.45 * scale, 0.08, 1.45 * scale, x, y + 0.35, z, mats.shrineWood, false, true);
  physics.addStaticBoxBounds(x - 0.9 * scale, x + 0.9 * scale, y, y + 0.45, z - 0.9 * scale, z + 0.9 * scale);

  const proto = kind === 'sakura' ? assets.treeSakura : kind === 'birch' ? assets.treeBirch : assets.treeCommon;
  placeProp(parent, proto, x, y + 0.32, z, (x * 1.7 + z * 0.9) % (Math.PI * 2), scale);
  physics.addStaticCylinder({ x, y: y + 1.8 * scale, z, halfHeight: 1.8 * scale, radius: 0.32 * scale });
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

function buildDenkiBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  b: BlockRect,
  rng: () => number,
): void {
  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.cx + 4.5, b.cz + 4.5, 22, 22, 34, mats.facades[0], {
    hasSetback: true,
    awningIdx: 2,
    rng,
  });
  addBoxMesh(root, 22.6, 0.55, 22.6, b.cx + 4.5, SIDEWALK_HEIGHT + 33.4, b.cz + 4.5, mats.lampGlow, false, false);

  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.cx - 8.2, b.cz - 7.8, 16, 16.5, 22, mats.facades[3], {
    hasSetback: true,
    awningIdx: 0,
    rng,
  });
  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.cx + 5.2, b.cz - 9.8, 16, 11.5, 16, mats.facades[1], {
    awningIdx: 1,
    rng,
  });

  // Hero corner billboard overlooking Scramble Crossing
  const bb = new THREE.Mesh(new THREE.BoxGeometry(15.6, 7.8, 0.45), mats.billboardMat);
  bb.position.set(b.maxX - 8.2, SIDEWALK_HEIGHT + 13.8, b.maxZ - 4.2);
  bb.rotation.y = Math.PI * 0.14;
  root.add(bb);

  addVerticalSign(root, mats, b.maxX - 4.2, 8.8, b.cz + 9.5, 'x', 1, 1, 6.2);
  addVerticalSign(root, mats, b.maxX - 4.2, 13.5, b.cz + 3.2, 'x', 1, 4, 5.8);
  addVerticalSign(root, mats, b.maxX - 4.2, 9.2, b.cz - 7.2, 'x', 1, 6, 5.2);
  addVerticalSign(root, mats, b.cx + 9.5, 7.8, b.maxZ - 4.2, 'z', 1, 1, 5.2);
  addVerticalSign(root, mats, b.cx - 2.0, 9.6, b.maxZ - 4.2, 'z', 1, 4, 5.8);

  addHorizontalSign(root, mats, b.cx + 4.5, 4.7, b.maxZ - 4.2, 12.5, 2.0, 0, 1);
  addHorizontalSign(root, mats, b.maxX - 4.2, 4.7, b.cz + 4.5, 10.0, 1.9, Math.PI * 0.5, 7);
  addHorizontalSign(root, mats, b.cx - 8.2, 4.1, b.maxZ - 11.4, 8.6, 1.3, 0, 3);

  addVendingMachine(root, physics, mats, b.maxX - 3.6, b.cz + 0.5, Math.PI * 0.5, 0);
  addVendingMachine(root, physics, mats, b.maxX - 3.6, b.cz + 1.8, Math.PI * 0.5, 1);
  addRealTree(root, physics, mats, assets, b.minX + 5.8, SIDEWALK_HEIGHT, b.maxZ - 5.2, 'common', 0.96);

  const glow = new THREE.PointLight('#6fb8f5', 14, 24, 1.8);
  glow.position.set(b.maxX - 3.0, 7.5, b.maxZ - 3.0);
  root.add(glow);
  graphics.registerPointLight(glow);
}

function buildShotengaiBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  b: BlockRect,
  rng: () => number,
): void {
  const leftX = b.cx - 9.4;
  const rightX = b.cx + 9.4;

  addTokyoBuilding(root, detailGroup, physics, mats, assets, leftX, b.cz + 8.5, 13, 13.2, 13.5, mats.facades[2], { awningIdx: 0, rng });
  addTokyoBuilding(root, detailGroup, physics, mats, assets, leftX, b.cz - 8.2, 13, 14, 17.5, mats.facades[3], { awningIdx: 2, rng });
  addTokyoBuilding(root, detailGroup, physics, mats, assets, rightX, b.cz + 8.5, 13, 13.2, 15, mats.facades[4], { awningIdx: 1, rng });
  addTokyoBuilding(root, detailGroup, physics, mats, assets, rightX, b.cz - 8.2, 13, 14, 19.5, mats.facades[2], { awningIdx: 3, rng });

  const archSpan = 5.9;
  const archY = SIDEWALK_HEIGHT + 6.4;
  for (let z = b.minZ + 6.5; z <= b.maxZ - 6.5; z += 4.6) {
    addBoxMesh(root, 0.24, 0.3, 0.24, b.cx - archSpan * 0.5, archY, z, mats.darkSteel, false, false);
    addBoxMesh(root, 0.24, 0.3, 0.24, b.cx + archSpan * 0.5, archY, z, mats.darkSteel, false, false);
    addBoxMesh(root, archSpan + 0.4, 0.22, 0.22, b.cx, archY + 1.0, z, mats.darkSteel, false, false);
    addBoxMesh(root, 3.6, 0.12, 0.16, b.cx, archY + 0.72, z, mats.lampGlow, false, false);
  }
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#34495e',
    roughness: 0.22,
    metalness: 0.42,
    transparent: true,
    opacity: 0.44,
  });
  addBoxMesh(root, archSpan + 0.5, 0.12, b.d - 11.5, b.cx, archY + 1.15, b.cz, canopyMat, false, false);

  for (let z = b.minZ + 8; z <= b.maxZ - 8; z += 4.2) {
    for (const side of [-2.4, 2.4]) {
      const lantern = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.28, 4, 8), mats.lanternGlow);
      lantern.position.set(b.cx + side, SIDEWALK_HEIGHT + 4.35, z);
      root.add(lantern);
    }
  }

  addHorizontalSign(root, mats, b.cx, SIDEWALK_HEIGHT + 6.9, b.maxZ - 5.2, 6.2, 1.55, 0, 0);
  addHorizontalSign(root, mats, b.cx, SIDEWALK_HEIGHT + 6.9, b.minZ + 5.2, 6.2, 1.55, Math.PI, 2);

  const konbini = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.45, 9.6), mats.konbiniMat);
  konbini.position.set(b.minX + 4.05, SIDEWALK_HEIGHT + 3.6, b.cz + 8.5);
  root.add(konbini);

  const noren = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), mats.norenMat);
  noren.position.set(b.cx - 2.8, SIDEWALK_HEIGHT + 2.75, b.cz + 6.5);
  noren.rotation.y = Math.PI * 0.5;
  root.add(noren);

  addVerticalSign(root, mats, b.minX + 4.1, 8.2, b.cz + 2.8, 'x', -1, 0, 5.2);
  addVerticalSign(root, mats, b.minX + 4.1, 10.6, b.cz - 8.2, 'x', -1, 2, 5.4);
  addVerticalSign(root, mats, b.cx - 2.9, 6.2, b.cz + 3.0, 'x', 1, 5, 4.0);
  addVerticalSign(root, mats, b.cx + 2.9, 6.4, b.cz - 4.0, 'x', -1, 3, 4.2);

  addVendingMachine(root, physics, mats, b.cx - 2.4, b.cz + 13.8, Math.PI * 0.5, 2);
  addVendingMachine(root, physics, mats, b.cx + 2.4, b.cz - 12.2, -Math.PI * 0.5, 0);

  const alleyLightA = new THREE.PointLight('#ff9b54', 18, 24, 1.8);
  alleyLightA.position.set(b.cx, 5.2, b.cz + 7.5);
  root.add(alleyLightA);
  graphics.registerPointLight(alleyLightA);

  const alleyLightB = new THREE.PointLight('#ffaa66', 16, 24, 1.8);
  alleyLightB.position.set(b.cx, 5.2, b.cz - 7.5);
  root.add(alleyLightB);
  graphics.registerPointLight(alleyLightB);
}

function buildShrineBlock(
  root: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  b: BlockRect,
): void {
  const terraceH = 0.72;
  const terraceY = SIDEWALK_HEIGHT + terraceH;
  const tw = b.w - 9.4;
  const td = b.d - 9.4;

  addBoxMesh(root, tw, terraceH, td, b.cx, SIDEWALK_HEIGHT + terraceH * 0.5, b.cz, mats.stone, true, true);
  addBoxMesh(root, tw - 1.2, 0.06, td - 1.2, b.cx, terraceY + 0.03, b.cz, mats.gravel, false, true);
  physics.addStaticBoxBounds(b.cx - tw * 0.5, b.cx + tw * 0.5, SIDEWALK_HEIGHT, terraceY, b.cz - td * 0.5, b.cz + td * 0.5);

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
      if (alongX) {
        physics.addStaticBoxBounds(sx + offset - run / (steps * 2), sx + offset + run / (steps * 2), SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + sh, sz - width * 0.5, sz + width * 0.5);
      } else {
        physics.addStaticBoxBounds(sx - width * 0.5, sx + width * 0.5, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + sh, sz + offset - run / (steps * 2), sz + offset + run / (steps * 2));
      }
    }
  };
  buildStairs(b.cx - tw * 0.5, b.cz, 6.4, true, -1);
  buildStairs(b.cx, b.cz - td * 0.5, 6.4, false, -1);

  addBoxMesh(root, tw * 0.56, 0.08, 3.6, b.cx - tw * 0.22, terraceY + 0.04, b.cz, mats.paver, false, true);
  addBoxMesh(root, 3.6, 0.08, td * 0.56, b.cx, terraceY + 0.04, b.cz - td * 0.22, mats.paver, false, true);

  const buildTorii = (tx: number, tz: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(tx, terraceY, tz);
    g.rotation.y = rotY;
    for (const px of [-2.15, 2.15]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.72, 12), mats.darkSteel);
      base.position.set(px, 0.36, 0);
      g.add(base);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.2, 12), mats.vermilion);
      col.position.set(px, 2.8, 0);
      col.castShadow = true;
      g.add(col);
    }
    addBoxMesh(g, 5.8, 0.3, 0.24, 0, 4.45, 0, mats.vermilion, true, false);
    addBoxMesh(g, 0.58, 0.85, 0.16, 0, 4.92, 0, mats.darkSteel, false, false);
    addBoxMesh(g, 6.7, 0.38, 0.44, 0, 5.45, 0, mats.vermilion, true, false);
    addBoxMesh(g, 7.1, 0.22, 0.62, 0, 5.72, 0, mats.roofTile, true, false);
    root.add(g);

    const dx = Math.abs(Math.cos(rotY)) > 0.5 ? 2.15 : 0;
    const dz = Math.abs(Math.cos(rotY)) > 0.5 ? 0 : 2.15;
    physics.addStaticCylinder({ x: tx + dx, y: terraceY + 2.6, z: tz + dz, halfHeight: 2.6, radius: 0.34 });
    physics.addStaticCylinder({ x: tx - dx, y: terraceY + 2.6, z: tz - dz, halfHeight: 2.6, radius: 0.34 });
  };

  buildTorii(b.cx - tw * 0.5 + 1.4, b.cz, Math.PI * 0.5);
  buildTorii(b.cx, b.cz - td * 0.5 + 1.4, 0);

  const hx = b.cx + 5.2;
  const hz = b.cz + 5.2;
  addBoxMesh(root, 11.4, 0.75, 9.2, hx, terraceY + 0.38, hz, mats.shrineWood, true, true);
  addBoxMesh(root, 9.8, 3.6, 7.2, hx, terraceY + 2.55, hz, mats.shrineWood, true, true);
  addBoxMesh(root, 6.4, 2.4, 0.14, hx, terraceY + 2.4, hz - 3.62, mats.shojiGlow, false, false);
  addBoxMesh(root, 0.14, 2.4, 4.6, hx - 4.92, terraceY + 2.4, hz, mats.shojiGlow, false, false);
  for (const ox of [-4.2, -1.6, 1.6, 4.2]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 10), mats.vermilion);
    p.position.set(hx + ox, terraceY + 2.55, hz - 4.0);
    p.castShadow = true;
    root.add(p);
  }
  addBoxMesh(root, 12.8, 0.75, 10.6, hx, terraceY + 4.7, hz, mats.roofTile, true, true);
  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(8.2, 3.2, 4), mats.roofTile);
  roof2.position.set(hx, terraceY + 6.6, hz);
  roof2.rotation.y = Math.PI * 0.25;
  roof2.scale.set(1.12, 1.0, 0.92);
  roof2.castShadow = true;
  root.add(roof2);
  addBoxMesh(root, 7.2, 0.28, 0.34, hx, terraceY + 8.05, hz, mats.vermilion, true, false);
  physics.addStaticBoxBounds(hx - 5.7, hx + 5.7, terraceY, terraceY + 5.0, hz - 4.6, hz + 4.6);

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

  // Real CC0 sculpted sakura trees & courtyard shrubs
  addRealTree(root, physics, mats, assets, b.cx - 9.4, terraceY, b.cz - 9.2, 'sakura', 1.15);
  addRealTree(root, physics, mats, assets, b.cx + 9.2, terraceY, b.cz - 9.0, 'sakura', 1.22);
  addRealTree(root, physics, mats, assets, b.cx - 9.2, terraceY, b.cz + 9.4, 'sakura', 1.08);
  placeProp(root, assets.bush, b.cx - 11.4, terraceY, b.cz - 6.2, 0.5, 1.0);
  placeProp(root, assets.bush, b.cx + 11.2, terraceY, b.cz + 2.2, 1.8, 0.95);

  const shrineGlow = new THREE.PointLight('#ff9a52', 18, 28, 1.6);
  shrineGlow.position.set(hx - 2.0, terraceY + 3.8, hz - 3.0);
  root.add(shrineGlow);
  graphics.registerPointLight(shrineGlow);
}

function buildPlazaBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  b: BlockRect,
  rng: () => number,
): void {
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

  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.cx - 8.0, b.cz + 7.5, 13.5, 12.0, 6.2, mats.facades[0], {
    awningIdx: 3,
    rng,
  });
  addHorizontalSign(root, mats, b.cx - 8.0, SIDEWALK_HEIGHT + 4.5, b.cz + 1.4, 8.8, 1.35, Math.PI, 2);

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

  addBench(root, physics, mats, b.cx + 4.0, SIDEWALK_HEIGHT, b.cz + 3.2, Math.PI);
  addBench(root, physics, mats, b.cx + 8.5, SIDEWALK_HEIGHT, b.cz + 3.2, Math.PI);
  addBench(root, physics, mats, b.cx - 4.8, SIDEWALK_HEIGHT, b.cz - 4.0, Math.PI * 0.5);

  addRealTree(root, physics, mats, assets, b.cx + 12.2, SIDEWALK_HEIGHT, b.cz + 8.5, 'sakura', 1.05);
  addRealTree(root, physics, mats, assets, b.cx + 12.2, SIDEWALK_HEIGHT, b.cz - 11.2, 'birch', 1.05);
  addRealTree(root, physics, mats, assets, b.cx - 11.5, SIDEWALK_HEIGHT, b.cz - 11.2, 'sakura', 1.1);
  addRealTree(root, physics, mats, assets, b.cx + 1.5, SIDEWALK_HEIGHT, b.cz + 11.5, 'common', 0.98);
  placeProp(detailGroup, assets.bush, b.cx + 10.2, SIDEWALK_HEIGHT, b.cz + 11.2, 0.3, 1.05);
  placeProp(detailGroup, assets.bush, b.cx - 3.6, SIDEWALK_HEIGHT, b.cz - 11.2, 1.4, 0.95);

  const plazaLight = new THREE.PointLight('#ffd699', 15, 24, 1.8);
  plazaLight.position.set(b.cx + 3.5, 4.2, b.cz - 2.0);
  root.add(plazaLight);
  graphics.registerPointLight(plazaLight);
}

function buildRepairBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  b: BlockRect,
  rng: () => number,
): void {
  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.cx - 2.5, b.cz - 4.5, 23, 17, 11.2, mats.facades[4], {
    awningIdx: 0,
    rng,
  });
  addHorizontalSign(root, mats, b.cx - 2.5, SIDEWALK_HEIGHT + 5.6, b.cz + 4.15, 11.5, 1.8, 0, 4);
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

function buildBoutiqueBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  b: BlockRect,
  rng: () => number,
): void {
  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.cx, b.cz - 1.5, 25, 21, 14.5, mats.facades[0], {
    hasSetback: true,
    awningIdx: 0,
    rng,
  });
  addHorizontalSign(root, mats, b.cx, SIDEWALK_HEIGHT + 4.8, b.cz - 12.15, 11.0, 1.75, Math.PI, 5);
  addVerticalSign(root, mats, b.cx + 12.6, 8.8, b.cz - 4.0, 'x', 1, 8, 5.2);
  addRealTree(root, physics, mats, assets, b.minX + 5.2, SIDEWALK_HEIGHT, b.maxZ - 5.2, 'birch', 0.96);
  addRealTree(root, physics, mats, assets, b.maxX - 5.2, SIDEWALK_HEIGHT, b.maxZ - 5.2, 'birch', 0.96);
}

function buildKobanBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
  b: BlockRect,
  rng: () => number,
): void {
  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.cx + 4.0, b.cz - 3.5, 19, 19, 16, mats.facades[1], {
    hasSetback: true,
    awningIdx: 2,
    rng,
  });
  addTokyoBuilding(root, detailGroup, physics, mats, assets, b.minX + 8.5, b.cz + 6.5, 8.0, 7.2, 4.6, mats.facades[0], {
    hasStorefront: true,
    awningIdx: 2,
    rng,
  });
  addHorizontalSign(root, mats, b.minX + 8.5, SIDEWALK_HEIGHT + 4.7, b.cz + 2.8, 5.4, 1.15, Math.PI, 6);
  const redOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#e83e32', emissive: '#ff3b30', emissiveIntensity: 2.1 }),
  );
  redOrb.position.set(b.minX + 4.5, SIDEWALK_HEIGHT + 3.2, b.cz + 3.1);
  root.add(redOrb);
  const kobanLight = new THREE.PointLight('#ff4f45', 10, 14, 2.0);
  kobanLight.position.set(b.minX + 4.2, SIDEWALK_HEIGHT + 3.5, b.cz + 3.1);
  root.add(kobanLight);
  graphics.registerPointLight(kobanLight);
}

function buildStandardBlock(
  root: THREE.Group,
  detailGroup: THREE.Group,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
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

  const splitAlongX = rng() > 0.5;
  const gap = 2.6;
  for (let i = 0; i < 2; i++) {
    const bw = splitAlongX ? (usableW - gap) * 0.5 : usableW * (0.78 + rng() * 0.16);
    const bd = splitAlongX ? usableD * (0.78 + rng() * 0.16) : (usableD - gap) * 0.5;
    const bx = splitAlongX ? b.cx + (i === 0 ? -(bw + gap) * 0.5 : (bw + gap) * 0.5) : b.cx;
    const bz = splitAlongX ? b.cz : b.cz + (i === 0 ? -(bd + gap) * 0.5 : (bd + gap) * 0.5);
    const bh = isTall ? 24 + rng() * 20 : b.kind === 'apartment' ? 14 + rng() * 11 : 12 + rng() * 14;
    const fac = facadePool[Math.floor(rng() * facadePool.length)];
    addTokyoBuilding(root, detailGroup, physics, mats, assets, bx, bz, bw, bd, bh, fac, {
      hasBalconies: b.kind === 'apartment',
      hasSetback: isTall,
      rng,
    });

    if (b.kind === 'commercial') {
      const signX = bx + (i === 0 ? -bw * 0.5 : bw * 0.5);
      addVerticalSign(root, mats, signX, 7.6 + rng() * 3.0, bz, 'x', i === 0 ? -1 : 1, Math.floor(rng() * mats.vSigns.length));
    }
  }

  if (rng() > 0.35) {
    addVendingMachine(root, physics, mats, b.minX + 3.6, b.cz, Math.PI * 0.5, Math.floor(rng() * 3));
  }
  addRealTree(root, physics, mats, assets, b.maxX - 4.4, SIDEWALK_HEIGHT, b.maxZ - 4.4, rng() > 0.65 ? 'sakura' : 'common', 0.94);
}

function addStreetLightingAndSignals(
  root: THREE.Group,
  detailGroup: THREE.Group,
  wireGroup: THREE.Group,
  graphics: GraphicsEngine,
  physics: PhysicsWorld,
  mats: MaterialBank,
  assets: LoadedAssets,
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

  for (const [sx, sz, rotY] of signalPositions) {
    const g = new THREE.Group();
    g.position.set(sx, SIDEWALK_HEIGHT, sz);
    g.rotation.y = rotY;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 10), mats.darkSteel);
    pole.position.y = 3.1;
    pole.castShadow = true;
    g.add(pole);

    addBoxMesh(g, 5.2, 0.12, 0.12, 2.55, 5.5, 0, mats.darkSteel, true, false);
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

    addBoxMesh(g, 0.36, 0.72, 0.28, 0.32, 3.15, 0, mats.darkSteel, false, false);
    const pedGreen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), greenMat);
    pedGreen.position.set(0.32, 2.98, 0.15);
    g.add(pedGreen);

    addBoxMesh(g, 1.4, 0.08, 0.08, 0.65, 6.25, 0, mats.darkSteel, false, false);
    addBoxMesh(g, 0.56, 0.08, 0.26, 1.25, 6.2, 0, mats.lampGlow, false, false);

    root.add(g);
    physics.addStaticCylinder({ x: sx, y: SIDEWALK_HEIGHT + 3.0, z: sz, halfHeight: 3.0, radius: 0.18 });
  }

  // Real CC0 Quaternius streetlights along avenues
  const lampCoords: Array<[number, number, number]> = [
    [-9.2, -32, Math.PI * 0.5],
    [9.2, -32, -Math.PI * 0.5],
    [-9.2, 32, Math.PI * 0.5],
    [9.2, 32, -Math.PI * 0.5],
    [-32, -9.2, 0],
    [32, -9.2, 0],
    [-32, 9.2, Math.PI],
    [32, 9.2, Math.PI],
    [-59, -32, Math.PI * 0.5],
    [59, -32, -Math.PI * 0.5],
    [-59, 32, Math.PI * 0.5],
    [59, 32, -Math.PI * 0.5],
  ];

  for (let i = 0; i < lampCoords.length; i++) {
    const [lx, lz, rotY] = lampCoords[i];
    placeProp(detailGroup, assets.streetlight, lx, SIDEWALK_HEIGHT, lz, rotY, 1.0);
    physics.addStaticCylinder({ x: lx, y: SIDEWALK_HEIGHT + 3.1, z: lz, halfHeight: 3.1, radius: 0.16 });

    if (i < 4) {
      const l = new THREE.PointLight('#ffdca8', 13, 24, 1.7);
      l.position.set(lx, 6.1, lz);
      root.add(l);
      graphics.registerPointLight(l);
    }
  }

  // CC0 road signs along corners
  for (const [rx, rz, rot] of [
    [-9.4, 24, Math.PI * 0.5],
    [9.4, -24, -Math.PI * 0.5],
    [24, -9.4, Math.PI],
  ] as const) {
    placeProp(detailGroup, assets.signNoPark, rx, SIDEWALK_HEIGHT, rz, rot, 1.0);
  }

  const wireMat = new THREE.LineBasicMaterial({ color: '#1b2029', transparent: true, opacity: 0.72 });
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
      wireGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }
  }

  void SIDE_ROAD_INNER;
  void SIDE_ROAD_OUTER;
  void RING_ROAD_INNER;
}

function addBackdropSkyline(root: THREE.Group, mats: MaterialBank, rng: () => number): void {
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
      const h = 28 + rng() * 52;
      const fac = mats.facades[Math.floor(rng() * 3)];
      addBoxMesh(root, w, h, d, x + (rng() - 0.5) * 6, h * 0.5, z + (rng() - 0.5) * 6, fac, false, false);
      // Stepped crown for skyline silhouette variety
      addBoxMesh(
        root,
        w * 0.65,
        h * 0.16,
        d * 0.65,
        x,
        h + h * 0.08,
        z,
        mats.concrete,
        false,
        false,
      );
    }
  }
}
