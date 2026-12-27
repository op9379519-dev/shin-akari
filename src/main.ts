import './style.css';
import { ShinAkariGame } from './game.ts';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const uiRoot = document.getElementById('ui-root') as HTMLElement | null;

if (canvas && uiRoot) {
  const game = new ShinAkariGame(canvas, uiRoot);
  game.init().catch((err) => {
    console.error('Failed to initialize Shin-Akari:', err);
    uiRoot.innerHTML = `<div class="loading-screen"><div class="loading-title">SHIN-AKARI</div><div class="loading-sub">Failed to start WebGL / Rapier physics. Check console for details.</div></div>`;
  });
}
