import * as THREE from 'three';
import type { CharacterId } from '../engine/types.ts';

interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
  hairTail: THREE.Object3D | null;
  shadowDisc: THREE.Mesh;
}

export interface CharacterAnimInput {
  speed: number; // horizontal speed in m/s
  vy: number; // vertical velocity
  grounded: boolean;
  sprinting: boolean;
  turnRate: number; // rad/s for banking
  landTimer: number; // >0 briefly after landing
  dt: number;
}

function makeCapsuleLimb(
  rTop: number,
  rBot: number,
  len: number,
  mat: THREE.Material,
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildCharacterRig(id: CharacterId): CharacterRig {
  const isFemale = id === 'female';
  const root = new THREE.Group();

  // Contact shadow disc so grounding reads crisp even on Low graphics preset
  const shadowGeo = new THREE.CircleGeometry(0.42, 20);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#07090e',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Curated Tokyo streetwear palettes (no neon-purple clichés)
  const skinMat = new THREE.MeshStandardMaterial({
    color: isFemale ? '#f1ccb3' : '#e8be9e',
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: isFemale ? '#231b18' : '#1b1d22',
    roughness: 0.72,
    metalness: 0.08,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: isFemale ? '#323e54' : '#3a5248',
    roughness: 0.54,
    metalness: 0.08,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: '#ecebe6',
    roughness: 0.82,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isFemale ? '#e04f3a' : '#e09a2b',
    roughness: 0.45,
    metalness: 0.14,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isFemale ? '#1f2229' : '#222b3d',
    roughness: 0.82,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isFemale ? '#e8e5df' : '#d8dbe0',
    roughness: 0.58,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#1b1d22',
    roughness: 0.9,
  });
  const bagMat = new THREE.MeshStandardMaterial({
    color: isFemale ? '#191b20' : '#30343d',
    roughness: 0.7,
  });

  const hipHeight = isFemale ? 0.91 : 0.94;
  const shoulderW = isFemale ? 0.19 : 0.225;
  const hipW = isFemale ? 0.105 : 0.105;
  const torsoW = isFemale ? 0.28 : 0.34;
  const thighLen = isFemale ? 0.42 : 0.44;
  const shinLen = isFemale ? 0.4 : 0.42;

  const hips = new THREE.Group();
  hips.position.y = hipHeight;
  root.add(hips);

  // Pelvis / belt band
  const pelvis = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.26 : 0.29, 0.14, isFemale ? 0.175 : 0.18),
    pantsMat,
  );
  pelvis.castShadow = true;
  hips.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.27 : 0.3, 0.036, isFemale ? 0.185 : 0.19),
    bagMat,
  );
  belt.position.y = 0.055;
  hips.add(belt);

  const spine = new THREE.Group();
  spine.position.y = 0.07;
  hips.add(spine);

  // Torso inner shirt + outer jacket silhouette
  const torsoH = isFemale ? 0.46 : 0.49;
  const innerTorso = new THREE.Mesh(
    new THREE.BoxGeometry(torsoW * 0.88, torsoH, isFemale ? 0.16 : 0.175),
    innerMat,
  );
  innerTorso.position.y = torsoH * 0.5;
  innerTorso.castShadow = true;
  spine.add(innerTorso);

  // Jacket sides & back (cropped bomber for Aoi, structured field jacket for Kenji)
  const jacketH = isFemale ? 0.4 : 0.52;
  const jacketY = isFemale ? torsoH * 0.54 : torsoH * 0.46;
  const jacketBack = new THREE.Mesh(
    new THREE.BoxGeometry(torsoW + 0.02, jacketH, isFemale ? 0.185 : 0.2),
    jacketMat,
  );
  jacketBack.position.set(0, jacketY, -0.014);
  jacketBack.castShadow = true;
  spine.add(jacketBack);

  // Subtle open front lapels / zipper accent strip
  for (const s of [-1, 1]) {
    const frontPanel = new THREE.Mesh(
      new THREE.BoxGeometry(torsoW * 0.36, jacketH, 0.045),
      jacketMat,
    );
    frontPanel.position.set(s * torsoW * 0.33, jacketY, isFemale ? 0.072 : 0.08);
    spine.add(frontPanel);
  }
  const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.022, jacketH * 0.9, 0.02), accentMat);
  zipLine.position.set(0.05, jacketY, isFemale ? 0.086 : 0.095);
  spine.add(zipLine);

  // Jacket collar
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.115, 0.065, 12),
    jacketMat,
  );
  collar.position.set(0, torsoH + 0.02, -0.005);
  spine.add(collar);

  // Bag (crossbody satchel for Aoi, compact urban backpack for Kenji)
  if (isFemale) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.48, 0.21), accentMat);
    strap.position.set(0.0, 0.24, 0.0);
    strap.rotation.z = 0.56;
    spine.add(strap);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.075), bagMat);
    bag.position.set(-0.15, 0.03, 0.03);
    bag.castShadow = true;
    spine.add(bag);
  } else {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.11), bagMat);
    pack.position.set(0, 0.27, -0.14);
    pack.castShadow = true;
    spine.add(pack);
    const packAccent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.02), accentMat);
    packAccent.position.set(0, 0.37, -0.195);
    spine.add(packAccent);
  }

  // Head & Neck
  const head = new THREE.Group();
  head.position.set(0, torsoH + 0.08, 0);
  spine.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.09, 10), skinMat);
  neck.position.y = -0.01;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.11 : 0.116, 16, 14), skinMat);
  skull.scale.set(0.92, 1.06, 0.98);
  skull.position.set(0, 0.125, 0.006);
  skull.castShadow = true;
  head.add(skull);

  // Subtle dark eyes + nose hint facing +Z forward
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.25 });
  for (const sx of [-0.034, 0.034]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
    eye.position.set(sx, 0.132, 0.104);
    head.add(eye);
  }

  // Sculpted Hair Cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(isFemale ? 0.118 : 0.122, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hairCap.scale.set(0.96, 1.05, 1.03);
  hairCap.position.set(0, 0.138, -0.008);
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  head.add(hairCap);

  // Bangs framing forehead
  const bangs = new THREE.Mesh(new THREE.BoxGeometry(isFemale ? 0.17 : 0.18, 0.05, 0.055), hairMat);
  bangs.position.set(0, 0.195, 0.09);
  bangs.rotation.x = 0.2;
  head.add(bangs);

  let hairTail: THREE.Object3D | null = null;
  if (isFemale) {
    // Sleek animated ponytail + side locks
    for (const s of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.065), hairMat);
      lock.position.set(s * 0.088, 0.095, 0.028);
      head.add(lock);
    }
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.14, -0.108);
    const tailBand = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.028, 8), accentMat);
    tailBand.rotation.x = Math.PI * 0.4;
    tailPivot.add(tailBand);
    const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 9), hairMat);
    tailMesh.position.set(0, -0.12, -0.045);
    tailMesh.rotation.x = 0.35;
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);
    head.add(tailPivot);
    hairTail = tailPivot;
  } else {
    // Layered short back hair fade
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.11, 0.08), hairMat);
    backHair.position.set(0, 0.115, -0.085);
    head.add(backHair);
  }

  // Arms
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * shoulderW, torsoH - 0.045, 0);
    const upperLen = 0.26;
    const lowerLen = 0.25;

    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), jacketMat);
    shoulderBall.position.set(-side * 0.008, 0.005, 0);
    arm.add(shoulderBall);

    const upper = makeCapsuleLimb(0.056, 0.047, upperLen, jacketMat);
    upper.position.y = -upperLen * 0.5;
    arm.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -upperLen;
    arm.add(forearm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.043, 8, 8), jacketMat);
    forearm.add(elbow);

    const lower = makeCapsuleLimb(0.043, 0.036, lowerLen, jacketMat);
    lower.position.y = -lowerLen * 0.5;
    forearm.add(lower);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 9, 8), skinMat);
    hand.position.y = -lowerLen - 0.02;
    hand.scale.set(0.85, 1.08, 0.72);
    forearm.add(hand);

    spine.add(arm);
    return { arm, forearm };
  };

  const leftA = makeArm(-1);
  const rightA = makeArm(1);

  // Legs + Sneakers
  const makeLeg = (side: -1 | 1) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * hipW, -0.04, 0);

    const thighMesh = makeCapsuleLimb(isFemale ? 0.074 : 0.078, 0.058, thighLen, pantsMat);
    thighMesh.position.y = -thighLen * 0.5;
    thigh.add(thighMesh);

    const shin = new THREE.Group();
    shin.position.y = -thighLen;
    thigh.add(shin);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), pantsMat);
    shin.add(knee);

    const shinMesh = makeCapsuleLimb(0.055, 0.044, shinLen, pantsMat);
    shinMesh.position.y = -shinLen * 0.5;
    shin.add(shinMesh);

    const foot = new THREE.Group();
    foot.position.y = -shinLen - 0.02;
    shin.add(foot);

    const upperShoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.215), shoeMat);
    upperShoe.position.set(0, -0.02, 0.045);
    upperShoe.castShadow = true;
    foot.add(upperShoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.028, 0.225), soleMat);
    sole.position.set(0, -0.06, 0.045);
    foot.add(sole);

    hips.add(thigh);
    return { thigh, shin, foot };
  };

  const leftL = makeLeg(-1);
  const rightL = makeLeg(1);

  return {
    root,
    hips,
    spine,
    head,
    leftArm: leftA.arm,
    leftForearm: leftA.forearm,
    rightArm: rightA.arm,
    rightForearm: rightA.forearm,
    leftThigh: leftL.thigh,
    leftShin: leftL.shin,
    leftFoot: leftL.foot,
    rightThigh: rightL.thigh,
    rightShin: rightL.shin,
    rightFoot: rightL.foot,
    hairTail,
    shadowDisc,
  };
}

