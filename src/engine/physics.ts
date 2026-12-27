import RAPIER from '@dimforge/rapier3d-compat';

export interface BoxColliderSpec {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  rotY?: number;
  rotX?: number;
}

export interface CylinderColliderSpec {
  x: number;
  y: number;
  z: number;
  halfHeight: number;
  radius: number;
}

export class PhysicsWorld {
  readonly rapier: typeof RAPIER;
  readonly world: RAPIER.World;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;
  private readonly maxSubSteps = 4;

  private constructor(rapier: typeof RAPIER, world: RAPIER.World) {
    this.rapier = rapier;
    this.world = world;
  }

  static async create(): Promise<PhysicsWorld> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -19.62, z: 0 });
    return new PhysicsWorld(RAPIER, world);
  }

  /** Add a fixed axis-aligned or rotated box collider (x,y,z is center; hx,hy,hz are half-extents). */
  addStaticBox(spec: BoxColliderSpec): RAPIER.Collider {
    const desc = this.rapier.ColliderDesc.cuboid(spec.hx, spec.hy, spec.hz)
      .setTranslation(spec.x, spec.y, spec.z)
      .setFriction(0.8)
      .setRestitution(0.0);

    if (spec.rotX || spec.rotY) {
      const rx = (spec.rotX ?? 0) * 0.5;
      const ry = (spec.rotY ?? 0) * 0.5;
      const cx = Math.cos(rx);
      const sx = Math.sin(rx);
      const cy = Math.cos(ry);
      const sy = Math.sin(ry);
      // Y * X quaternion
      desc.setRotation({
        x: cy * sx,
        y: sy * cx,
        z: -sy * sx,
        w: cy * cx,
      });
    }
    return this.world.createCollider(desc);
  }

  /** Convenience helper from floor-level bounds (minY..maxY). */
  addStaticBoxBounds(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
  ): RAPIER.Collider {
    return this.addStaticBox({
      x: (minX + maxX) * 0.5,
      y: (minY + maxY) * 0.5,
      z: (minZ + maxZ) * 0.5,
      hx: Math.max(0.02, (maxX - minX) * 0.5),
      hy: Math.max(0.02, (maxY - minY) * 0.5),
      hz: Math.max(0.02, (maxZ - minZ) * 0.5),
    });
  }

  /** Add a fixed vertical cylinder collider (poles, trunks, torii pillars, bollards). */
  addStaticCylinder(spec: CylinderColliderSpec): RAPIER.Collider {
    const desc = this.rapier.ColliderDesc.cylinder(spec.halfHeight, spec.radius)
      .setTranslation(spec.x, spec.y, spec.z)
      .setFriction(0.6);
    return this.world.createCollider(desc);
  }

  /** Create a kinematic capsule body + collider + character controller with curb autostep. */
  createCharacter(
    spawnX: number,
    spawnY: number,
    spawnZ: number,
    capsuleRadius: number,
    capsuleHalfHeight: number,
  ): {
    body: RAPIER.RigidBody;
    collider: RAPIER.Collider;
    controller: RAPIER.KinematicCharacterController;
  } {
    const totalHalf = capsuleHalfHeight + capsuleRadius;
    const bodyDesc = this.rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawnX,
      spawnY + totalHalf + 0.04,
      spawnZ,
    );
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = this.rapier.ColliderDesc.capsule(capsuleHalfHeight, capsuleRadius)
      .setFriction(0.0)
      .setRestitution(0.0);
    const collider = this.world.createCollider(colliderDesc, body);

    const controller = this.world.createCharacterController(0.025);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((35 * Math.PI) / 180);
    controller.enableAutostep(0.32, 0.14, true);
    controller.enableSnapToGround(0.34);
    controller.setApplyImpulsesToDynamicBodies(true);
    controller.setCharacterMass(68);

    return { body, collider, controller };
  }

  /** Step Rapier world with fixed timestep accumulator; returns true for each step executed via callback. */
  step(dt: number, onFixedStep: (fixedDt: number) => void): void {
    const clamped = Math.min(dt, 0.08);
    this.accumulator += clamped;
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < this.maxSubSteps) {
      onFixedStep(this.fixedDt);
      this.world.step();
      this.accumulator -= this.fixedDt;
      steps++;
    }
    if (steps === this.maxSubSteps) {
      this.accumulator = 0;
    }
  }

  /** Cast a ray ignoring the player collider (used for third-person camera wall avoidance). */
  castCameraRay(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    excludeCollider: RAPIER.Collider,
  ): number | null {
    const ray = new this.rapier.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz });
    const hit = this.world.castRay(ray, maxDist, true, undefined, undefined, excludeCollider);
    if (!hit) return null;
    return hit.timeOfImpact;
  }

  dispose(): void {
    this.world.free();
  }
}
