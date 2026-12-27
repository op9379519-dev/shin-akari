import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsWorld } from './physics.ts';

const DISTANCE_PRESETS = [3.6, 5.1, 7.2];

export class ThirdPersonCamera {
  yaw = Math.PI * 0.22; // face toward the Scramble Crossing & neon towers at spawn
  pitch = 0.26;
  targetDistance = DISTANCE_PRESETS[1];
  private currentDistance = DISTANCE_PRESETS[1];
  private presetIdx = 1;
  private smoothedTarget = new THREE.Vector3();
  private initialized = false;
  private currentFov = 58;

  private readonly minPitch = -0.36;
  private readonly maxPitch = 1.12;
  private readonly minDist = 2.6;
  private readonly maxDist = 9.0;
  private readonly shoulderOffset = 0.42;

  cyclePreset(): void {
    this.presetIdx = (this.presetIdx + 1) % DISTANCE_PRESETS.length;
    this.targetDistance = DISTANCE_PRESETS[this.presetIdx];
  }

  snapToTarget(pos: THREE.Vector3): void {
    this.smoothedTarget.copy(pos).add(new THREE.Vector3(0, 1.48, 0));
    this.currentDistance = this.targetDistance;
    this.initialized = true;
  }

  update(
    camera: THREE.PerspectiveCamera,
    targetPos: THREE.Vector3,
    lookDeltaX: number,
    lookDeltaY: number,
    zoomDelta: number,
    sprinting: boolean,
    dt: number,
    physics: PhysicsWorld,
    playerCollider: RAPIER.Collider,
  ): void {
    const yawRate = 0.0046;
    const pitchRate = 0.0042;
    this.yaw -= lookDeltaX * yawRate;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + lookDeltaY * pitchRate,
      this.minPitch,
      this.maxPitch,
    );

    if (zoomDelta !== 0) {
      this.targetDistance = THREE.MathUtils.clamp(
        this.targetDistance + zoomDelta * 0.9,
        this.minDist,
        this.maxDist,
      );
    }

    const desiredTarget = new THREE.Vector3(targetPos.x, targetPos.y + 1.48, targetPos.z);
    if (!this.initialized) {
      this.smoothedTarget.copy(desiredTarget);
      this.initialized = true;
    } else {
      const followLerp = 1 - Math.exp(-14 * dt);
      this.smoothedTarget.lerp(desiredTarget, followLerp);
    }

    // Subtle over-the-shoulder right offset so character silhouette sits cleanly left of center
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const pivot = new THREE.Vector3(
      this.smoothedTarget.x + rightX * this.shoulderOffset,
      this.smoothedTarget.y,
      this.smoothedTarget.z + rightZ * this.shoulderOffset,
    );

    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    // Direction from pivot backward to camera
    const dirX = Math.sin(this.yaw) * cosP;
    const dirY = sinP;
    const dirZ = Math.cos(this.yaw) * cosP;

    let safeDistance = this.targetDistance;
    const hitDist = physics.castCameraRay(
      pivot.x,
      pivot.y,
      pivot.z,
      dirX,
      dirY,
      dirZ,
      this.targetDistance + 0.35,
      playerCollider,
    );
    if (hitDist !== null) {
      safeDistance = Math.max(1.25, hitDist - 0.35);
    }

    // Pull in quickly when obstructed, ease out smoothly when clear
    const distRate = safeDistance < this.currentDistance ? 24 : 7;
    this.currentDistance = THREE.MathUtils.lerp(
      this.currentDistance,
      safeDistance,
      1 - Math.exp(-distRate * dt),
    );

    const camX = pivot.x + dirX * this.currentDistance;
    const camY = Math.max(0.45, pivot.y + dirY * this.currentDistance);
    const camZ = pivot.z + dirZ * this.currentDistance;

    camera.position.set(camX, camY, camZ);
    camera.lookAt(pivot.x, pivot.y + 0.08, pivot.z);

    // Subtle FOV kick when sprinting
    const targetFov = sprinting ? 63.5 : 58;
    this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, 1 - Math.exp(-8 * dt));
    if (Math.abs(camera.fov - this.currentFov) > 0.02) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }
  }
}
