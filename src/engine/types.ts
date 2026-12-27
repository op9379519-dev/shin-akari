export type GraphicsQuality = 'low' | 'medium' | 'high';

export type CharacterId = 'female' | 'male';

export type GameMode = 'loading' | 'intro' | 'title' | 'playing' | 'paused';

export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

export interface GraphicsPreset {
  quality: GraphicsQuality;
  label: string;
  maxPixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  softShadows: boolean;
  fogNear: number;
  fogFar: number;
  useBloom: boolean;
  bloomStrength: number;
  bloomThreshold: number;
  bloomRadius: number;
  enablePointLights: boolean;
  pointLightLimit: number;
  enableOverheadWires: boolean;
  enableDetailProps: boolean;
  useHdriEnv: boolean;
  wetAsphaltSheen: number;
  exposure: number;
}

export interface GameSettings {
  quality: GraphicsQuality;
  character: CharacterId;
  sensitivity: number;
  invertY: boolean;
  showTouchControls: 'auto' | 'on' | 'off';
  showFps: boolean;
}

export interface InputState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  zoomDelta: number;
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  pausePressed: boolean;
  cameraPresetPressed: boolean;
  mapTogglePressed: boolean;
  activeDevice: InputDevice;
}

export interface DistrictInfo {
  id: string;
  name: string;
  jp: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TelemetrySnapshot {
  fps: number;
  districtName: string;
  districtJp: string;
  yawRad: number;
  yawDeg: number;
  speedMs: number;
  grounded: boolean;
  activeDevice: InputDevice;
  playerX: number;
  playerZ: number;
  playerY: number;
  playerYaw: number;
  pointerLocked: boolean;
}