export class CharacterModel {
  readonly group = new THREE.Group();
  private rig: CharacterRig;
  private characterId: CharacterId;
  private baseHipY: number;

  private phase = 0;
  private idleTime = 0;
  private locoBlend = 0;
  private sprintBlend = 0;
  private airBlend = 0;
  private currentLean = 0;
  private currentBank = 0;

  constructor(initialId: CharacterId) {
    this.characterId = initialId;
    this.rig = buildCharacterRig(initialId);
    this.baseHipY = this.rig.hips.position.y;
    this.group.add(this.rig.root);
  }

  setCharacter(id: CharacterId): void {
    if (id === this.characterId) return;
    this.group.remove(this.rig.root);
    this.characterId = id;
    this.rig = buildCharacterRig(id);
    this.baseHipY = this.rig.hips.position.y;
    this.group.add(this.rig.root);
  }

  get id(): CharacterId {
    return this.characterId;
  }

  update(anim: CharacterAnimInput): void {
    const dt = Math.min(anim.dt, 0.05);
    this.idleTime += dt;

    const targetLoco = THREE.MathUtils.clamp(anim.speed / 4.2, 0, 1);
    const targetSprint = anim.sprinting && anim.speed > 4.6 ? THREE.MathUtils.clamp((anim.speed - 4.0) / 3.6, 0, 1) : 0;
    const targetAir = anim.grounded ? 0 : 1;

    this.locoBlend = THREE.MathUtils.lerp(this.locoBlend, targetLoco, 1 - Math.exp(-12 * dt));
    this.sprintBlend = THREE.MathUtils.lerp(this.sprintBlend, targetSprint, 1 - Math.exp(-10 * dt));
    this.airBlend = THREE.MathUtils.lerp(this.airBlend, targetAir, 1 - Math.exp(-14 * dt));

    // Stride frequency scales with actual ground speed so feet feel planted (no skating!)
    const strideFreq = THREE.MathUtils.lerp(0.0, 2.25, this.locoBlend) + this.sprintBlend * 0.7;
    this.phase += anim.speed * strideFreq * dt * 1.15;

    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);

