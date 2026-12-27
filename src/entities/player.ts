import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { LoadedAssets } from '../engine/assets.ts';
import type { PhysicsWorld } from '../engine/physics.ts';
import type { CharacterId, InputState } from '../engine/types.ts';
import { CharacterModel } from './character.ts';

const CAPSULE_RADIUS = 0.32;
const CAPSULE_HALF_HEIGHT = 0.56;
const TOTAL_HALF_HEIGHT = CAPSULE_RADIUS + CAPSULE_HALF_HEIGHT; // 0.88m center offset

export class PlayerController {
  readonly model: CharacterModel;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly controller: RAPIER.KinematicCharacterController;
  readonly position = new THREE.Vector3();

  private facingYaw = Math.PI * 0.78; // face into the Scramble Crossing at start
  private velX = 0;
  private velZ = 0;
  private velY = 0;
  private grounded = true;
  private wasGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private landTimer = 0;
  private currentSpeed = 0;
  private turnRate = 0;

  private readonly walkSpeed = 4.3;
  private readonly sprintSpeed = 7.9;
  private readonly accelGround = 16;
  private readonly decelGround = 14;
  private readonly accelAir = 5.5;
  private readonly gravity = 20.5;
  private readonly jumpSpeed = 7.6;

  constructor(
    physics: PhysicsWorld,
    spawnX: number,
    spawnY: number,
    spawnZ: number,
    charId: CharacterId,
    assets: LoadedAssets,
  ) {
    const ch = physics.createCharacter(spawnX, spawnY, spawnZ, CAPSULE_RADIUS, CAPSULE_HALF_HEIGHT);
    this.body = ch.body;
    this.collider = ch.collider;
    this.controller = ch.controller;

    this.model = new CharacterModel(charId, assets);
    this.position.set(spawnX, spawnY, spawnZ);
    this.model.group.position.copy(this.position);
    this.model.group.rotation.y = this.facingYaw;
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  get horizontalSpeed(): number {
    return this.currentSpeed;
  }

  get yaw(): number {
    return this.facingYaw;
  }

  setFacingYaw(yaw: number): void {
    this.facingYaw = yaw;
    this.model.group.rotation.y = yaw;
  }

  setCharacter(id: CharacterId): void {
    this.model.setCharacter(id);
  }

  /** Fixed-timestep physics update (called inside physics.step callback) */
  fixedUpdate(input: InputState, cameraYaw: number, dt: number): void {
    // Camera-relative horizontal movement direction
    const forwardX = -Math.sin(cameraYaw);
    const forwardZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    // Note: moveY = -1 when pressing W / Up / stick up
    const fwdInput = -input.moveY;
    const strafeInput = input.moveX;
    let wishX = forwardX * fwdInput + rightX * strafeInput;
    let wishZ = forwardZ * fwdInput + rightZ * strafeInput;
    const wishMag = Math.min(1, Math.hypot(wishX, wishZ));
    if (wishMag > 0.001) {
      const inv = 1 / Math.hypot(wishX, wishZ);
      wishX *= inv;
      wishZ *= inv;
    }

    const maxSpeed = input.sprint ? this.sprintSpeed : this.walkSpeed;
    const targetVx = wishX * wishMag * maxSpeed;
    const targetVz = wishZ * wishMag * maxSpeed;

    const accel = this.grounded
      ? wishMag > 0.02
        ? this.accelGround
        : this.decelGround
      : this.accelAir;
    const blend = 1 - Math.exp(-accel * dt);
    this.velX = THREE.MathUtils.lerp(this.velX, targetVx, blend);
    this.velZ = THREE.MathUtils.lerp(this.velZ, targetVz, blend);

    // Jump buffering & coyote time for ultra-responsive feel
    if (input.jumpPressed) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.grounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velY = this.jumpSpeed;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    } else {
      this.velY -= this.gravity * dt;
      if (this.grounded && this.velY < -1.8) {
        this.velY = -1.8;
      }
      this.velY = Math.max(-28, this.velY);
    }

    // Move Rapier capsule using kinematic character controller (auto-steps curbs & stairs!)
    const desired = {
      x: this.velX * dt,
      y: this.velY * dt,
      z: this.velZ * dt,
    };
    this.controller.computeColliderMovement(this.collider, desired);
    const corrected = this.controller.computedMovement();
    this.wasGrounded = this.grounded;
    this.grounded = this.controller.computedGrounded();

    if (this.grounded && !this.wasGrounded && this.velY < -3.0) {
      this.landTimer = 0.18;
    }
    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
    }

    const curr = this.body.translation();
    const nx = curr.x + corrected.x;
    const ny = Math.max(TOTAL_HALF_HEIGHT, curr.y + corrected.y);
    const nz = curr.z + corrected.z;
    this.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });

    // Actual horizontal velocity from resolved collision delta
    this.currentSpeed = Math.hypot(corrected.x, corrected.z) / dt;
    this.position.set(nx, ny - TOTAL_HALF_HEIGHT, nz);

    // Smoothly turn character toward travel direction
    if (wishMag > 0.08) {
      const targetYaw = Math.atan2(wishX, wishZ);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnStep = diff * (1 - Math.exp(-13 * dt));
      this.facingYaw += turnStep;
      this.turnRate = turnStep / dt;
    } else {
      this.turnRate = THREE.MathUtils.lerp(this.turnRate, 0, 1 - Math.exp(-10 * dt));
    }

    this.model.group.position.copy(this.position);
    this.model.group.rotation.y = this.facingYaw;
  }

  updateVisuals(sprinting: boolean, dt: number): void {
    this.model.update({
      speed: this.currentSpeed,
      vy: this.velY,
      grounded: this.grounded,
      sprinting,
      turnRate: this.turnRate,
      landTimer: this.landTimer,
      dt,
    });
  }
}
