# SHIN-AKARI (新灯り)

A fictional, Tokyo-inspired open-world 3D action game built with **Three.js**, **Rapier 3D** (`@dimforge/rapier3d-compat`), **TypeScript**, and **Vite** — using 100% original procedural models, Canvas PBR textures, and fictional brands.

## Phase 1 Features
- **Tokyo-Inspired City Blocks (`~216m × 216m`):**
  - Akari Scramble Crossing with zebra crosswalks, diagonal scramble stripes, traffic signals, guardrails, and tactile yellow paving (`tenji-block`).
  - **Denki Electric Quarter** (glass tower + giant billboard), **Kurogane Shotengai** (walkable covered alley with `chochin` lanterns and ramen `noren`), **Akari Jinja Shrine** (elevated terrace, vermilion `Torii` gates, stone lanterns, sakura trees), and **Mizuho Park Plaza** (reflecting pool, benches, pavilion).
  - Pre-staged outer storefronts for future phases (Repair Garage, Boutique, Koban Police Box).
- **Playable Characters:** Hot-swappable **Aoi (Female)** and **Kenji (Male)** with smooth procedural idle, walk, sprint, jump, and landing animations.
- **Physics & Camera:** Rapier 3D fixed-timestep simulation with kinematic autostep character controller and spring-damped third-person orbital camera with raycast wall collision.
- **Multi-Device Controls:** Keyboard/Mouse, Mobile Touch (virtual joystick + look drag + Run/Jump buttons), and Gamepad API.
- **Graphics Settings:** `Low` / `Medium` / `High` presets persisted in `localStorage`.

## Controls
- **Keyboard & Mouse:** `WASD` / Arrows move · `Shift` sprint · `Space` jump · Drag or click to look · Scroll zoom · `V` camera distance · `P` / `Esc` menu
- **Touch (Phone / Tablet):** Left thumbstick move (outer rim sprints) · Drag right side to look · `Run` and `Jump` buttons (auto-enabled on touch devices, or toggleable in Settings)
- **Gamepad:** Left stick move · Right stick look · `A` / Cross jump · `LB` / `L3` / `RT` sprint · `Y` / Triangle camera preset · `Start` menu

## Run Locally
```bash
npm install
npm run dev
```
Vite runs with `host: true`, so phones on the same Wi-Fi network can open the printed `Network` URL directly.

## Build
```bash
npm run build
npm run preview
```

## Roadmap
1. **Phase 1:** City blocks, character, camera, controls *(complete)*
2. **Phase 2:** Fictional supercars & superbikes with Rapier physics
3. **Phase 3:** Traffic, pedestrians, visible damage, repair shop, stealing
4. **Phase 4:** Police wanted system & arcade combat (no gore)
5. **Phase 5:** Money, clothes store, missions, car/bike races
6. **Phase 6:** Day/night cycle, rain, spatial audio, soundtrack, performance polish