    // Idle breathing
    const breath = Math.sin(this.idleTime * 2.1);

    // Hip bob + landing squash recovery
    const walkBob = Math.abs(Math.sin(this.phase)) * (0.045 + this.sprintBlend * 0.045) * this.locoBlend;
    const landDip = anim.landTimer > 0 ? Math.sin((anim.landTimer / 0.18) * Math.PI) * 0.14 : 0;
    this.rig.hips.position.y =
      this.baseHipY + (breath * 0.008 * (1 - this.locoBlend)) + walkBob * (1 - this.airBlend) - landDip;

    // Subtle lateral weight shift & torso twist
    this.rig.hips.rotation.y = s * (0.07 + this.sprintBlend * 0.06) * this.locoBlend;
    this.rig.hips.rotation.z = c * 0.025 * this.locoBlend;

    // Forward lean during walk/run + turn banking
    const targetLean = (0.05 * this.locoBlend + 0.14 * this.sprintBlend) * (1 - this.airBlend) + landDip * 0.9;
    this.currentLean = THREE.MathUtils.lerp(this.currentLean, targetLean, 1 - Math.exp(-10 * dt));
    const targetBank = THREE.MathUtils.clamp(-anim.turnRate * 0.05 * this.locoBlend, -0.14, 0.14);
    this.currentBank = THREE.MathUtils.lerp(this.currentBank, targetBank, 1 - Math.exp(-10 * dt));

