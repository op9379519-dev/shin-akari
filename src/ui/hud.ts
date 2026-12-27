import type { InputManager } from '../engine/input.ts';
import type {
  CharacterId,
  GameMode,
  GameSettings,
  GraphicsQuality,
  TelemetrySnapshot,
} from '../engine/types.ts';

export interface HudCallbacks {
  onPlay: () => void;
  onResume: () => void;
  onPause: () => void;
  onQualityChange: (q: GraphicsQuality) => void;
  onCharacterChange: (c: CharacterId) => void;
  onSettingsChange: (patch: Partial<GameSettings>) => void;
}

function headingLabel(yawDeg: number): string {
  // Camera yaw 0 looks along -Z (North)
  const norm = ((yawDeg % 360) + 360) % 360;
  const dirs = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];
  const idx = Math.round(norm / 45) % 8;
  return `${dirs[idx]}  ${String(Math.round((360 - norm) % 360)).padStart(3, '0')}°`;
}

export class GameHud {
  private root: HTMLElement;
  private input: InputManager;
  private callbacks: HudCallbacks;
  private settings: GameSettings;

  private loadingEl!: HTMLElement;
  private titleEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private pauseEl!: HTMLElement;
  private touchEl!: HTMLElement;

  private districtNameEl!: HTMLElement;
  private districtJpEl!: HTMLElement;
  private compassLabelEl!: HTMLElement;
  private fpsChipEl!: HTMLElement;
  private hintStripEl!: HTMLElement;

  private activeTouchJoyId: number | null = null;
  private activeTouchLookId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private lastDeviceHint = '';
  private currentMode: GameMode = 'loading';

