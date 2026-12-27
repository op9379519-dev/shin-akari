import * as THREE from 'three';
import { loadGameAssets } from './engine/assets.ts';
import { ThirdPersonCamera } from './engine/camera.ts';
import { detectDefaultQuality, GraphicsEngine } from './engine/graphics.ts';
import { InputManager } from './engine/input.ts';
import { PhysicsWorld } from './engine/physics.ts';
import type { CharacterId, GameMode, GameSettings, GraphicsQuality } from './engine/types.ts';
import { PlayerController } from './entities/player.ts';
import { GameHud } from './ui/hud.ts';
import { buildCity } from './world/cityBuilder.ts';
import { PLAYER_SPAWN, resolveDistrict, type MapLandmark } from './world/layout.ts';

const STORAGE_KEY = 'shin-akari-settings-v2';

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
    // Ignore storage quota errors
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

  // Opening cinematic spline flyover
  private introTime = 0;
  private readonly introDuration = 10.5;
  private introPosCurve: THREE.CatmullRomCurve3;
  private introLookCurve: THREE.CatmullRomCurve3;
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

    // Sweeping cinematic flight path over Akari Central Ward -> Denki -> Shotengai -> Shrine -> Player
    this.introPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-42, 34, 48),
      new THREE.Vector3(-6, 19, 32),
      new THREE.Vector3(6, 14, -4),
      new THREE.Vector3(28, 12, -24),
      new THREE.Vector3(36, 16, 18),
      new THREE.Vector3(12, 11, 26),
      new THREE.Vector3(-11.8, 3.2, 19.2),
    ]);
    this.introLookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-8, 10, -8),
      new THREE.Vector3(-14, 14, -18),
      new THREE.Vector3(22, 9, -22),
      new THREE.Vector3(28, 4, -28),
      new THREE.Vector3(26, 4, 24),
      new THREE.Vector3(-10, 4, 10),
      new THREE.Vector3(-11.4, 1.35, 12.2),
    ]);

    this.graphics = new GraphicsEngine(this.canvas, this.settings.quality);
    this.input = new InputManager(this.canvas);
    this.input.setSensitivity(this.settings.sensitivity);
    this.input.setInvertY(this.settings.invertY);
    this.cameraRig = new ThirdPersonCamera();

    this.hud = new GameHud(this.uiRoot, this.input, this.settings, {
      onSkipIntro: () => this.enterTitleSelect(),
      onReplayIntro: () => this.startIntro(),
      onPlay: () => this.startPlaying(),
      onResume: () => this.startPlaying(),
      onPause: () => this.setPaused(),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onFastTravel: (lm) => this.fastTravel(lm),
      onQualityChange: (q) => this.applyQuality(q),
      onCharacterChange: (c) => this.applyCharacter(c),
      onSettingsChange: (patch) => this.updateSettings(patch),
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onGlobalIntroKey);
  }

  async init(): Promise<void> {
    this.hud.setLoadingProgress(5, 'Initializing Rapier physics…');
    const [physics, assets] = await Promise.all([
      PhysicsWorld.create(),
      loadGameAssets((pct, label) => this.hud.setLoadingProgress(pct, label)),
    ]);

    this.physics = physics;
    this.graphics.setEnvironmentHdri(assets.skyEquirect);
    buildCity(this.graphics, this.physics, assets);

    this.player = new PlayerController(
      this.physics,
      PLAYER_SPAWN.x,
      PLAYER_SPAWN.y,
      PLAYER_SPAWN.z,
      this.settings.character,
      assets,
    );
    this.graphics.scene.add(this.player.model.group);
    this.cameraRig.snapToTarget(this.player.position);
    this.graphics.updateShadowFocus(0, 0);

    this.startIntro();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);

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
    };
  }

  private onGlobalIntroKey = (e: KeyboardEvent): void => {
    if (this.mode === 'intro' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
      e.preventDefault();
      this.enterTitleSelect();
    }
  };

  private startIntro(): void {
    this.introTime = 0;
    this.mode = 'intro';
    this.input.setEnabled(false);
    this.hud.setMode('intro');
  }

  private enterTitleSelect(): void {
    this.mode = 'title';
    this.input.setEnabled(false);
    this.titleOrbit = 0;
    this.hud.setMode('title');
    // Face character toward the showcase camera (+Z)
    this.player?.setFacingYaw(0.22);
  }

  private startPlaying(): void {
    this.mode = 'playing';
    this.hud.setMode('playing');
    this.hud.setMapOpen(false);
    this.input.setEnabled(true);
    this.cameraRig.snapToTarget(this.player!.position);
    this.updateTelemetryNow();
  }

  private setPaused(): void {
    this.mode = 'paused';
    this.input.setEnabled(false);
    this.hud.setMode('paused');
  }

  private toggleFullscreen(): void {
    const doc = document;
    if (!doc.fullscreenElement) {
      doc.documentElement
        .requestFullscreen?.()
        .then(() => {
          const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          orient?.lock?.('landscape')?.catch(() => {});
        })
        .catch(() => {});
    } else {
      doc.exitFullscreen?.().catch(() => {});
    }
  }

  private fastTravel(lm: MapLandmark): void {
    if (!this.player) return;
    this.player.body.setNextKinematicTranslation({ x: lm.x, y: lm.y + 0.92, z: lm.z });
    this.player.body.setTranslation({ x: lm.x, y: lm.y + 0.92, z: lm.z }, true);
    this.player.position.set(lm.x, lm.y, lm.z);
    this.player.model.group.position.copy(this.player.position);
    this.player.setFacingYaw(lm.yaw);
    this.cameraRig.yaw = lm.yaw + Math.PI;
    this.cameraRig.pitch = 0.24;
    this.cameraRig.snapToTarget(this.player.position);
    this.graphics.updateShadowFocus(lm.x, lm.z);
    this.updateTelemetryNow();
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
      yawRad: this.cameraRig.yaw,
      yawDeg: THREE.MathUtils.radToDeg(this.cameraRig.yaw),
      speedMs: this.player.horizontalSpeed,
      grounded: this.player.isGrounded,
      activeDevice: this.input.currentDevice,
      playerX: this.player.position.x,
      playerY: this.player.position.y,
      playerZ: this.player.position.z,
      playerYaw: this.player.yaw,
      pointerLocked: this.input.isPointerLocked,
    });
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.35) {
      this.fpsSmoothed = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const inputState = this.input.sample(dt);
    if (inputState.mapTogglePressed && this.mode === 'playing') {
      this.hud.setMapOpen(!this.hud.isMapOpen);
    }
    if (inputState.pausePressed) {
      if (this.hud.isMapOpen) {
        this.hud.setMapOpen(false);
      } else if (this.mode === 'playing') {
        this.setPaused();
      } else if (this.mode === 'paused') {
        this.startPlaying();
      }
    }

    if (this.mode === 'intro' && this.player) {
      this.introTime += dt;
      const u = THREE.MathUtils.clamp(this.introTime / this.introDuration, 0, 1);
      // Smoothstep easing for cinematic camera glide
      const e = u * u * (3 - 2 * u);
      const pos = this.introPosCurve.getPointAt(e);
      const look = this.introLookCurve.getPointAt(e);
      this.graphics.camera.position.copy(pos);
      this.graphics.camera.lookAt(look);
      this.graphics.updateShadowFocus(look.x, look.z);
      this.player.updateVisuals(false, dt);

      if (u < 0.28) this.hud.setIntroCaption('Akari Central Ward • Twilight');
      else if (u < 0.56) this.hud.setIntroCaption('Denki Quarter & Kurogane Shotengai');
      else if (u < 0.82) this.hud.setIntroCaption('Akari Jinja Shrine');
      else this.hud.setIntroCaption('Welcome to Shin-Akari');

      if (u >= 1) {
        this.enterTitleSelect();
      }
    } else if (this.mode === 'title' && this.player) {
      // Close-up landscape hero showcase placing character clearly in the open left-center beside the right menu panel
      this.titleOrbit += dt * 0.22;
      const sway = Math.sin(this.titleOrbit) * 0.28;
      const p = this.player.position;
      this.graphics.camera.position.set(
        p.x + Math.sin(sway - 0.35) * 3.1 + 1.05,
        p.y + 1.38,
        p.z + Math.cos(sway - 0.35) * 3.1,
      );
      this.graphics.camera.lookAt(p.x + 0.92, p.y + 1.06, p.z - 0.25);
      this.player.updateVisuals(false, dt);
      this.graphics.updateShadowFocus(p.x, p.z);
    } else if (this.mode === 'playing' && this.physics && this.player) {
      if (!this.hud.isMapOpen) {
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
      } else {
        this.player.updateVisuals(false, dt);
      }
      this.graphics.updateShadowFocus(this.player.position.x, this.player.position.z);

      this.hudAccum += dt;
      if (this.hudAccum >= 0.08) {
        this.hudAccum = 0;
        this.updateTelemetryNow();
      }
    }

    this.graphics.render();
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onGlobalIntroKey);
    this.input.dispose();
    this.physics?.dispose();
    this.graphics.dispose();
  }
}
