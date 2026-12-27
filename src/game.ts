import * as THREE from 'three';
import { ThirdPersonCamera } from './engine/camera.ts';
import { detectDefaultQuality, GraphicsEngine } from './engine/graphics.ts';
import { InputManager } from './engine/input.ts';
import { PhysicsWorld } from './engine/physics.ts';
import type { CharacterId, GameMode, GameSettings, GraphicsQuality } from './engine/types.ts';
import { PlayerController } from './entities/player.ts';
import { GameHud } from './ui/hud.ts';
import { buildCity } from './world/cityBuilder.ts';
import { PLAYER_SPAWN, resolveDistrict } from './world/layout.ts';

const STORAGE_KEY = 'shin-akari-settings-v1';

function loadSettings(): GameSettings {
  const defaults: GameSettings = {
    quality: detectDefaultQuality(),
    character: 'female',
    sensitivity: 1.0,
    invertY: false,
    showTouchControls: 'auto',
    showFps: true,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...defaults,
      ...parsed,
      quality:
        parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high'
          ? parsed.quality
          : defaults.quality,
      character: parsed.character === 'male' ? 'male' : 'female',
    };
  } catch {
    return defaults;
  }
}

function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export class ShinAkariGame {
  private canvas: HTMLCanvasElement;
  private uiRoot: HTMLElement;
  private settings: GameSettings;
  private graphics: GraphicsEngine;
  private input: InputManager;
  private cameraRig: ThirdPersonCamera;
  private hud: GameHud;

  private physics: PhysicsWorld | null = null;
  private player: PlayerController | null = null;
  private mode: GameMode = 'loading';
  private rafId = 0;
  private lastTime = 0;
  private titleOrbit = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsSmoothed = 60;
  private hudAccum = 0;
  private lastSprint = false;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.settings = loadSettings();

    this.graphics = new GraphicsEngine(this.canvas, this.settings.quality);
    this.input = new InputManager(this.canvas);
    this.input.setSensitivity(this.settings.sensitivity);
    this.input.setInvertY(this.settings.invertY);
    this.cameraRig = new ThirdPersonCamera();

    this.hud = new GameHud(this.uiRoot, this.input, this.settings, {
      onPlay: () => this.startPlaying(),
      onResume: () => this.startPlaying(),
      onPause: () => this.setPaused(),
      onQualityChange: (q) => this.applyQuality(q),
      onCharacterChange: (c) => this.applyCharacter(c),
      onSettingsChange: (patch) => this.updateSettings(patch),
    });

    window.addEventListener('resize', this.onResize);
  }

  async init(): Promise<void> {
    this.physics = await PhysicsWorld.create();
    buildCity(this.graphics, this.physics);

    this.player = new PlayerController(
      this.physics,
      PLAYER_SPAWN.x,
      PLAYER_SPAWN.y,
      PLAYER_SPAWN.z,
      this.settings.character,
    );
    this.graphics.scene.add(this.player.model.group);
    this.cameraRig.snapToTarget(this.player.position);
    this.graphics.updateShadowFocus(this.player.position.x, this.player.position.z);

    this.mode = 'title';
    this.hud.setMode('title');
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);

    // Expose minimal debug readouts for automated smoke verification
    (window as unknown as Record<string, unknown>).__SHIN_AKARI__ = {
      getState: () => ({
        mode: this.mode,
        quality: this.settings.quality,
        character: this.settings.character,
        fps: Math.round(this.fpsSmoothed),
        playerPos: this.player
          ? {
              x: Number(this.player.position.x.toFixed(2)),
              y: Number(this.player.position.y.toFixed(2)),
              z: Number(this.player.position.z.toFixed(2)),
            }
          : null,
        grounded: this.player?.isGrounded ?? false,
      }),
      teleport: (x: number, y: number, z: number) => {
        if (!this.player) return;
        this.player.body.setNextKinematicTranslation({ x, y: y + 0.9, z });
        this.player.body.setTranslation({ x, y: y + 0.9, z }, true);
        this.player.position.set(x, y, z);
        this.player.model.group.position.copy(this.player.position);
        this.cameraRig.snapToTarget(this.player.position);
      },
      setCameraYaw: (yaw: number, pitch = 0.2) => {
        this.cameraRig.yaw = yaw;
        this.cameraRig.pitch = pitch;
      },
    };
  }

  private startPlaying(): void {
    this.mode = 'playing';
    this.hud.setMode('playing');
    this.input.setEnabled(true);
    this.updateTelemetryNow();
  }

  private setPaused(): void {
    this.mode = 'paused';
    this.input.setEnabled(false);
    this.hud.setMode('paused');
  }

  private applyQuality(quality: GraphicsQuality): void {
    this.settings.quality = quality;
    this.graphics.applyPreset(quality);
    saveSettings(this.settings);
  }

  private applyCharacter(character: CharacterId): void {
    this.settings.character = character;
    this.player?.setCharacter(character);
    saveSettings(this.settings);
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...patch };
    if (patch.sensitivity !== undefined) this.input.setSensitivity(patch.sensitivity);
    if (patch.invertY !== undefined) this.input.setInvertY(patch.invertY);
    saveSettings(this.settings);
  }

  private onResize = (): void => {
    this.graphics.resize();
  };

  private updateTelemetryNow(): void {
    if (!this.player) return;
    const d = resolveDistrict(this.player.position.x, this.player.position.z);
    this.hud.updateTelemetry({
      fps: this.fpsSmoothed,
      districtName: d.name,
      districtJp: d.jp,
      yawDeg: THREE.MathUtils.radToDeg(this.cameraRig.yaw),
      speedMs: this.player.horizontalSpeed,
      grounded: this.player.isGrounded,
      activeDevice: this.input.currentDevice,
      playerX: this.player.position.x,
      playerY: this.player.position.y,
      playerZ: this.player.position.z,
      pointerLocked: this.input.isPointerLocked,
    });
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;

    // Smooth FPS readout
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.35) {
      this.fpsSmoothed = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const inputState = this.input.sample(dt);
    if (inputState.pausePressed) {
      if (this.mode === 'playing') this.setPaused();
      else if (this.mode === 'paused') this.startPlaying();
    }

    if (this.mode === 'title' && this.player) {
      // SW-to-NE framing places character clearly on the right half overlooking Scramble Crossing & Denki Tower
      this.titleOrbit += dt * 0.16;
      const sway = Math.sin(this.titleOrbit) * 0.22;
      const camX = this.player.position.x - 3.6 + Math.sin(sway) * 0.6;
      const camZ = this.player.position.z + 3.2 + Math.cos(sway) * 0.3;
      this.graphics.camera.position.set(camX, this.player.position.y + 2.05, camZ);
      this.graphics.camera.lookAt(
        this.player.position.x - 0.55,
        this.player.position.y + 1.4,
        this.player.position.z - 1.55,
      );
      this.player.updateVisuals(false, dt);
      this.graphics.updateShadowFocus(0, 0);
    } else if (this.mode === 'playing' && this.physics && this.player) {
      if (inputState.cameraPresetPressed) {
        this.cameraRig.cyclePreset();
      }
      this.lastSprint = inputState.sprint;

      this.physics.step(dt, (fixedDt) => {
        this.player!.fixedUpdate(inputState, this.cameraRig.yaw, fixedDt);
      });

      this.player.updateVisuals(this.lastSprint, dt);
      this.cameraRig.update(
        this.graphics.camera,
        this.player.position,
        inputState.lookDeltaX,
        inputState.lookDeltaY,
        inputState.zoomDelta,
        this.lastSprint && this.player.horizontalSpeed > 4.6,
        dt,
        this.physics,
        this.player.collider,
      );
      this.graphics.updateShadowFocus(this.player.position.x, this.player.position.z);

      this.hudAccum += dt;
      if (this.hudAccum >= 0.1) {
        this.hudAccum = 0;
        const d = resolveDistrict(this.player.position.x, this.player.position.z);
        this.hud.updateTelemetry({
          fps: this.fpsSmoothed,
          districtName: d.name,
          districtJp: d.jp,
          yawDeg: THREE.MathUtils.radToDeg(this.cameraRig.yaw),
          speedMs: this.player.horizontalSpeed,
          grounded: this.player.isGrounded,
          activeDevice: inputState.activeDevice,
          playerX: this.player.position.x,
          playerY: this.player.position.y,
          playerZ: this.player.position.z,
          pointerLocked: this.input.isPointerLocked,
        });
      }
    }

    this.graphics.render();
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.physics?.dispose();
    this.graphics.dispose();
  }
}
