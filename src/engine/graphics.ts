import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GraphicsPreset, GraphicsQuality } from './types.ts';

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  low: {
    quality: 'low',
    label: 'Low',
    maxPixelRatio: 1.0,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    softShadows: false,
    fogNear: 55,
    fogFar: 185,
    useBloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.2,
    bloomRadius: 0.2,
    enablePointLights: false,
    pointLightLimit: 0,
    enableOverheadWires: false,
    enableDetailProps: false,
    useHdriEnv: false,
    wetAsphaltSheen: 0.0,
    exposure: 1.12,
  },
  medium: {
    quality: 'medium',
    label: 'Medium',
    maxPixelRatio: 1.4,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    softShadows: true,
    fogNear: 78,
    fogFar: 245,
    useBloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.0,
    bloomRadius: 0.3,
    enablePointLights: true,
    pointLightLimit: 8,
    enableOverheadWires: true,
    enableDetailProps: true,
    useHdriEnv: true,
    wetAsphaltSheen: 0.38,
    exposure: 1.08,
  },
  high: {
    quality: 'high',
    label: 'High',
    maxPixelRatio: 1.85,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    softShadows: true,
    fogNear: 94,
    fogFar: 320,
    useBloom: true,
    bloomStrength: 0.22,
    bloomThreshold: 0.96,
    bloomRadius: 0.38,
    enablePointLights: true,
    pointLightLimit: 16,
    enableOverheadWires: true,
    enableDetailProps: true,
    useHdriEnv: true,
    wetAsphaltSheen: 0.68,
    exposure: 1.04,
  },
};

export interface SkyLightingRig {
  hemiLight: THREE.HemisphereLight;
  sunLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  fog: THREE.FogExp2;
}

export function detectDefaultQuality(): GraphicsQuality {
  const isTouch =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1);
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  if (cores <= 2) return 'low';
  if (isTouch) return 'medium';
  return 'medium';
}

