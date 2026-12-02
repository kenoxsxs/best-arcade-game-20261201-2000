// BREAKWATER — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. Palette: night harbour — deep teal sea, warm amber lantern light,
// coral-white wave creatures. Nothing here is neon space; the thumbnail reads as a harbour.

export const FIELD = { width: 1280, height: 720, harborY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BOAT = {
  width: 84,
  height: 30,
  speed: 680,
  invulnerable: 2.0,
  fireInterval: 0.12,
  doubleFireInterval: 0.07,
  doubleSeconds: 8,
};

export const LIVES = 3;

/** The four wave creatures. Each pays a different base score and behaves differently. */
export const CREATURE = {
  ripple: { radius: 17, hp: 1, speed: 48, speedPerWave: 5, score: 10 },
  breaker: { radius: 19, hp: 1, speed: 118, speedPerWave: 7, score: 20, zigzag: 130 },
  crab: { radius: 23, hp: 2, speed: 44, speedPerWave: 4, score: 40, sidestep: 70, mineEvery: 2.6 },
  surge: { radius: 46, hp: 6, speed: 30, speedPerWave: 2, score: 150, spawnEvery: 3.0 },
};

export const BOLT = { width: 12, height: 22, speed: 920 };
export const MINE = { radius: 10, speed: 120, score: 15 };
export const PICKUP = { radius: 14, speed: 95 };

/** Chain combo: every 5 chained kills raise the multiplier by 1, up to x8. */
export const CHAIN = { perMultiplier: 5, maxMultiplier: 8 };
export const NEAR_MISS = { distance: 46, bonus: 25 };
export const WAVE_CLEAR_BONUS = 100;

/** How many of each thing can exist at once; the pools are allocated once, at boot. */
export const POOL = { creature: 56, bolt: 40, particle: 120, floater: 18, pickup: 8 };

export const PALETTE = {
  backdrop: '#06232b',
  seaTop: '#0a3a44',
  seaDeep: '#06232b',
  seaLine: '#1d7a8c',
  foam: '#d8f4f0',
  pier: '#5a3d24',
  pierTop: '#7a5636',
  boatHull: '#f2a541',
  boatCabin: '#ffe9b8',
  boatLantern: '#ffd166',
  bolt: '#ffd166',
  ripple: '#7fd8d0',
  breaker: '#ff7a5c',
  crab: '#ff9e4f',
  surge: '#b388ff',
  mine: '#9fb3b8',
  text: '#f4fbfa',
  muted: '#9fc4c2',
  danger: '#ff5c5c',
  panel: '#0b2e38',
  gold: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'breakwater.best';
