import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { LoadedAssets } from '../engine/assets.ts';
import type { CharacterId } from '../engine/types.ts';

export interface CharacterAnimInput {
  speed: number;
  vy: number;
  grounded: boolean;
  sprinting: boolean;
  turnRate: number;
  landTimer: number;
  dt: number;
}

interface ActiveRig {
  container: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: {
    idle: THREE.AnimationAction | null;
    walk: THREE.AnimationAction | null;
    run: THREE.AnimationAction | null;
    jump: THREE.AnimationAction | null;
  };
  activeClip: 'idle' | 'walk' | 'run' | 'jump';
  shadowDisc: THREE.Mesh;
}

function pickClip(
  clips: THREE.AnimationClip[],
  patterns: RegExp[],
): THREE.AnimationClip | null {
  for (const re of patterns) {
    const found = clips.find((c) => re.test(c.name));
    if (found) return found;
  }
  return null;
}

function buildGlbRig(id: CharacterId, assets: LoadedAssets): ActiveRig {
  const isFemale = id === 'female';
  const gltf = isFemale ? assets.femaleGltf : assets.maleGltf;
  const targetHeight = isFemale ? 1.72 : 1.79;

  const container = new THREE.Group();

  // Soft contact shadow disc (reads crisp on Low preset too)
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({
      color: '#06080d',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  container.add(shadowDisc);

  const cloned = cloneSkinned(gltf.scene) as THREE.Group;
  cloned.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(cloned);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const scale = targetHeight / Math.max(rawSize.y, 0.001);
  cloned.scale.setScalar(scale);
  cloned.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(cloned);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  cloned.position.set(-center.x, -scaledBox.min.y, -center.z);

  // Subtle Tokyo streetwear material polish so both characters read sharply against dusk streets
  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const polished = mats.map((m) => {
        const std = (m as THREE.MeshStandardMaterial).clone();
        const name = std.name || '';
        if (/shirt/i.test(name)) {
          std.color = new THREE.Color(isFemale ? '#d94d3b' : '#356058');
          std.roughness = 0.65;
        } else if (/pants/i.test(name)) {
          std.color = new THREE.Color(isFemale ? '#242936' : '#232c3d');
          std.roughness = 0.78;
        } else if (/belt/i.test(name)) {
          std.color = new THREE.Color('#1c1f26');
          std.roughness = 0.45;
        } else if (/hair/i.test(name)) {
          std.color = new THREE.Color(isFemale ? '#2b1e1c' : '#1b1d24');
          std.roughness = 0.68;
        } else if (/skin/i.test(name)) {
          std.color = new THREE.Color(isFemale ? '#efc8ae' : '#e6bc9d');
          std.roughness = 0.58;
        } else {
          std.roughness = Math.min(std.roughness ?? 0.7, 0.75);
        }
        std.metalness = Math.min(std.metalness ?? 0.05, 0.12);
        return std;
      });
      mesh.material = Array.isArray(mesh.material) ? polished : polished[0];
    }
  });

  container.add(cloned);

  const mixer = new THREE.AnimationMixer(cloned);
  const clips = gltf.animations || [];

  const idleClip = pickClip(clips, [/^idle$/i, /idle/i]);
  const walkClip = pickClip(clips, [/^walk$/i, /walk/i]);
  const runClip = pickClip(clips, [/^run$/i, /sprint/i, /run/i]);
  const jumpClip = pickClip(clips, [/^jump$/i, /jump/i]);

  const toAction = (clip: THREE.AnimationClip | null, once = false): THREE.AnimationAction | null => {
    if (!clip) return null;
    const action = mixer.clipAction(clip);
    action.enabled = true;
    if (once) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    return action;
  };

  const idle = toAction(idleClip);
  const walk = toAction(walkClip);
  const run = toAction(runClip);
  const jump = toAction(jumpClip, true);

  if (idle) {
    idle.reset().play();
  }

  return {
    container,
    mixer,
    actions: { idle, walk, run, jump },
    activeClip: 'idle',
    shadowDisc,
  };
}

export class CharacterModel {
  readonly group = new THREE.Group();
  private assets: LoadedAssets;
  private rig: ActiveRig;
  private characterId: CharacterId;
  private currentBank = 0;

  constructor(initialId: CharacterId, assets: LoadedAssets) {
    this.assets = assets;
    this.characterId = initialId;
    this.rig = buildGlbRig(initialId, assets);
    this.group.add(this.rig.container);
  }

  setCharacter(id: CharacterId): void {
    if (id === this.characterId) return;
    this.rig.mixer.stopAllAction();
    this.group.remove(this.rig.container);
    this.characterId = id;
    this.rig = buildGlbRig(id, this.assets);
    this.group.add(this.rig.container);
  }

  get id(): CharacterId {
    return this.characterId;
  }

  private switchAction(target: ActiveRig['activeClip'], fade = 0.18): void {
    if (this.rig.activeClip === target) return;
    const prev = this.rig.actions[this.rig.activeClip];
    const next = this.rig.actions[target];
    if (!next) return;

    next.reset();
    next.setEffectiveWeight(1.0);
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, false);
    }
    this.rig.activeClip = target;
  }

  update(anim: CharacterAnimInput): void {
    const dt = Math.min(anim.dt, 0.05);

    // Choose state from physics ground/speed telemetry
    if (!anim.grounded && this.rig.actions.jump) {
      this.switchAction('jump', 0.12);
    } else if (anim.speed > 4.9 || (anim.sprinting && anim.speed > 3.2)) {
      this.switchAction('run', 0.18);
      if (this.rig.actions.run) {
        this.rig.actions.run.timeScale = THREE.MathUtils.clamp(anim.speed / 7.2, 0.85, 1.35);
      }
    } else if (anim.speed > 0.35) {
      this.switchAction('walk', 0.18);
      if (this.rig.actions.walk) {
        this.rig.actions.walk.timeScale = THREE.MathUtils.clamp(anim.speed / 3.8, 0.65, 1.45);
      }
    } else {
      this.switchAction('idle', 0.22);
    }

    // Subtle turn banking & landing squash
    const targetBank = THREE.MathUtils.clamp(-anim.turnRate * 0.032, -0.09, 0.09);
    this.currentBank = THREE.MathUtils.lerp(this.currentBank, targetBank, 1 - Math.exp(-10 * dt));
    const landDip = anim.landTimer > 0 ? Math.sin((anim.landTimer / 0.18) * Math.PI) * 0.06 : 0;
    this.rig.container.rotation.z = this.currentBank;
    this.rig.container.scale.set(1 + landDip * 0.4, 1 - landDip, 1 + landDip * 0.4);

    // Soften contact shadow slightly in midair
    const sMat = this.rig.shadowDisc.material as THREE.MeshBasicMaterial;
    sMat.opacity = anim.grounded ? 0.36 : 0.16;
    const sScale = anim.grounded ? 1.0 : 0.72;
    this.rig.shadowDisc.scale.set(sScale, sScale, 1);

    this.rig.mixer.update(dt);
  }
}
