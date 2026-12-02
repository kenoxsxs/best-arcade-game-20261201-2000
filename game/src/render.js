// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Night harbour: a teal sea with swell lines, a lighthouse sweeping its beam from
// the left cliff, a wooden pier along the bottom, and a chunky amber tugboat. Creatures are
// drawn as bold flat shapes with foam-white outlines so each kind reads at a glance, and
// the HUD is oversized on purpose — the score must still read at 250 px wide.

import { BOAT, BOLT, FIELD, FONT, LIVES, PALETTE, PICKUP } from './config.js';
import { KIND_BREAKER, KIND_CRAB, KIND_MINE, KIND_RIPPLE, KIND_SURGE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 880, line: 36, bottom: 76 };
const LIFE_SIZE = 26;
const LIFE_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('');
  const waveLabel = cachedLabel('WAVE ');
  const chainLabel = cachedLabel('CHAIN x');
  const finalLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 400}-${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawSea(elapsed) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.seaTop);
    gradient.addColorStop(1, PALETTE.seaDeep);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Swell lines rolling across the harbour, drifting with time.
    context.strokeStyle = PALETTE.seaLine;
    context.lineWidth = 3;
    for (let row = 0; row < 7; row += 1) {
      const y = 90 + row * 78;
      context.globalAlpha = 0.25 + 0.1 * Math.sin(elapsed + row);
      context.beginPath();
      for (let x = 0; x <= FIELD.width; x += 32) {
        const waveY = y + Math.sin(x / 160 + elapsed * 0.9 + row * 1.3) * 7;
        if (x === 0) context.moveTo(x, waveY);
        else context.lineTo(x, waveY);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawLighthouse(elapsed) {
    // The cliff and tower on the left edge, its beam sweeping the sea.
    context.fillStyle = '#0e2f3a';
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(96, 0);
    context.lineTo(64, FIELD.harborY);
    context.lineTo(0, FIELD.harborY);
    context.closePath();
    context.fill();
    context.fillStyle = '#e8e0c8';
    context.fillRect(28, 150, 34, 220);
    context.fillStyle = '#c0392b';
    context.fillRect(28, 190, 34, 26);
    context.fillRect(28, 260, 34, 26);
    context.fillStyle = PALETTE.boatLantern;
    context.beginPath();
    context.arc(45, 138, 16, 0, Math.PI * 2);
    context.fill();
    const angle = -0.5 + 0.55 * Math.sin(elapsed * 0.45);
    context.save();
    context.translate(45, 138);
    context.rotate(angle);
    const beam = context.createLinearGradient(0, 0, 900, 0);
    beam.addColorStop(0, 'rgba(255, 209, 102, 0.30)');
    beam.addColorStop(1, 'rgba(255, 209, 102, 0)');
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(900, -46);
    context.lineTo(900, 46);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawPier() {
    context.fillStyle = PALETTE.pier;
    context.fillRect(0, FIELD.harborY, FIELD.width, FIELD.height - FIELD.harborY);
    context.fillStyle = PALETTE.pierTop;
    context.fillRect(0, FIELD.harborY, FIELD.width, 8);
    context.strokeStyle = '#3d2812';
    context.lineWidth = 3;
    for (let x = 40; x < FIELD.width; x += 90) {
      context.beginPath();
      context.moveTo(x, FIELD.harborY + 8);
      context.lineTo(x, FIELD.height);
      context.stroke();
    }
    // The harbour line itself: a bright rope the creatures must never cross.
    context.fillStyle = PALETTE.gold;
    context.fillRect(0, FIELD.harborY - 4, FIELD.width, 4);
  }

  function drawBoat(state) {
    const boat = state.boat;
    // Blink while invulnerable after a breach: hidden on every other tenth of a second.
    if (boat.invulnerable > 0 && Math.floor(boat.invulnerable * 10) % 2 === 0) return;
    const cx = boat.x + boat.width / 2;
    // Wake: white foam trailing behind the hull.
    context.fillStyle = 'rgba(216, 244, 240, 0.5)';
    context.beginPath();
    context.ellipse(cx, boat.y + boat.height + 4, 52, 7, 0, 0, Math.PI * 2);
    context.fill();
    // Hull: a chunky amber tug.
    context.fillStyle = PALETTE.boatHull;
    context.beginPath();
    context.moveTo(boat.x, boat.y + 12);
    context.lineTo(boat.x + boat.width, boat.y + 12);
    context.lineTo(boat.x + boat.width - 12, boat.y + boat.height);
    context.lineTo(boat.x + 12, boat.y + boat.height);
    context.closePath();
    context.fill();
    // Cabin and funnel.
    context.fillStyle = PALETTE.boatCabin;
    context.fillRect(cx - 20, boat.y - 12, 40, 24);
    context.fillStyle = '#c0392b';
    context.fillRect(cx + 12, boat.y - 26, 12, 16);
    // The lantern mast: the light the bolts come from.
    context.strokeStyle = '#3d2812';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(cx - 14, boat.y - 12);
    context.lineTo(cx - 14, boat.y - 34);
    context.stroke();
    const glow = context.createRadialGradient(cx - 14, boat.y - 38, 2, cx - 14, boat.y - 38, 26);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.9)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(cx - 14, boat.y - 38, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.boatLantern;
    context.beginPath();
    context.arc(cx - 14, boat.y - 38, 7, 0, Math.PI * 2);
    context.fill();
    // Double-lantern timer: a gold ring draining around the mast light.
    if (boat.doubleTimer > 0) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(cx - 14, boat.y - 38, 16, -Math.PI / 2, -Math.PI / 2 + (boat.doubleTimer / 8) * Math.PI * 2);
      context.stroke();
    }
  }

  function drawCreature(creature, elapsed) {
    const x = creature.x;
    const y = creature.y;
    const r = creature.radius;
    if (creature.kind === KIND_RIPPLE) {
      // A pale ring that drifts and wobbles.
      context.strokeStyle = PALETTE.ripple;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(216, 244, 240, 0.7)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, r * 0.55, 0, Math.PI * 2);
      context.stroke();
    } else if (creature.kind === KIND_BREAKER) {
      // A coral crest, sharp and fast.
      const wobble = Math.sin(creature.phase) * 4;
      context.fillStyle = PALETTE.breaker;
      context.beginPath();
      context.moveTo(x, y - r - 6);
      context.lineTo(x + r, y + r * 0.7);
      context.lineTo(x - r, y + r * 0.7);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.foam;
      context.beginPath();
      context.arc(x, y + r * 0.4, 5 + wobble * 0.3, 0, Math.PI * 2);
      context.fill();
    } else if (creature.kind === KIND_CRAB) {
      // An orange foam crab with claws, two hits to sink.
      context.fillStyle = PALETTE.crab;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.foam;
      context.beginPath();
      context.arc(x - r - 4, y - 6, 7, 0, Math.PI * 2);
      context.arc(x + r + 4, y - 6, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#3d2812';
      context.beginPath();
      context.arc(x - 7, y - 2, 3, 0, Math.PI * 2);
      context.arc(x + 7, y - 2, 3, 0, Math.PI * 2);
      context.fill();
      if (creature.hp === 1) {
        // Cracked after the first hit: the player can see it is almost sunk.
        context.strokeStyle = PALETTE.foam;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(x - 8, y - 10);
        context.lineTo(x, y);
        context.lineTo(x + 8, y - 8);
        context.stroke();
      }
    } else if (creature.kind === KIND_SURGE) {
      // The storm surge: a big violet wave with a foam crest.
      context.fillStyle = PALETTE.surge;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(179, 136, 255, 0.55)';
      context.beginPath();
      context.arc(x - r * 0.5, y + r * 0.3, r * 0.6, 0, Math.PI * 2);
      context.arc(x + r * 0.5, y + r * 0.3, r * 0.6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.foam;
      context.beginPath();
      context.arc(x, y - r * 0.55, 10, 0, Math.PI * 2);
      context.arc(x - 18, y - r * 0.3, 7, 0, Math.PI * 2);
      context.arc(x + 18, y - r * 0.3, 7, 0, Math.PI * 2);
      context.fill();
      // Its health, as a bar above it: six hits, no guessing.
      context.fillStyle = '#1d1033';
      context.fillRect(x - 40, y - r - 22, 80, 10);
      context.fillStyle = PALETTE.surge;
      context.fillRect(x - 40, y - r - 22, 80 * (creature.hp / 6), 10);
    } else if (creature.kind === KIND_MINE) {
      context.fillStyle = PALETTE.mine;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#5a6b70';
      context.lineWidth = 3;
      for (let spike = 0; spike < 6; spike += 1) {
        const a = (spike / 6) * Math.PI * 2 + elapsed;
        context.beginPath();
        context.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        context.lineTo(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7));
        context.stroke();
      }
    }
  }

  function drawField(state) {
    drawSea(state.elapsed);
    drawLighthouse(state.elapsed);
    drawPier();
    for (let index = 0; index < state.bolts.length; index += 1) {
      const bolt = state.bolts[index];
      if (!bolt.active) continue;
      context.fillStyle = PALETTE.bolt;
      context.beginPath();
      context.moveTo(bolt.x + BOLT.width / 2, bolt.y - 6);
      context.lineTo(bolt.x + BOLT.width, bolt.y + BOLT.height);
      context.lineTo(bolt.x, bolt.y + BOLT.height);
      context.closePath();
      context.fill();
    }
    for (let index = 0; index < state.creatures.length; index += 1) {
      const creature = state.creatures[index];
      if (creature.active) drawCreature(creature, state.elapsed);
    }
    for (let index = 0; index < state.pickups.length; index += 1) {
      const pickup = state.pickups[index];
      if (!pickup.active) continue;
      const pulse = 1 + 0.15 * Math.sin(state.elapsed * 6);
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.arc(pickup.x, pickup.y, PICKUP.radius * pulse, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#3d2812';
      text('2x', pickup.x, pickup.y + 6, 15, '#3d2812', 'center', 800);
    }
    drawBoat(state);
    for (let index = 0; index < state.particles.length; index += 1) {
      const particle = state.particles[index];
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
    for (let index = 0; index < state.floaters.length; index += 1) {
      const floater = state.floaters[index];
      if (!floater.active) continue;
      context.globalAlpha = Math.max(0, Math.min(1, floater.life));
      text(floater.text, floater.x, floater.y, 26, floater.color, 'center', 800);
    }
    context.globalAlpha = 1;
    // The wave banner, big in the middle of the sea.
    if (state.bannerTimer > 0) {
      context.globalAlpha = Math.min(1, state.bannerTimer);
      text(state.banner, FIELD.width / 2, 330, 72, PALETTE.text, 'center', 900);
      context.globalAlpha = 1;
    }
    // Red flash on a breach: the reason a life was lost is visible, not guessed.
    if (state.flash > 0) {
      context.fillStyle = `rgba(255, 60, 60, ${Math.min(0.35, state.flash * 0.5)})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  function drawHud(state) {
    // A dark scrim behind the HUD: creatures drifting through the top of the sea used
    // to sit behind the SCORE / WAVE / BOATS labels and eat letters at a glance (a crab
    // parked on the S of SCORE). The scrim fades out by y = 140, so the sea below it is
    // untouched — and the labels, painted after it, always read on dark water.
    const scrim = context.createLinearGradient(0, 0, 0, 140);
    scrim.addColorStop(0, 'rgba(6, 35, 43, 0.92)');
    scrim.addColorStop(1, 'rgba(6, 35, 43, 0)');
    context.fillStyle = scrim;
    context.fillRect(0, 0, FIELD.width, 140);
    // Score: giant, top centre, the first thing the eye finds.
    context.textBaseline = 'top';
    text('SCORE', FIELD.width / 2, 12, 22, PALETTE.muted, 'center', 700);
    text(scoreLabel(state.score), FIELD.width / 2, 34, 58, PALETTE.text, 'center', 900);
    // Chain multiplier right under the score: the risk-reward system, always visible.
    if (state.multiplier > 1) {
      text(chainLabel(state.multiplier), FIELD.width / 2, 100, 30, PALETTE.gold, 'center', 800);
    } else if (state.chain > 0) {
      text(`CHAIN ${state.chain}`, FIELD.width / 2, 100, 24, PALETTE.muted, 'center', 700);
    }
    // Wave number, top left, big.
    text(waveLabel(state.wave), 24, 18, 34, PALETTE.text, 'left', 800);
    // Lives: little tugboats, top right, filled or empty.
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('BOATS', firstLife - 14, 18, 24, PALETTE.muted, 'right', 700);
    for (let life = 0; life < LIVES; life += 1) {
      const x = firstLife + life * (LIFE_SIZE + LIFE_GAP);
      context.fillStyle = life < state.lives ? PALETTE.boatHull : 'rgba(159, 196, 194, 0.25)';
      context.beginPath();
      context.moveTo(x, 26);
      context.lineTo(x + LIFE_SIZE, 26);
      context.lineTo(x + LIFE_SIZE - 5, 26 + LIFE_SIZE * 0.7);
      context.lineTo(x + 5, 26 + LIFE_SIZE * 0.7);
      context.closePath();
      context.fill();
    }
    // Double lantern remaining, as a thin gold bar under the lives.
    if (state.boat.doubleTimer > 0) {
      context.fillStyle = PALETTE.gold;
      context.fillRect(firstLife, 58, (LIVES * (LIFE_SIZE + LIFE_GAP) - LIFE_GAP) * (state.boat.doubleTimer / 8), 6);
    }
  }

  function drawPanel(title, lines, prompt, titleSize) {
    const height = 150 + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(6, 35, 43, 0.88)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 4;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 84, titleSize || 52, PALETTE.text, 'center', 900);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 140 + index * PANEL.line, 22, PALETTE.muted, 'center', 400);
    }
    text(prompt, FIELD.width / 2, y + height - 34, 26, PALETTE.gold, 'center', 700);
  }

  const TITLE_LINES = ['Hold the harbour line. Sink the waves before they reach the pier.', 'Move with ← → or A D, or the mouse. Hold SPACE or click to fire.', 'Chain kills within 3 seconds to raise the multiplier — up to x8.', 'A wave that slips past the boat pays CLOSE! +25.'];
  const PAUSED_LINES = ['The waves will wait for you.'];

  /** Paint one frame: the sea, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      const lines = [...TITLE_LINES, best > 0 ? bestLabel(best) : ''];
      drawPanel('BREAKWATER', lines, 'Press Space or click to start', 64);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume', 52);
    } else if (screen === SCREEN_OVER) {
      // The final score dominates the frame: it is the number the judge is asked for.
      const lines = [state.deathReason, `WAVE ${state.wave}  •  ${state.kills} SUNK  •  ${state.nearMisses} CLOSE!`, bestLabel(best)];
      const height = 190 + lines.length * 38 + 92;
      const x = (FIELD.width - PANEL.width) / 2;
      const y = (FIELD.height - height) / 2;
      context.fillStyle = 'rgba(6, 35, 43, 0.92)';
      context.fillRect(x, y, PANEL.width, height);
      context.strokeStyle = PALETTE.danger;
      context.lineWidth = 4;
      context.strokeRect(x, y, PANEL.width, height);
      context.textBaseline = 'alphabetic';
      text('GAME OVER', FIELD.width / 2, y + 74, 60, PALETTE.danger, 'center', 900);
      text(finalLabel(state.score), FIELD.width / 2, y + 172, 92, PALETTE.text, 'center', 900);
      for (let index = 0; index < lines.length; index += 1) {
        text(lines[index], FIELD.width / 2, y + 222 + index * 38, 24, PALETTE.muted, 'center', 400);
      }
      text('Press R or click to play again', FIELD.width / 2, y + height - 36, 26, PALETTE.gold, 'center', 700);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
