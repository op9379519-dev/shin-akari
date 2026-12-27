# SHIN-AKARI (新灯り)

A fictional, Tokyo-inspired open-world 3D action game built with **Three.js**, **Rapier 3D** (`@dimforge/rapier3d-compat`), **TypeScript**, and **Vite** — using 100% free **CC0** 3D assets (Quaternius, Poly Haven) and original procedural signage/architecture. See [CREDITS.md](./CREDITS.md) for asset attribution.

## Phase 1 (Visual & Mobile Overhaul)
- **Landscape-Only Mobile Layout:** Fullscreen toggle, web app manifest (`orientation: landscape`), portrait **"Rotate Your Phone"** prompt, and ergonomic dual-thumb controls (left virtual analog stick + right-side look drag + `Run` / `Jump` arc).
- **Opening Cinematic & Character Selection:** Sweeping spline camera flyover over the district with letterbox `SHIN-AKARI` title and **Skip Intro** button, followed by a horizontal live-3D character selection screen (`Aoi` / `Kenji`) and `Low` / `Medium` / `High` graphics presets.
- **Rigged & Animated Characters (CC0 Quaternius):** `Casual2_Female.glb` (**Aoi**) and `Casual_Male.glb` (**Kenji**) driven via `THREE.AnimationMixer` (`Idle`, `Walk`, `Run`, `Jump`) with speed-matched playback and cross-fading.
- **Rotating Minimap & Tappable Full Map:** Corner radar rotates forward-up with player/camera heading; tap (or press `M`) to open the full North-up map with landmark pins and instant **Fast Travel**.
- **Realistic Tokyo-Inspired Ward (`~216m × 216m`):**
  - **Poly Haven CC0** HDRI twilight sky & IBL reflections + 512px PBR normal/roughness maps for asphalt, concrete sidewalks, and plaza pavers.
  - Multi-tier buildings with recessed glowing storefronts, angled awnings, corner pilasters, balconies, setbacks, rooftop penthouses, and **Quaternius CC0** AC units, antennas, streetlights, road signs, sculpted sakura/birch/street trees, and bushes.
  - Landmarks: **Akari Scramble Crossing**, **Denki Electric Quarter**, **Kurogane Shotengai**, **Akari Jinja Shrine**, **Mizuho Park Plaza**, Repair Garage, Boutique, and Koban police box.

## Controls
- **Keyboard & Mouse:** `WASD` / Arrows move · `Shift` run · `Space` jump · `M` map · `V` camera distance · Drag or click to look · Scroll zoom · `P` / `Esc` menu
- **Touch (Phone / Tablet):** Landscape recommended · Left thumbstick move (outer rim runs) · Drag right side to look · `Run` / `Jump` buttons · Tap minimap for full map
- **Gamepad:** Left stick move · Right stick look · `A` / Cross jump · `LB` / `L3` / `RT` run · `Y` camera preset · `Start` menu

## Run Locally
```bash
npm install
npm run dev
```

## Roadmap
1. **Phase 1:** City blocks, rigged characters, camera, controls, minimap, cinematic intro *(ready for review)*
2. **Phase 2:** Fictional supercars & superbikes with Rapier physics
3. **Phase 3:** Traffic, pedestrians, visible damage, repair shop, stealing
4. **Phase 4:** Police wanted system & arcade combat (no gore)
5. **Phase 5:** Money, clothes store, missions, car/bike races
6. **Phase 6:** Day/night cycle, rain, spatial audio, soundtrack, performance polish
