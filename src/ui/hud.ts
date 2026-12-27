import type { InputManager } from '../engine/input.ts';
import type {
  CharacterId,
  GameMode,
  GameSettings,
  GraphicsQuality,
  TelemetrySnapshot,
} from '../engine/types.ts';
import { MAP_LANDMARKS, type MapLandmark } from '../world/layout.ts';
import { MinimapRenderer } from './minimap.ts';

export interface HudCallbacks {
  onSkipIntro: () => void;
  onReplayIntro: () => void;
  onPlay: () => void;
  onResume: () => void;
  onPause: () => void;
  onToggleFullscreen: () => void;
  onFastTravel: (lm: MapLandmark) => void;
  onQualityChange: (q: GraphicsQuality) => void;
  onCharacterChange: (c: CharacterId) => void;
  onSettingsChange: (patch: Partial<GameSettings>) => void;
}

function headingLabel(yawDeg: number): string {
  const norm = ((yawDeg % 360) + 360) % 360;
  const dirs = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];
  const idx = Math.round(norm / 45) % 8;
  return `${dirs[idx]} ${String(Math.round((360 - norm) % 360)).padStart(3, '0')}°`;
}

export class GameHud {
  private root: HTMLElement;
  private input: InputManager;
  private callbacks: HudCallbacks;
  private settings: GameSettings;

  private loadingEl!: HTMLElement;
  private loadingFillEl!: HTMLElement;
  private loadingSubEl!: HTMLElement;
  private introEl!: HTMLElement;
  private introCaptionEl!: HTMLElement;
  private titleEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private pauseEl!: HTMLElement;
  private mapEl!: HTMLElement;
  private touchEl!: HTMLElement;

  private districtNameEl!: HTMLElement;
  private districtJpEl!: HTMLElement;
  private compassLabelEl!: HTMLElement;
  private fpsChipEl!: HTMLElement;
  private hintStripEl!: HTMLElement;
  private charBadgeNameEl!: HTMLElement;
  private charBadgeSubEl!: HTMLElement;

  private minimap!: MinimapRenderer;
  private mapOpen = false;
  private mapHitTargets: Array<{ lm: MapLandmark; sx: number; sy: number }> = [];
  private lastSnap: TelemetrySnapshot | null = null;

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

  get isMapOpen(): boolean {
    return this.mapOpen;
  }

