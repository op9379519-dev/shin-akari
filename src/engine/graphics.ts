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
    fogNear: 48,
    fogFar: 175,
    useBloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.2,
    bloomRadius: 0.2,
    enablePointLights: false,
    pointLightLimit: 0,
    enableOverheadWires: false,
    enableDetailProps: false,
    wetAsphaltSheen: 0.0,
    exposure: 1.18,
  },
  medium: {
    quality: 'medium',
    label: 'Medium',
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    softShadows: false,
    fogNear: 68,
    fogFar: 235,
    useBloom: false,
    bloomStrength: 0,
    bloomThreshold: 1.0,
    bloomRadius: 0.3,
    enablePointLights: true,
    pointLightLimit: 8,
    enableOverheadWires: true,
    enableDetailProps: true,
    wetAsphaltSheen: 0.35,
    exposure: 1.15,
  },
  high: {
    quality: 'high',
    label: 'High',
    maxPixelRatio: 2.0,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    softShadows: true,
    fogNear: 82,
    fogFar: 295,
    useBloom: true,
    bloomStrength: 0.28,
    bloomThreshold: 0.92,
    bloomRadius: 0.42,
    enablePointLights: true,
    pointLightLimit: 18,
    enableOverheadWires: true,
    enableDetailProps: true,
    wetAsphaltSheen: 0.72,
    exposure: 1.1,
  },
};

export interface SkyLightingRig {
  hemiLight: THREE.HemisphereLight;
  sunLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  fog: THREE.Fog;
}

export function detectDefaultQuality(): GraphicsQuality {
  const isTouch =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1);
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  if (isTouch && cores <= 6) return 'medium';
  if (cores <= 2) return 'low';
  return 'high';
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
    this.renderer.shadowMap.type = this.currentPreset.softShadows
      ? THREE.PCFSoftShadowMap
      : THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    // Blue-hour Tokyo twilight sky tint with rich horizon glow
    this.scene.background = new THREE.Color('#192238');

    const fog = new THREE.Fog('#1f2842', this.currentPreset.fogNear, this.currentPreset.fogFar);
    this.scene.fog = fog;

    this.camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.15,
      460,
    );

    // Rich blue-hour atmosphere so architecture, street poles, and neon signage all read vividly
    const hemiLight = new THREE.HemisphereLight('#8fb5ea', '#453a4d', 1.15);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#ffc08c', 1.55);
    sunLight.position.set(58, 76, 44);
    sunLight.castShadow = this.currentPreset.shadows;
    sunLight.shadow.mapSize.set(
      this.currentPreset.shadowMapSize,
      this.currentPreset.shadowMapSize,
    );
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    const d = 96;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.035;
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);

    // Cool twilight sky rim light from opposite side for crisp character & building silhouettes
    const rimLight = new THREE.DirectionalLight('#7eafe8', 0.85);
    rimLight.position.set(-70, 42, -55);
    this.scene.add(rimLight);

    this.lighting = { hemiLight, sunLight, rimLight, fog };

    // Subtle procedural sky dome with horizon sunset band
    this.scene.add(this.createTwilightSkyDome());

    // Build composer once; toggle its use based on preset
    this.initComposer();
    this.applyPreset(initialQuality);
  }

  private createTwilightSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(390, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#13203b') },
        midColor: { value: new THREE.Color('#273b66') },
        horizonColor: { value: new THREE.Color('#5a435d') },
        glowColor: { value: new THREE.Color('#c87662') },
        sunDir: { value: new THREE.Vector3(0.55, 0.14, 0.82).normalize() },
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
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.22, 0.88, h));
          float sunDot = max(dot(normalize(vWorldPos), sunDir), 0.0);
          float band = pow(1.0 - h, 5.0) * (0.28 + 0.72 * pow(sunDot, 3.0));
          col += glowColor * band * 0.55;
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
      // Wet city tarmac sheen on High/Medium vs matte on Low
      mat.roughness = THREE.MathUtils.lerp(0.88, 0.34, sheen);
      mat.metalness = THREE.MathUtils.lerp(0.04, 0.24, sheen);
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

    this.lighting.fog.near = p.fogNear;
    this.lighting.fog.far = p.fogFar;
    this.camera.far = p.fogFar + 180;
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

    this.syncPointLightVisibility();
    for (const g of this.detailGroups) {
      g.visible = p.enableDetailProps;
    }
    for (const g of this.wireGroups) {
      g.visible = p.enableOverheadWires;
    }
    this.syncRoadSheen();
  }

  /** Keep shadow frustum anchored around the player for crisp shadows everywhere */
  updateShadowFocus(x: number, z: number): void {
    if (!this.currentPreset.shadows) return;
    const sun = this.lighting.sunLight;
    const snap = 4; // snap to texel-friendly grid to eliminate shadow swimming
    const fx = Math.round(x / snap) * snap;
    const fz = Math.round(z / snap) * snap;
    sun.target.position.set(fx, 0, fz);
    sun.position.set(fx + 52, 74, fz + 40);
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
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
