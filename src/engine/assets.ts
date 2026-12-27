import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface LoadedAssets {
  maleGltf: GLTF;
  femaleGltf: GLTF;
  treeCommon: THREE.Group;
  treeSakura: THREE.Group;
  treeBirch: THREE.Group;
  bush: THREE.Group;
  acUnit: THREE.Group;
  acStacked: THREE.Group;
  antenna: THREE.Group;
  streetlight: THREE.Group;
  trafficLight: THREE.Group;
  signNoPark: THREE.Group;
  skyEquirect: THREE.Texture | null;
  asphaltPbr: PbrTextureSet;
  concretePbr: PbrTextureSet;
  paverPbr: PbrTextureSet;
}

/**
 * Normalize a loaded prop GLB so its bounding box stands flush at y = 0,
 * centered on X/Z, and scaled precisely to targetHeight meters.
 */
function normalizeProp(
  scene: THREE.Group,
  targetHeight: number,
  options?: { castShadow?: boolean; receiveShadow?: boolean; tintLeaf?: string },
): THREE.Group {
  const wrapper = new THREE.Group();
  const root = scene;
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const h = Math.max(size.y, 0.001);
  const s = targetHeight / h;
  root.scale.multiplyScalar(s);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  root.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = options?.castShadow ?? true;
      mesh.receiveShadow = options?.receiveShadow ?? true;

      if (options?.tintLeaf) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = mats.map((m) => {
          const std = (m as THREE.MeshStandardMaterial).clone();
          if (std.name && /green|leaf|foliage/i.test(std.name)) {
            std.color = new THREE.Color(options.tintLeaf);
            std.roughness = 0.72;
          }
          return std;
        });
        mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      }
    }
  });

  wrapper.add(root);
  return wrapper;
}

function configureTex(tex: THREE.Texture, repeatX: number, repeatY: number, isColor: boolean): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

export async function loadGameAssets(onProgress?: (pct: number, label: string) => void): Promise<LoadedAssets> {
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const rgbeLoader = new RGBELoader();

  const tasks: Array<{ weight: number; label: string }> = [];
  let done = 0;
  const totalTasks = 22;

  const tick = (label: string) => {
    done++;
    onProgress?.(Math.min(100, Math.round((done / totalTasks) * 100)), label);
  };
  void tasks;

  const loadGltf = (url: string, label: string): Promise<GLTF> =>
    gltfLoader.loadAsync(url).then((res) => {
      tick(label);
      return res;
    });

  const loadTex = (url: string, rx: number, ry: number, isColor: boolean, label: string): Promise<THREE.Texture> =>
    texLoader.loadAsync(url).then((t) => {
      tick(label);
      return configureTex(t, rx, ry, isColor);
    });

  const loadHdr = (url: string, label: string): Promise<THREE.Texture | null> =>
    rgbeLoader
      .loadAsync(url)
      .then((t) => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        tick(label);
        return t;
      })
      .catch(() => {
        tick(label);
        return null;
      });

  const [
    maleGltf,
    femaleGltf,
    treeCommonGltf,
    treeSakuraGltf,
    treeBirchGltf,
    bushGltf,
    acUnitGltf,
    acStackedGltf,
    antennaGltf,
    streetlightGltf,
    trafficLightGltf,
    signNoParkGltf,
    skyEquirect,
    asphaltDiff,
    asphaltNor,
    asphaltRough,
    concreteDiff,
    concreteNor,
    concreteRough,
    paverDiff,
    paverNor,
    paverRough,
  ] = await Promise.all([
    loadGltf('./models/male.glb', 'Loading Kenji character rig…'),
    loadGltf('./models/female.glb', 'Loading Aoi character rig…'),
    loadGltf('./models/tree_common.glb', 'Loading street trees…'),
    loadGltf('./models/tree_sakura.glb', 'Loading sakura trees…'),
    loadGltf('./models/tree_birch.glb', 'Loading birch trees…'),
    loadGltf('./models/bush.glb', 'Loading plaza shrubs…'),
    loadGltf('./models/ac_unit.glb', 'Loading rooftop details…'),
    loadGltf('./models/ac_stacked.glb', 'Loading AC units…'),
    loadGltf('./models/antenna.glb', 'Loading antennas…'),
    loadGltf('./models/streetlight.glb', 'Loading street lamps…'),
    loadGltf('./models/traffic_light.glb', 'Loading traffic signals…'),
    loadGltf('./models/sign_nopark.glb', 'Loading road signs…'),
    loadHdr('./env/evening_sky.hdr', 'Loading twilight sky HDRI…'),
    loadTex('./textures/asphalt_diff.jpg', 28, 28, true, 'Loading asphalt albedo…'),
    loadTex('./textures/asphalt_nor.jpg', 28, 28, false, 'Loading asphalt normal…'),
    loadTex('./textures/asphalt_rough.jpg', 28, 28, false, 'Loading asphalt roughness…'),
    loadTex('./textures/concrete_diff.jpg', 5, 5, true, 'Loading concrete albedo…'),
    loadTex('./textures/concrete_nor.jpg', 5, 5, false, 'Loading concrete normal…'),
    loadTex('./textures/concrete_rough.jpg', 5, 5, false, 'Loading concrete roughness…'),
    loadTex('./textures/paver_diff.jpg', 6, 6, true, 'Loading plaza pavers…'),
    loadTex('./textures/paver_nor.jpg', 6, 6, false, 'Loading paver normal…'),
    loadTex('./textures/paver_rough.jpg', 6, 6, false, 'Loading paver roughness…'),
  ]);

  return {
    maleGltf,
    femaleGltf,
    treeCommon: normalizeProp(treeCommonGltf.scene, 6.2, { castShadow: true, receiveShadow: true }),
    treeSakura: normalizeProp(treeSakuraGltf.scene, 5.8, {
      castShadow: true,
      receiveShadow: true,
      tintLeaf: '#f2b8c8',
    }),
    treeBirch: normalizeProp(treeBirchGltf.scene, 6.6, { castShadow: true, receiveShadow: true }),
    bush: normalizeProp(bushGltf.scene, 1.1, { castShadow: true, receiveShadow: true }),
    acUnit: normalizeProp(acUnitGltf.scene, 0.9, { castShadow: false, receiveShadow: true }),
    acStacked: normalizeProp(acStackedGltf.scene, 1.9, { castShadow: false, receiveShadow: true }),
    antenna: normalizeProp(antennaGltf.scene, 4.2, { castShadow: false, receiveShadow: false }),
    streetlight: normalizeProp(streetlightGltf.scene, 6.4, { castShadow: true, receiveShadow: false }),
    trafficLight: normalizeProp(trafficLightGltf.scene, 5.8, { castShadow: true, receiveShadow: false }),
    signNoPark: normalizeProp(signNoParkGltf.scene, 2.35, { castShadow: true, receiveShadow: false }),
    skyEquirect,
    asphaltPbr: { map: asphaltDiff, normalMap: asphaltNor, roughnessMap: asphaltRough },
    concretePbr: { map: concreteDiff, normalMap: concreteNor, roughnessMap: concreteRough },
    paverPbr: { map: paverDiff, normalMap: paverNor, roughnessMap: paverRough },
  };
}