    this.rig.spine.rotation.x = this.currentLean + breath * 0.015 * (1 - this.locoBlend);
    this.rig.spine.rotation.y = -s * (0.11 + this.sprintBlend * 0.09) * this.locoBlend;
    this.rig.spine.rotation.z = this.currentBank;

    // Subtle head stabilization & gentle idle glance
    this.rig.head.rotation.x = -this.currentLean * 0.55 + Math.sin(this.idleTime * 1.1) * 0.02 * (1 - this.locoBlend);
    this.rig.head.rotation.y = Math.sin(this.idleTime * 0.55) * 0.06 * (1 - this.locoBlend);

    // Legs (ground stride blended with airborne tuck/extension)
    const legAmp = (0.58 + this.sprintBlend * 0.38) * this.locoBlend;
    const gLeftThigh = -s * legAmp;
    const gRightThigh = s * legAmp;
    const gLeftShin = Math.max(0, c * (0.55 + this.sprintBlend * 0.62) + 0.1 * this.locoBlend) * this.locoBlend;
    const gRightShin = Math.max(0, -c * (0.55 + this.sprintBlend * 0.62) + 0.1 * this.locoBlend) * this.locoBlend;

    // Jump pose based on vertical velocity (rising tuck vs falling anticipation)
    const rise = THREE.MathUtils.clamp(anim.vy / 8.0, -1, 1);
    const aLeftThigh = rise > 0 ? -0.45 : -0.15;
    const aRightThigh = rise > 0 ? 0.25 : 0.05;
    const aLeftShin = rise > 0 ? 0.65 : 0.22;
    const aRightShin = rise > 0 ? 0.25 : 0.18;

    this.rig.leftThigh.rotation.x = THREE.MathUtils.lerp(gLeftThigh, aLeftThigh, this.airBlend) - landDip * 1.2;
    this.rig.rightThigh.rotation.x = THREE.MathUtils.lerp(gRightThigh, aRightThigh, this.airBlend) - landDip * 1.2;
    this.rig.leftShin.rotation.x = THREE.MathUtils.lerp(gLeftShin, aLeftShin, this.airBlend) + landDip * 2.1;
    this.rig.rightShin.rotation.x = THREE.MathUtils.lerp(gRightShin, aRightShin, this.airBlend) + landDip * 2.1;
    this.rig.leftFoot.rotation.x = -this.rig.leftThigh.rotation.x * 0.35 - this.rig.leftShin.rotation.x * 0.45;
    this.rig.rightFoot.rotation.x = -this.rig.rightThigh.rotation.x * 0.35 - this.rig.rightShin.rotation.x * 0.45;

    // Arms (natural counter-swing & bent elbows while sprinting)
    const armAmp = (0.48 + this.sprintBlend * 0.42) * this.locoBlend;
    const gLeftArmX = s * armAmp;
    const gRightArmX = -s * armAmp;
    const gElbow = (-0.22 - this.sprintBlend * 0.85) * this.locoBlend - 0.1;

    this.rig.leftArm.rotation.x = THREE.MathUtils.lerp(gLeftArmX, -0.55, this.airBlend);
    this.rig.rightArm.rotation.x = THREE.MathUtils.lerp(gRightArmX, -0.35, this.airBlend);
    this.rig.leftArm.rotation.z = THREE.MathUtils.lerp(-0.08 - breath * 0.015, -0.32, this.airBlend);
    this.rig.rightArm.rotation.z = THREE.MathUtils.lerp(0.08 + breath * 0.015, 0.32, this.airBlend);
    this.rig.leftForearm.rotation.x = THREE.MathUtils.lerp(gElbow, -0.65, this.airBlend);
    this.rig.rightForearm.rotation.x = THREE.MathUtils.lerp(gElbow, -0.65, this.airBlend);

    // Secondary ponytail sway
    if (this.rig.hairTail) {
      this.rig.hairTail.rotation.x =
        0.12 + this.locoBlend * 0.35 + this.sprintBlend * 0.4 + Math.abs(s) * 0.12 * this.locoBlend + this.airBlend * 0.25;
      this.rig.hairTail.rotation.z = c * 0.14 * this.locoBlend + this.currentBank * 1.4;
    }

    // Contact shadow softens subtly when airborne
    const sMat = this.rig.shadowDisc.material as THREE.MeshBasicMaterial;
    sMat.opacity = anim.grounded ? 0.34 : 0.14;
    const sScale = anim.grounded ? 1.0 : 0.72;
    this.rig.shadowDisc.scale.set(sScale, sScale, 1);
  }
}