  constructor(
    root: HTMLElement,
    input: InputManager,
    initialSettings: GameSettings,
    callbacks: HudCallbacks,
  ) {
    this.root = root;
    this.input = input;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.buildDom();
    this.syncSettingsUI();
    this.setMode('loading');
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div id="loading-screen" class="loading-screen" role="status" aria-live="polite">
        <div class="loading-title">SHIN-AKARI</div>
        <div class="loading-sub">新灯り • Initializing Physics & City</div>
        <div class="loading-bar-track"><div class="loading-bar-fill"></div></div>
      </div>

      <section id="title-screen" class="title-screen hidden" aria-label="Start Menu">
        <div class="title-panel">
          <div class="brand-lockup">
            <span class="brand-jp">新灯り区 • PHASE 1</span>
            <h1 class="brand-title">SHIN-AKARI</h1>
            <p class="brand-desc">
              Explore a fictional Tokyo-inspired district built with Three.js and Rapier physics.
            </p>
          </div>
          <div class="option-card">
            <div class="control-group">
              <span class="control-label">Character</span>
              <div class="segmented" data-setting="character">
                <button id="title-char-female" class="seg-btn" data-val="female" type="button">Aoi (F)</button>
                <button id="title-char-male" class="seg-btn" data-val="male" type="button">Kenji (M)</button>
              </div>
            </div>
            <div class="control-group">
              <span class="control-label">Graphics</span>
              <div class="segmented" data-setting="quality">
                <button id="title-gfx-low" class="seg-btn" data-val="low" type="button">Low</button>
                <button id="title-gfx-medium" class="seg-btn" data-val="medium" type="button">Medium</button>
                <button id="title-gfx-high" class="seg-btn" data-val="high" type="button">High</button>
              </div>
            </div>
            <button id="btn-play" class="btn-primary" type="button">Play</button>
          </div>
        </div>
      </section>

      <div id="hud-layer" class="hud-layer hidden">
        <div class="hud-top">
          <div class="district-badge">
            <span id="hud-district-name" class="district-name">Akari Scramble Crossing</span>
            <span id="hud-district-jp" class="district-jp">灯りスクランブル交差点</span>
          </div>
          <div class="compass-wrap" aria-hidden="true">
            <span id="hud-compass-label" class="compass-label">N  000°</span>
            <span class="compass-tick"></span>
          </div>
          <div class="hud-right-tools">
            <span id="hud-fps" class="fps-chip">60 FPS</span>
            <button id="btn-pause" class="icon-btn" type="button" aria-label="Settings and Pause" title="Settings (P / Esc)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="4" y1="7" x2="20" y2="7"></line>
                <line x1="4" y1="12" x2="20" y2="12"></line>
                <line x1="4" y1="17" x2="20" y2="17"></line>
              </svg>
            </button>
          </div>
        </div>
        <div class="hud-bottom">
          <div id="hud-hint" class="hint-strip"></div>
        </div>
      </div>

      <div id="touch-layer" class="touch-layer hidden">
        <div id="touch-look-zone" class="touch-look-zone"></div>
        <div id="joystick-base" class="joystick-base" aria-label="Movement stick">
          <div id="joystick-knob" class="joystick-knob"></div>
        </div>
        <div class="touch-actions">
          <button id="touch-sprint" class="touch-btn touch-btn-sprint" type="button">Run</button>
          <button id="touch-jump" class="touch-btn touch-btn-jump" type="button">Jump</button>
        </div>
      </div>

      <div id="pause-overlay" class="pause-overlay hidden" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="settings-modal">
          <div class="modal-header">
            <span class="modal-title">Paused & Settings</span>
            <span class="modal-sub">設定</span>
          </div>

          <div class="control-group">
            <span class="control-label">Character</span>
            <div class="segmented" data-setting="character">
              <button id="pause-char-female" class="seg-btn" data-val="female" type="button">Aoi (Female)</button>
              <button id="pause-char-male" class="seg-btn" data-val="male" type="button">Kenji (Male)</button>
            </div>
          </div>

          <div class="control-group">
            <span class="control-label">Graphics Preset</span>
            <div class="segmented" data-setting="quality">
              <button id="pause-gfx-low" class="seg-btn" data-val="low" type="button">Low</button>
              <button id="pause-gfx-medium" class="seg-btn" data-val="medium" type="button">Medium</button>
              <button id="pause-gfx-high" class="seg-btn" data-val="high" type="button">High</button>
            </div>
          </div>

          <div class="control-group">
            <span class="control-label">Touch Controls</span>
            <div class="segmented" data-setting="showTouchControls">
              <button id="pause-touch-auto" class="seg-btn" data-val="auto" type="button">Auto</button>
              <button id="pause-touch-on" class="seg-btn" data-val="on" type="button">On</button>
              <button id="pause-touch-off" class="seg-btn" data-val="off" type="button">Off</button>
            </div>
          </div>

          <label class="toggle-row">
            <span>Camera Sensitivity</span>
            <input id="setting-sens" class="range-input" type="range" min="0.4" max="2.2" step="0.1" value="1.0" />
          </label>

          <label class="toggle-row">
            <span>Invert Camera Y</span>
            <input id="setting-invert" type="checkbox" />
          </label>

          <label class="toggle-row">
            <span>Show FPS Counter</span>
            <input id="setting-fps" type="checkbox" checked />
          </label>

          <div class="modal-actions">
            <button id="btn-resume" class="btn-primary" type="button">Resume</button>
          </div>

          <div class="controls-summary">
            <strong>Keyboard:</strong> WASD/Arrows move · Shift sprint · Space jump · Click or drag to look · Scroll zoom · V camera distance · P/Esc menu<br />
            <strong>Gamepad:</strong> Left stick move · Right stick look · A/Cross jump · LB/L3/RT sprint · Y camera · Start menu
          </div>
        </div>
      </div>
    `;

    this.loadingEl = this.root.querySelector('#loading-screen')!;
    this.titleEl = this.root.querySelector('#title-screen')!;
    this.hudEl = this.root.querySelector('#hud-layer')!;
    this.pauseEl = this.root.querySelector('#pause-overlay')!;
    this.touchEl = this.root.querySelector('#touch-layer')!;

    this.districtNameEl = this.root.querySelector('#hud-district-name')!;
    this.districtJpEl = this.root.querySelector('#hud-district-jp')!;
    this.compassLabelEl = this.root.querySelector('#hud-compass-label')!;
    this.fpsChipEl = this.root.querySelector('#hud-fps')!;
    this.hintStripEl = this.root.querySelector('#hud-hint')!;

    this.root.querySelector('#btn-play')!.addEventListener('click', () => {
      this.callbacks.onPlay();
    });
    this.root.querySelector('#btn-pause')!.addEventListener('click', () => {
      this.callbacks.onPause();
    });
    this.root.querySelector('#btn-resume')!.addEventListener('click', () => {
      this.callbacks.onResume();
    });

    // Segmented controls (shared across title + pause)
    this.root.querySelectorAll<HTMLElement>('.segmented').forEach((group) => {
      const settingKey = group.dataset.setting!;
      group.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.val!;
          if (settingKey === 'character') {
            this.settings.character = val as CharacterId;
            this.callbacks.onCharacterChange(val as CharacterId);
          } else if (settingKey === 'quality') {
            this.settings.quality = val as GraphicsQuality;
            this.callbacks.onQualityChange(val as GraphicsQuality);
          } else if (settingKey === 'showTouchControls') {
            this.settings.showTouchControls = val as 'auto' | 'on' | 'off';
            this.callbacks.onSettingsChange({ showTouchControls: this.settings.showTouchControls });
          }
          this.syncSettingsUI();
          this.syncTouchVisibility();
        });
      });
    });

    const sensInput = this.root.querySelector<HTMLInputElement>('#setting-sens')!;
    sensInput.addEventListener('input', () => {
      const v = parseFloat(sensInput.value);
      this.settings.sensitivity = v;
      this.callbacks.onSettingsChange({ sensitivity: v });
    });

    const invertInput = this.root.querySelector<HTMLInputElement>('#setting-invert')!;
    invertInput.addEventListener('change', () => {
      this.settings.invertY = invertInput.checked;
      this.callbacks.onSettingsChange({ invertY: invertInput.checked });
    });

    const fpsInput = this.root.querySelector<HTMLInputElement>('#setting-fps')!;
    fpsInput.addEventListener('change', () => {
      this.settings.showFps = fpsInput.checked;
      this.callbacks.onSettingsChange({ showFps: fpsInput.checked });
      this.fpsChipEl.classList.toggle('hidden', !fpsInput.checked);
    });

    this.bindTouchControls();
  }

  private bindTouchControls(): void {
    const joyBase = this.root.querySelector<HTMLElement>('#joystick-base')!;
    const joyKnob = this.root.querySelector<HTMLElement>('#joystick-knob')!;
    const lookZone = this.root.querySelector<HTMLElement>('#touch-look-zone')!;
    const jumpBtn = this.root.querySelector<HTMLButtonElement>('#touch-jump')!;
    const sprintBtn = this.root.querySelector<HTMLButtonElement>('#touch-sprint')!;

    const maxR = 44;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      const sprintFromRim = dist > maxR * 0.88;
      this.input.setTouchMove(dx / maxR, dy / maxR, sprintFromRim);
    };

    joyBase.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      if (!t || this.activeTouchJoyId !== null) return;
      this.activeTouchJoyId = t.identifier;
      updateStick(t.clientX, t.clientY);
    });

    joyBase.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeTouchJoyId) {
          updateStick(t.clientX, t.clientY);
        }
      }
    });

    const resetStick = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeTouchJoyId) {
          this.activeTouchJoyId = null;
          joyKnob.style.transform = 'translate(0px, 0px)';
          this.input.setTouchMove(0, 0, false);
        }
      }
    };
    joyBase.addEventListener('touchend', resetStick);
    joyBase.addEventListener('touchcancel', resetStick);

    lookZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      if (!t || this.activeTouchLookId !== null) return;
      this.activeTouchLookId = t.identifier;
      this.lookLastX = t.clientX;
      this.lookLastY = t.clientY;
    });
    lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeTouchLookId) {
          const dx = t.clientX - this.lookLastX;
          const dy = t.clientY - this.lookLastY;
          this.lookLastX = t.clientX;
          this.lookLastY = t.clientY;
          this.input.addTouchLookDelta(dx, dy);
        }
      }
    });
    const endLook = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeTouchLookId) {
          this.activeTouchLookId = null;
        }
      }
    };
    lookZone.addEventListener('touchend', endLook);
    lookZone.addEventListener('touchcancel', endLook);

    const setJump = (down: boolean) => {
      jumpBtn.classList.toggle('active', down);
      this.input.setTouchJump(down);
    };
    jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setJump(true);
    });
    jumpBtn.addEventListener('pointerup', () => setJump(false));
    jumpBtn.addEventListener('pointercancel', () => setJump(false));
    jumpBtn.addEventListener('pointerleave', () => setJump(false));

    const setSprint = (down: boolean) => {
      sprintBtn.classList.toggle('active', down);
      this.input.setTouchSprint(down);
    };
    sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setSprint(true);
    });
    sprintBtn.addEventListener('pointerup', () => setSprint(false));
    sprintBtn.addEventListener('pointercancel', () => setSprint(false));
    sprintBtn.addEventListener('pointerleave', () => setSprint(false));
  }

  syncSettingsUI(): void {
    this.root.querySelectorAll<HTMLElement>('.segmented').forEach((group) => {
      const key = group.dataset.setting!;
      const cur =
        key === 'character'
          ? this.settings.character
          : key === 'quality'
            ? this.settings.quality
            : this.settings.showTouchControls;
      group.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.val === cur);
      });
    });

    const sensInput = this.root.querySelector<HTMLInputElement>('#setting-sens');
    if (sensInput) sensInput.value = String(this.settings.sensitivity);
    const invertInput = this.root.querySelector<HTMLInputElement>('#setting-invert');
    if (invertInput) invertInput.checked = this.settings.invertY;
    const fpsInput = this.root.querySelector<HTMLInputElement>('#setting-fps');
    if (fpsInput) fpsInput.checked = this.settings.showFps;

    this.fpsChipEl.classList.toggle('hidden', !this.settings.showFps);
  }

  private syncTouchVisibility(): void {
    const show =
      this.currentMode === 'playing' &&
      (this.settings.showTouchControls === 'on' ||
        (this.settings.showTouchControls === 'auto' && this.input.isTouchCapable));
    this.touchEl.classList.toggle('hidden', !show);
  }

  setMode(mode: GameMode): void {
    this.currentMode = mode;
    this.loadingEl.classList.toggle('hidden', mode !== 'loading');
    this.titleEl.classList.toggle('hidden', mode !== 'title');
    this.hudEl.classList.toggle('hidden', mode !== 'playing');
    this.pauseEl.classList.toggle('hidden', mode !== 'paused');
    this.syncTouchVisibility();
  }

  updateTelemetry(snap: TelemetrySnapshot): void {
    this.districtNameEl.textContent = snap.districtName;
    this.districtJpEl.textContent = snap.districtJp;
    this.compassLabelEl.textContent = headingLabel(snap.yawDeg);
    if (this.settings.showFps) {
      this.fpsChipEl.textContent = `${Math.round(snap.fps)} FPS`;
    }

    const hintKey = `${snap.activeDevice}-${snap.pointerLocked ? 1 : 0}`;
    if (hintKey !== this.lastDeviceHint) {
      this.lastDeviceHint = hintKey;
      if (snap.activeDevice === 'gamepad') {
        this.hintStripEl.textContent =
          'L-Stick Move · LB/RT Sprint · A Jump · R-Stick Look · Y Cam · Start Menu';
      } else if (snap.activeDevice === 'touch') {
        this.hintStripEl.textContent =
          'Left Stick Move · Outer Rim / Run Sprint · Drag Right Side to Look';
      } else {
        this.hintStripEl.textContent = snap.pointerLocked
          ? 'WASD Move · Shift Sprint · Space Jump · Mouse Look · V Cam · Esc Menu'
          : 'WASD Move · Shift Sprint · Space Jump · Drag or Click to Look · V Cam · P Menu';
      }
    }
  }
}