  private buildDom(): void {
    const landmarkButtons = MAP_LANDMARKS.map(
      (lm) => `
        <button class="map-pin-btn" data-lm-id="${lm.id}" type="button">
          <span class="pin-dot" style="background:${lm.color}"></span>
          <span>${lm.label}</span>
        </button>
      `,
    ).join('');

    this.root.innerHTML = `
      <!-- Portrait Rotate Gate -->
      <div class="rotate-overlay" role="alert" aria-live="assertive">
        <svg class="rotate-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <rect x="6" y="2.5" width="12" height="19" rx="2.4"></rect>
          <line x1="10" y1="18.5" x2="14" y2="18.5"></line>
        </svg>
        <div class="rotate-title">Rotate Your Phone</div>
        <div class="rotate-sub">SHIN-AKARI is designed for full-screen horizontal landscape play.</div>
      </div>

      <!-- Loading Screen -->
      <div id="loading-screen" class="loading-screen" role="status" aria-live="polite">
        <div class="loading-title">SHIN-AKARI</div>
        <div id="loading-sub" class="loading-sub">新灯り • Loading assets…</div>
        <div class="loading-bar-track"><div id="loading-fill" class="loading-bar-fill"></div></div>
      </div>

      <!-- Opening Cinematic Flyover -->
      <div id="intro-overlay" class="intro-overlay hidden">
        <div class="cinema-bar"></div>
        <div class="intro-top" style="position:fixed;top:0;right:0;left:0;">
          <button id="btn-skip-intro" class="skip-btn" type="button">Skip Intro ›</button>
        </div>
        <div class="intro-center">
          <div class="intro-jp">新灯り区</div>
          <div class="intro-title">SHIN-AKARI</div>
          <div id="intro-caption" class="intro-caption">Akari Central Ward • Twilight</div>
        </div>
        <div class="cinema-bar"></div>
      </div>

      <!-- Horizontal Start & Character Select Screen -->
      <section id="title-screen" class="title-screen hidden" aria-label="Start and Character Selection">
        <div class="char-badge-floating">
          <div id="char-badge-name" class="char-badge-name">Aoi</div>
          <div id="char-badge-sub" class="char-badge-sub">葵 • Street Explorer</div>
        </div>
        <div class="title-panel">
          <div class="brand-lockup">
            <h1 class="brand-title">SHIN-AKARI</h1>
            <span class="brand-jp">新灯り</span>
          </div>

          <div class="control-group">
            <span class="control-label">Select Character</span>
            <div class="char-cards">
              <button id="title-char-female" class="char-card" data-char="female" type="button">
                <span class="char-name">Aoi (F)</span>
                <span class="char-role">葵 • Rigged & Animated</span>
              </button>
              <button id="title-char-male" class="char-card" data-char="male" type="button">
                <span class="char-name">Kenji (M)</span>
                <span class="char-role">健司 • Rigged & Animated</span>
              </button>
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

          <div class="title-actions">
            <button id="btn-play" class="btn-primary" type="button">Start</button>
            <button id="btn-title-fs" class="icon-btn" type="button" title="Toggle Fullscreen" aria-label="Toggle Fullscreen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="15 3 21 3 21 9"></polyline>
                <polyline points="9 21 3 21 3 15"></polyline>
                <line x1="21" y1="3" x2="14" y2="10"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            </button>
          </div>

          <div class="title-footer-links">
            <span>Phase 1 • Open District</span>
            <button id="btn-replay-intro" class="link-btn" type="button">Replay Intro</button>
          </div>
        </div>
      </section>

      <!-- Active In-Game Landscape HUD -->
      <div id="hud-layer" class="hud-layer hidden">
        <div class="hud-top">
          <div class="hud-left-cluster">
            <button id="btn-minimap" class="minimap-btn" type="button" aria-label="Open full map" title="Open Map (M)">
              <canvas id="minimap-canvas"></canvas>
              <span class="minimap-hint">Map</span>
            </button>
            <div class="district-badge">
              <span id="hud-district-name" class="district-name">Akari Scramble Crossing</span>
              <span id="hud-district-jp" class="district-jp">灯りスクランブル交差点</span>
            </div>
          </div>

          <div class="hud-right-tools">
            <span id="hud-compass-label" class="compass-chip">N 000°</span>
            <span id="hud-fps" class="fps-chip">60 FPS</span>
            <button id="btn-fullscreen" class="icon-btn" type="button" aria-label="Toggle Fullscreen" title="Fullscreen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="15 3 21 3 21 9"></polyline>
                <polyline points="9 21 3 21 3 15"></polyline>
                <line x1="21" y1="3" x2="14" y2="10"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            </button>
            <button id="btn-pause" class="icon-btn" type="button" aria-label="Settings and Pause" title="Menu (P / Esc)">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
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

      <!-- Dual-Thumb Touch Overlay -->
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

      <!-- Tappable Full-Screen Map Modal -->
      <div id="map-overlay" class="map-overlay hidden" role="dialog" aria-modal="true" aria-label="City Map">
        <div class="map-modal">
          <div class="full-map-wrap">
            <canvas id="full-map-canvas"></canvas>
          </div>
          <div class="map-sidebar">
            <div class="map-sidebar-title">
              <span>Shin-Akari Map</span>
              <button id="btn-close-map" class="icon-btn" style="width:28px;height:28px;" type="button" aria-label="Close Map">✕</button>
            </div>
            <span class="control-label">Tap to Fast Travel</span>
            <div class="map-pin-list">${landmarkButtons}</div>
          </div>
        </div>
      </div>

      <!-- Pause / Settings Overlay -->
      <div id="pause-overlay" class="pause-overlay hidden" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="settings-modal">
          <div class="modal-header">
            <span class="modal-title">Paused & Settings</span>
            <span class="modal-sub">設定</span>
          </div>

          <div class="control-group">
            <span class="control-label">Character</span>
            <div class="segmented" data-setting="character">
              <button id="pause-char-female" class="seg-btn" data-val="female" type="button">Aoi (F)</button>
              <button id="pause-char-male" class="seg-btn" data-val="male" type="button">Kenji (M)</button>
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

          <div class="title-actions">
            <button id="btn-resume" class="btn-primary" type="button">Resume</button>
          </div>

          <div class="controls-summary">
            <strong>Keyboard:</strong> WASD/Arrows move · Shift run · Space jump · M map · V camera · Drag/Click look · P/Esc menu<br />
            <strong>Touch:</strong> Left stick move (outer rim runs) · Drag right side look · Tap minimap for full map
          </div>
        </div>
      </div>
    `;

    this.loadingEl = this.root.querySelector('#loading-screen')!;
    this.loadingFillEl = this.root.querySelector('#loading-fill')!;
    this.loadingSubEl = this.root.querySelector('#loading-sub')!;
    this.introEl = this.root.querySelector('#intro-overlay')!;
    this.introCaptionEl = this.root.querySelector('#intro-caption')!;
    this.titleEl = this.root.querySelector('#title-screen')!;
    this.hudEl = this.root.querySelector('#hud-layer')!;
    this.pauseEl = this.root.querySelector('#pause-overlay')!;
    this.mapEl = this.root.querySelector('#map-overlay')!;
    this.touchEl = this.root.querySelector('#touch-layer')!;

    this.districtNameEl = this.root.querySelector('#hud-district-name')!;
    this.districtJpEl = this.root.querySelector('#hud-district-jp')!;
    this.compassLabelEl = this.root.querySelector('#hud-compass-label')!;
    this.fpsChipEl = this.root.querySelector('#hud-fps')!;
    this.hintStripEl = this.root.querySelector('#hud-hint')!;
    this.charBadgeNameEl = this.root.querySelector('#char-badge-name')!;
    this.charBadgeSubEl = this.root.querySelector('#char-badge-sub')!;

    this.minimap = new MinimapRenderer(
      this.root.querySelector('#minimap-canvas')!,
      this.root.querySelector('#full-map-canvas')!,
    );

    this.root.querySelector('#btn-skip-intro')!.addEventListener('click', () => {
      this.callbacks.onSkipIntro();
    });
    this.root.querySelector('#btn-replay-intro')!.addEventListener('click', () => {
      this.callbacks.onReplayIntro();
    });
    this.root.querySelector('#btn-play')!.addEventListener('click', () => {
      this.callbacks.onPlay();
    });
    this.root.querySelector('#btn-pause')!.addEventListener('click', () => {
      this.callbacks.onPause();
    });
    this.root.querySelector('#btn-resume')!.addEventListener('click', () => {
      this.callbacks.onResume();
    });
    this.root.querySelector('#btn-fullscreen')!.addEventListener('click', () => {
      this.callbacks.onToggleFullscreen();
    });
    this.root.querySelector('#btn-title-fs')!.addEventListener('click', () => {
      this.callbacks.onToggleFullscreen();
    });

    // Minimap & Full Map
    this.root.querySelector('#btn-minimap')!.addEventListener('click', () => {
      this.setMapOpen(true);
    });
    this.root.querySelector('#btn-close-map')!.addEventListener('click', () => {
      this.setMapOpen(false);
    });
    this.root.querySelectorAll<HTMLButtonElement>('.map-pin-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lm = MAP_LANDMARKS.find((item) => item.id === btn.dataset.lmId);
        if (lm) {
          this.setMapOpen(false);
          this.callbacks.onFastTravel(lm);
        }
      });
    });

    const fullCanvas = this.root.querySelector<HTMLCanvasElement>('#full-map-canvas')!;
    fullCanvas.addEventListener('click', (e) => {
      const rect = fullCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      for (const t of this.mapHitTargets) {
        if (Math.hypot(mx - t.sx, my - t.sy) < 20) {
          this.setMapOpen(false);
          this.callbacks.onFastTravel(t.lm);
          return;
        }
      }
    });

    // Character cards on Start Screen
    this.root.querySelectorAll<HTMLButtonElement>('.char-card').forEach((card) => {
      card.addEventListener('click', () => {
        const c = card.dataset.char as CharacterId;
        this.settings.character = c;
        this.callbacks.onCharacterChange(c);
        this.syncSettingsUI();
      });
    });

    // Segmented controls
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

  setLoadingProgress(pct: number, label: string): void {
    this.loadingFillEl.style.width = `${Math.max(4, pct)}%`;
    this.loadingSubEl.textContent = label;
  }

  setIntroCaption(text: string): void {
    this.introCaptionEl.textContent = text;
  }

  setMapOpen(open: boolean): void {
    this.mapOpen = open;
    this.mapEl.classList.toggle('hidden', !open);
    this.syncTouchVisibility();
    if (open && this.lastSnap) {
      requestAnimationFrame(() => {
        if (this.lastSnap) {
          this.mapHitTargets = this.minimap.drawFull(
            this.lastSnap.playerX,
            this.lastSnap.playerZ,
            this.lastSnap.playerYaw,
          );
        }
      });
    }
  }

  private bindTouchControls(): void {
    const joyBase = this.root.querySelector<HTMLElement>('#joystick-base')!;
    const joyKnob = this.root.querySelector<HTMLElement>('#joystick-knob')!;
    const lookZone = this.root.querySelector<HTMLElement>('#touch-look-zone')!;
    const jumpBtn = this.root.querySelector<HTMLButtonElement>('#touch-jump')!;
    const sprintBtn = this.root.querySelector<HTMLButtonElement>('#touch-sprint')!;

    const maxR = 40;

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
      const sprintFromRim = dist > maxR * 0.86;
      joyBase.classList.toggle('sprinting', sprintFromRim);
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
          joyBase.classList.remove('sprinting');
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
    this.root.querySelectorAll<HTMLButtonElement>('.char-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.char === this.settings.character);
    });
    if (this.settings.character === 'female') {
      this.charBadgeNameEl.textContent = 'Aoi';
      this.charBadgeSubEl.textContent = '葵 • Street Explorer';
    } else {
      this.charBadgeNameEl.textContent = 'Kenji';
      this.charBadgeSubEl.textContent = '健司 • Urban Runner';
    }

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
      !this.mapOpen &&
      (this.settings.showTouchControls === 'on' ||
        (this.settings.showTouchControls === 'auto' && this.input.isTouchCapable));
    this.touchEl.classList.toggle('hidden', !show);
  }

  setMode(mode: GameMode): void {
    this.currentMode = mode;
    if (mode !== 'playing') this.mapOpen = false;
    this.loadingEl.classList.toggle('hidden', mode !== 'loading');
    this.introEl.classList.toggle('hidden', mode !== 'intro');
    this.titleEl.classList.toggle('hidden', mode !== 'title');
    this.hudEl.classList.toggle('hidden', mode !== 'playing');
    this.pauseEl.classList.toggle('hidden', mode !== 'paused');
    this.mapEl.classList.toggle('hidden', !this.mapOpen);
    this.syncTouchVisibility();
  }

  updateTelemetry(snap: TelemetrySnapshot): void {
    this.lastSnap = snap;
    this.districtNameEl.textContent = snap.districtName;
    this.districtJpEl.textContent = snap.districtJp;
    this.compassLabelEl.textContent = headingLabel(snap.yawDeg);
    if (this.settings.showFps) {
      this.fpsChipEl.textContent = `${Math.round(snap.fps)} FPS`;
    }

    this.minimap.drawMini(snap.playerX, snap.playerZ, snap.yawRad, snap.playerYaw);
    if (this.mapOpen) {
      this.mapHitTargets = this.minimap.drawFull(snap.playerX, snap.playerZ, snap.playerYaw);
    }

    const hintKey = `${snap.activeDevice}-${snap.pointerLocked ? 1 : 0}`;
    if (hintKey !== this.lastDeviceHint) {
      this.lastDeviceHint = hintKey;
      if (snap.activeDevice === 'gamepad') {
        this.hintStripEl.textContent = 'L-Stick Move · LB/RT Run · A Jump · R-Stick Look · Start Menu';
      } else if (snap.activeDevice === 'touch') {
        this.hintStripEl.textContent = 'Left Stick Move · Outer Rim Runs · Tap Map to Fast Travel';
      } else {
        this.hintStripEl.textContent = snap.pointerLocked
          ? 'WASD Move · Shift Run · Space Jump · M Map · V Cam · Esc Menu'
          : 'WASD Move · Shift Run · Space Jump · M Map · Drag/Click Look · P Menu';
      }
    }
  }
}
