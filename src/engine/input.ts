import type { InputDevice, InputState } from './types.ts';

function applyDeadzone(value: number, threshold = 0.16): number {
  const abs = Math.abs(value);
  if (abs < threshold) return 0;
  return ((abs - threshold) / (1 - threshold)) * Math.sign(value);
}

export class InputManager {
  private keys = new Set<string>();
  private lookAccumX = 0;
  private lookAccumY = 0;
  private zoomAccum = 0;

  private jumpQueued = false;
  private pauseQueued = false;
  private camPresetQueued = false;
  private mapToggleQueued = false;

  // Touch inputs updated from virtual HUD controls
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchJumpHeld = false;

  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownTime = 0;
  private pointerMovedDist = 0;

  private activeDevice: InputDevice = 'keyboard';
  private enabled = false;
  private pointerLocked = false;
  private prevGamepadJump = false;
  private prevGamepadPause = false;
  private prevGamepadCam = false;

  private canvas: HTMLCanvasElement;
  private sensitivity = 1.0;
  private invertY = false;

  readonly isTouchCapable: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.isTouchCapable =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
    if (this.isTouchCapable) {
      this.activeDevice = 'touch';
    }
    this.bindEvents();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.dragging = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchSprint = false;
      this.touchJumpHeld = false;
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
    }
  }

  setSensitivity(sensitivity: number): void {
    this.sensitivity = sensitivity;
  }

  setInvertY(invertY: boolean): void {
    this.invertY = invertY;
  }

  get isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  get currentDevice(): InputDevice {
    return this.activeDevice;
  }

  setTouchMove(x: number, y: number, sprintFromRim: boolean): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
    this.touchSprint = sprintFromRim;
    if (Math.abs(x) > 0.05 || Math.abs(y) > 0.05) {
      this.activeDevice = 'touch';
    }
  }

  addTouchLookDelta(dx: number, dy: number): void {
    if (!this.enabled) return;
    this.lookAccumX += dx * 1.45;
    this.lookAccumY += dy * 1.45;
    this.activeDevice = 'touch';
  }

  setTouchJump(down: boolean): void {
    if (down && !this.touchJumpHeld && this.enabled) {
      this.jumpQueued = true;
    }
    this.touchJumpHeld = down;
    this.activeDevice = 'touch';
  }

  setTouchSprint(down: boolean): void {
    this.touchSprint = down;
    this.activeDevice = 'touch';
  }

  requestPointerLockIfDesktop(): void {
    if (this.isTouchCapable) return;
    if (document.pointerLockElement === this.canvas) return;
    try {
      const maybePromise = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Pointer lock may be unavailable in embedded previews; drag-look remains active.
        });
      }
    } catch {
      // Ignore safely; fallback drag-look works identically.
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);

    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });

    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    const lowerKey = e.key ? e.key.toLowerCase() : '';
    if (code === 'Escape' || code === 'KeyP' || lowerKey === 'escape' || lowerKey === 'p') {
      if (this.enabled || code === 'KeyP' || lowerKey === 'p') {
        this.pauseQueued = true;
        e.preventDefault();
      }
      return;
    }

    if (code === 'KeyM' || lowerKey === 'm') {
      this.mapToggleQueued = true;
      e.preventDefault();
      return;
    }

    if (!this.enabled) return;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!this.keys.has(code)) {
      if (code === 'Space') this.jumpQueued = true;
      if (code === 'KeyV') this.camPresetQueued = true;
    }

    this.keys.add(code);
    this.activeDevice = 'keyboard';
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.dragging = false;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (e.button !== 0 && e.button !== 2) return;
    this.dragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownTime = performance.now();
    this.pointerMovedDist = 0;
    this.activeDevice = 'keyboard';
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (this.pointerLocked) {
      this.lookAccumX += e.movementX;
      this.lookAccumY += e.movementY;
      this.activeDevice = 'keyboard';
    } else if (this.dragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.pointerMovedDist += Math.hypot(dx, dy);
      this.lookAccumX += dx * 1.15;
      this.lookAccumY += dy * 1.15;
      this.activeDevice = 'keyboard';
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    // Quick click on canvas (not drag) opts into pointer lock on desktop browsers
    const elapsed = performance.now() - this.pointerDownTime;
    if (
      this.enabled &&
      e.target === this.canvas &&
      e.button === 0 &&
      elapsed < 220 &&
      this.pointerMovedDist < 6
    ) {
      this.requestPointerLockIfDesktop();
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    this.zoomAccum += Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) * 0.015, 1.2);
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private onPointerLockError = (): void => {
    this.pointerLocked = false;
  };

  private pollGamepad(dt: number): {
    moveX: number;
    moveY: number;
    lookX: number;
    lookY: number;
    sprint: boolean;
    jumpHeld: boolean;
  } {
    let moveX = 0;
    let moveY = 0;
    let lookX = 0;
    let lookY = 0;
    let sprint = false;
    let jumpHeld = false;

    const pads = navigator.getGamepads?.();
    if (!pads) return { moveX, moveY, lookX, lookY, sprint, jumpHeld };

    const pad = Array.from(pads).find((p) => p && p.connected);
    if (!pad) return { moveX, moveY, lookX, lookY, sprint, jumpHeld };

    const lx = applyDeadzone(pad.axes[0] ?? 0);
    const ly = applyDeadzone(pad.axes[1] ?? 0);
    const rx = applyDeadzone(pad.axes[2] ?? 0);
    const ry = applyDeadzone(pad.axes[3] ?? 0);

    if (Math.abs(lx) > 0 || Math.abs(ly) > 0 || Math.abs(rx) > 0 || Math.abs(ry) > 0) {
      this.activeDevice = 'gamepad';
    }

    moveX = lx;
    moveY = ly;
    lookX = rx * 380 * dt;
    lookY = ry * 290 * dt;

    const btnJump = Boolean(pad.buttons[0]?.pressed); // A / Cross
    const btnSprint =
      Boolean(pad.buttons[4]?.pressed) || // LB / L1
      Boolean(pad.buttons[10]?.pressed) || // L3
      (pad.buttons[7]?.value ?? 0) > 0.35; // RT / R2
    const btnCam = Boolean(pad.buttons[3]?.pressed); // Y / Triangle
    const btnPause = Boolean(pad.buttons[9]?.pressed); // Start / Options

    if (btnJump && !this.prevGamepadJump && this.enabled) {
      this.jumpQueued = true;
      this.activeDevice = 'gamepad';
    }
    if (btnCam && !this.prevGamepadCam && this.enabled) {
      this.camPresetQueued = true;
      this.activeDevice = 'gamepad';
    }
    if (btnPause && !this.prevGamepadPause) {
      this.pauseQueued = true;
      this.activeDevice = 'gamepad';
    }

    this.prevGamepadJump = btnJump;
    this.prevGamepadCam = btnCam;
    this.prevGamepadPause = btnPause;
    sprint = btnSprint;
    jumpHeld = btnJump;

    return { moveX, moveY, lookX, lookY, sprint, jumpHeld };
  }

  sample(dt: number): InputState {
    const gp = this.pollGamepad(dt);

    let keyX = 0;
    let keyY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) keyX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) keyX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) keyY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) keyY += 1;

    // Combine keyboard, touch, and gamepad cleanly
    let moveX = keyX + this.touchMoveX + gp.moveX;
    let moveY = keyY + this.touchMoveY + gp.moveY;
    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const sens = this.sensitivity;
    const ySign = this.invertY ? -1 : 1;

    const state: InputState = {
      moveX: this.enabled ? moveX : 0,
      moveY: this.enabled ? moveY : 0,
      lookDeltaX: this.enabled ? (this.lookAccumX + gp.lookX) * sens : 0,
      lookDeltaY: this.enabled ? (this.lookAccumY + gp.lookY) * sens * ySign : 0,
      zoomDelta: this.enabled ? this.zoomAccum : 0,
      sprint:
        this.enabled &&
        (this.keys.has('ShiftLeft') ||
          this.keys.has('ShiftRight') ||
          this.touchSprint ||
          gp.sprint),
      jumpPressed: this.enabled && this.jumpQueued,
      jumpHeld: this.enabled && (this.keys.has('Space') || this.touchJumpHeld || gp.jumpHeld),
      pausePressed: this.pauseQueued,
      cameraPresetPressed: this.enabled && this.camPresetQueued,
      mapTogglePressed: this.mapToggleQueued,
      activeDevice: this.activeDevice,
    };

    this.lookAccumX = 0;
    this.lookAccumY = 0;
    this.zoomAccum = 0;
    this.jumpQueued = false;
    this.pauseQueued = false;
    this.camPresetQueued = false;
    this.mapToggleQueued = false;

    return state;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
  }
}