export class GraphicsEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly lighting: SkyLightingRig;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private currentPreset: GraphicsPreset;
  private pointLights: THREE.PointLight[] = [];
  private detailGroups: THREE.Object3D[] = [];
  private wireGroups: THREE.Object3D[] = [];
  private roadMaterials: THREE.MeshStandardMaterial[] = [];

  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private skyDome: THREE.Mesh;
  private skyEquirect: THREE.Texture | null = null;

  constructor(canvas: HTMLCanvasElement, initialQuality: GraphicsQuality) {
    this.currentPreset = GRAPHICS_PRESETS[initialQuality];

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = this.currentPreset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1d2a44');
    // Subtle atmospheric dusk aerial perspective so towers recede naturally
    const fog = new THREE.FogExp2('#26324c', 0.0052);
    this.scene.fog = fog;

    this.camera = new THREE.PerspectiveCamera(
      56,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.15,
      520,
    );

    // Rich golden-to-blue twilight key light + cool sky fill for crisp realistic contrast
    const hemiLight = new THREE.HemisphereLight('#8cb2e6', '#382e40', 0.88);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#ffb67a', 1.75);
    sunLight.position.set(64, 72, 48);
    sunLight.castShadow = this.currentPreset.shadows;
    sunLight.shadow.mapSize.set(
      this.currentPreset.shadowMapSize,
      this.currentPreset.shadowMapSize,
    );
    sunLight.shadow.camera.near = 12;
    sunLight.shadow.camera.far = 250;
    const d = 88;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.00045;
    sunLight.shadow.normalBias = 0.032;
    sunLight.shadow.radius = 3.2; // soft realistic penumbra
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);

    // Cool sky back-rim light separating characters and rooflines from background towers
    const rimLight = new THREE.DirectionalLight('#7cb2f0', 0.72);
    rimLight.position.set(-72, 44, -56);
    this.scene.add(rimLight);

    this.lighting = { hemiLight, sunLight, rimLight, fog };

    // Fallback twilight dome (used on Low preset or while HDRI isn't loaded)
    this.skyDome = this.createTwilightSkyDome();
    this.scene.add(this.skyDome);

    this.initComposer();
    this.applyPreset(initialQuality);
  }

  /** Attach loaded Poly Haven CC0 HDRI for real sky background and PBR glass/asphalt reflections */
  setEnvironmentHdri(equirect: THREE.Texture | null): void {
    if (!equirect) return;
    this.skyEquirect = equirect;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = this.pmremGenerator.fromEquirectangular(equirect);
    this.syncEnvironmentMode();
  }

  private syncEnvironmentMode(): void {
    const useHdr = this.currentPreset.useHdriEnv && this.envRenderTarget && this.skyEquirect;
    if (useHdr) {
      this.scene.environment = this.envRenderTarget!.texture;
      this.scene.environmentIntensity = 0.46;
      this.scene.background = this.skyEquirect;
      this.scene.backgroundIntensity = 0.48;
      this.scene.backgroundBlurriness = 0.025;
      this.skyDome.visible = false;
    } else {
      this.scene.environment = null;
      this.scene.background = new THREE.Color('#1d2a44');
      this.skyDome.visible = true;
    }
  }

  private createTwilightSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(420, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#162647') },
        midColor: { value: new THREE.Color('#2f4a78') },
        horizonColor: { value: new THREE.Color('#7a586b') },
        glowColor: { value: new THREE.Color('#e08a67') },
        sunDir: { value: new THREE.Vector3(0.58, 0.16, 0.8).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 glowColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(vWorldPos.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
          col = mix(col, topColor, smoothstep(0.24, 0.9, h));
          float sunDot = max(dot(normalize(vWorldPos), sunDir), 0.0);
          float band = pow(1.0 - h, 4.2) * (0.3 + 0.7 * pow(sunDot, 3.0));
          col += glowColor * band * 0.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    return new THREE.Mesh(geo, mat);
  }

  private initComposer(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      this.currentPreset.bloomStrength,
      this.currentPreset.bloomRadius,
      this.currentPreset.bloomThreshold,
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
  }

  registerPointLight(light: THREE.PointLight): void {
    this.pointLights.push(light);
    this.syncPointLightVisibility();
  }

  registerDetailGroup(obj: THREE.Object3D): void {
    this.detailGroups.push(obj);
    obj.visible = this.currentPreset.enableDetailProps;
  }

  registerWireGroup(obj: THREE.Object3D): void {
    this.wireGroups.push(obj);
    obj.visible = this.currentPreset.enableOverheadWires;
  }

  registerRoadMaterial(mat: THREE.MeshStandardMaterial): void {
    this.roadMaterials.push(mat);
    this.syncRoadSheen();
  }

  private syncPointLightVisibility(): void {
    const max = this.currentPreset.enablePointLights ? this.currentPreset.pointLightLimit : 0;
    for (let i = 0; i < this.pointLights.length; i++) {
      this.pointLights[i].visible = i < max;
    }
  }

  private syncRoadSheen(): void {
    const sheen = this.currentPreset.wetAsphaltSheen;
    for (const mat of this.roadMaterials) {
      mat.roughness = THREE.MathUtils.lerp(0.92, 0.36, sheen);
      mat.metalness = THREE.MathUtils.lerp(0.03, 0.2, sheen);
      mat.needsUpdate = true;
    }
  }

  get preset(): GraphicsPreset {
    return this.currentPreset;
  }

  applyPreset(quality: GraphicsQuality): void {
    this.currentPreset = GRAPHICS_PRESETS[quality];
    const p = this.currentPreset;

    const dpr = Math.min(window.devicePixelRatio || 1, p.maxPixelRatio);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMappingExposure = p.exposure;

    this.renderer.shadowMap.enabled = p.shadows;
    this.renderer.shadowMap.type = p.softShadows
      ? THREE.PCFSoftShadowMap
      : THREE.PCFShadowMap;

    const sun = this.lighting.sunLight;
    sun.castShadow = p.shadows;
    if (sun.shadow.mapSize.x !== p.shadowMapSize || sun.shadow.mapSize.y !== p.shadowMapSize) {
      sun.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    this.renderer.shadowMap.needsUpdate = true;

    this.lighting.fog.density =
      quality === 'low' ? 0.0085 : quality === 'medium' ? 0.0056 : 0.0042;
    this.camera.far = p.fogFar + 200;
    this.camera.updateProjectionMatrix();

    if (this.bloomPass) {
      this.bloomPass.enabled = p.useBloom;
      this.bloomPass.strength = p.bloomStrength;
      this.bloomPass.radius = p.bloomRadius;
      this.bloomPass.threshold = p.bloomThreshold;
    }
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    }

    this.syncEnvironmentMode();
    this.syncPointLightVisibility();
    for (const g of this.detailGroups) {
      g.visible = p.enableDetailProps;
    }
    for (const g of this.wireGroups) {
      g.visible = p.enableOverheadWires;
    }
    this.syncRoadSheen();
  }

  /** Keep shadow frustum anchored around the player/camera focus for crisp soft shadows everywhere */
  updateShadowFocus(x: number, z: number): void {
    if (!this.currentPreset.shadows) return;
    const sun = this.lighting.sunLight;
    const snap = 4;
    const fx = Math.round(x / snap) * snap;
    const fz = Math.round(z / snap) * snap;
    sun.target.position.set(fx, 0, fz);
    sun.position.set(fx + 54, 68, fz + 42);
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.currentPreset.maxPixelRatio);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);

    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
  }

  render(): void {
    if (this.currentPreset.useBloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.envRenderTarget?.dispose();
    this.pmremGenerator.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
