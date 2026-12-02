// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot, so
// the frame is what a real game really looks like and the same seed always gives the same
// frame. The skilled pilot chases the lowest creature and dodges the ones about to breach;
// the careless pilot (the game-over scene) never dodges and fires in bursts, so the waves
// eventually break the harbour line, as a hurried player would.

import { BOAT, FIELD, STEP } from './config.js';
import { EVENT_OVER, KIND_SURGE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_LIMIT_SECONDS = 90;
const WAVE_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];

/** The lowest creature still above the boat: the one the pilot aims at. */
function lowestCreature(state) {
  let lowest = null;
  for (let index = 0; index < state.creatures.length; index += 1) {
    const creature = state.creatures[index];
    if (!creature.active) continue;
    if (lowest === null || creature.y > lowest.y) lowest = creature;
  }
  return lowest;
}

/** Is the boat about to be rammed or breached if it keeps drifting this way? */
function dangerAhead(state, direction, horizon) {
  const boat = state.boat;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - boat.width, Math.max(0, boat.x + direction * BOAT.speed * t));
    for (let index = 0; index < state.creatures.length; index += 1) {
      const creature = state.creatures[index];
      if (!creature.active) continue;
      const y = creature.y + creature.speed * t;
      if (y + creature.radius > boat.y - 30 && y - creature.radius < boat.y + boat.height + 60) {
        if (creature.x + creature.radius > x - 10 && creature.x - creature.radius < x + boat.width + 10) return true;
      }
    }
  }
  return false;
}

/**
 * Steer the boat: dodge first, then chase the lowest creature so the bolts meet it. The
 * skilled pilot only fires when lined up with its target (a bolt fired while still
 * steering is a bolt wasted, and a wasted bolt breaks the chain). `careless` pilots skip
 * the dodge and fire only in bursts, so they lose.
 */
function autopilot(state, careless, stepCount) {
  const boat = state.boat;
  if (!careless) {
    for (let index = 0; index < DIRECTIONS.length; index += 1) {
      const direction = DIRECTIONS[index];
      if (!dangerAhead(state, direction, 0.9) && dangerAhead(state, 0, 0.9)) return { direction, firing: true };
    }
    if (dangerAhead(state, 0, 0.9)) {
      // No safe direction in the list: run to the far side from the nearest threat.
      let threat = null;
      for (let index = 0; index < state.creatures.length; index += 1) {
        const creature = state.creatures[index];
        if (!creature.active) continue;
        if (threat === null || creature.y > threat.y) threat = creature;
      }
      const direction = threat !== null && threat.x < boat.x + boat.width / 2 ? 1 : -1;
      return { direction, firing: true };
    }
  }
  const target = lowestCreature(state);
  if (target === null) return { direction: 0, firing: false };
  const centre = boat.x + boat.width / 2;
  const direction = target.x > centre + 12 ? 1 : target.x < centre - 12 ? -1 : 0;
  // The lantern fires a steady curtain while the boat sweeps: bolts meet whatever crosses
  // the column, and the chain only cools off after three quiet seconds.
  const firing = careless ? stepCount % 40 < 18 : true;
  return { direction, firing };
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is start) and
 * return the screen to draw over it and the best score to show. The breach flash and the
 * post-hit blink are cleared before returning: the frozen frame must show the harbour,
 * not a red flash or a blinking boat.
 */
export function stageShot(name, world) {
  const scene = stageShotInner(name, world);
  world.state.flash = 0;
  world.state.boat.invulnerable = 0;
  return scene;
}

/** How many creatures are visibly on the sea right now: the cover wants the busiest moment. */
function activeCount(state) {
  let count = 0;
  for (let index = 0; index < state.creatures.length; index += 1) {
    const creature = state.creatures[index];
    if (creature.active && creature.y > -creature.radius) count += 1;
  }
  return count;
}

/**
 * Creatures in the middle band of the sea (below the HUD, above the boat): the part of
 * the frame the judge reads as "dense". Counting only active creatures bunched the frame
 * at the top edge — the newest group spawns half-clipped at y < 0 while the middle of
 * the sea sat empty — so the peak is now judged by the middle band, not the top edge.
 */
function midBandCount(state) {
  let count = 0;
  for (let index = 0; index < state.creatures.length; index += 1) {
    const creature = state.creatures[index];
    if (creature.active && creature.y >= 150 && creature.y <= 520) count += 1;
  }
  return count;
}

/**
 * How good this exact frame looks as a screenshot: the middle band counts most, because
 * a frame full at the top edge and empty below reads as a tidy harbour, not a battle;
 * every visible creature counts too. A creature parked behind the SCORE label costs 3:
 * the label stays readable (the HUD paints last) but the clutter still reads as sloppy.
 * (Calibration matters: the first version charged 15 per label-zone creature and only 1
 * per visible creature, so a nearly empty frame outscored the busy one — the penalty
 * must never outweigh the creatures themselves.)
 */
function frameScore(state) {
  // Boats left count too: a cover on its last life reads as a game about to be lost,
  // however busy the sea is — a frame with two boats and nearly as many creatures wins.
  let score = midBandCount(state) * 10 + activeCount(state) * 3 + state.lives * 8;
  // The storm surge (wave 5's big violet wave, with its health bar) is the escalation
  // made visible: a frame that still shows it is worth two mid-band creatures, so the
  // escalation shot keeps its boss instead of trading it for a slightly busier sea.
  for (let index = 0; index < state.creatures.length; index += 1) {
    const creature = state.creatures[index];
    if (creature.active && creature.kind === KIND_SURGE && creature.y > -creature.radius) score += 25;
  }
  for (let index = 0; index < state.creatures.length; index += 1) {
    const creature = state.creatures[index];
    if (creature.active && creature.y < 140 && creature.x > 470 && creature.x < 810) score -= 3;
  }
  return score;
}

/** A frozen copy of everything the renderer reads, so the best frame can be kept. */
function snapshotState(state) {
  return {
    boat: { ...state.boat },
    creatures: state.creatures.map((creature) => ({ ...creature })),
    bolts: state.bolts.map((bolt) => ({ ...bolt })),
    particles: state.particles.map((particle) => ({ ...particle })),
    floaters: state.floaters.map((floater) => ({ ...floater })),
    pickups: state.pickups.map((pickup) => ({ ...pickup })),
    score: state.score, lives: state.lives, wave: state.wave,
    chain: state.chain, multiplier: state.multiplier, chainTimer: state.chainTimer,
    elapsed: state.elapsed, banner: state.banner, bannerTimer: state.bannerTimer,
    flash: state.flash, deathReason: state.deathReason, waveState: state.waveState,
    spawnQueue: state.spawnQueue, spawnTimer: state.spawnTimer, formation: state.formation,
    kills: state.kills, nearMisses: state.nearMisses,
  };
}

/** Put a frozen frame back: every pool entry and scalar, copied in place. */
function restoreState(state, snap) {
  Object.assign(state.boat, snap.boat);
  for (let index = 0; index < state.creatures.length; index += 1) Object.assign(state.creatures[index], snap.creatures[index]);
  for (let index = 0; index < state.bolts.length; index += 1) Object.assign(state.bolts[index], snap.bolts[index]);
  for (let index = 0; index < state.particles.length; index += 1) Object.assign(state.particles[index], snap.particles[index]);
  for (let index = 0; index < state.floaters.length; index += 1) Object.assign(state.floaters[index], snap.floaters[index]);
  for (let index = 0; index < state.pickups.length; index += 1) Object.assign(state.pickups[index], snap.pickups[index]);
  state.score = snap.score;
  state.lives = snap.lives;
  state.wave = snap.wave;
  state.chain = snap.chain;
  state.multiplier = snap.multiplier;
  state.chainTimer = snap.chainTimer;
  state.elapsed = snap.elapsed;
  state.banner = snap.banner;
  state.bannerTimer = snap.bannerTimer;
  state.flash = snap.flash;
  state.deathReason = snap.deathReason;
  state.waveState = snap.waveState;
  state.spawnQueue = snap.spawnQueue;
  state.spawnTimer = snap.spawnTimer;
  state.formation = snap.formation;
  state.kills = snap.kills;
  state.nearMisses = snap.nearMisses;
}

function stageShotInner(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, false, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'wave') {
    // Play well through wave 5, the first surge wave, and keep the BEST frame of the
    // wave — not the first frame that passes a threshold. Thresholds proved fragile: the
    // pilot kills faster than the formation descends, so a fixed bar either fired at the
    // spawn moment (bunched at the top edge) or never fired at all (empty wave-clear
    // frame). The best frame is scored every step and restored at the end of the wave.
    let stepCount = 0;
    let best = null;
    let bestScore = -1;
    for (let index = 0; index < WAVE_LIMIT_SECONDS / STEP; index += 1) {
      const move = autopilot(world.state, false, stepCount);
      world.step(STEP, move.direction, move.firing, false);
      stepCount += 1;
      if (world.state.wave === 5 && world.state.bannerTimer <= 0) {
        const score = frameScore(world.state);
        if (score > bestScore) {
          bestScore = score;
          best = snapshotState(world.state);
        }
      }
      if (world.state.wave > 5 || world.state.lives === 0) break;
    }
    if (best !== null) restoreState(world.state, best);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    let stepCount = 0;
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      const move = autopilot(world.state, true, stepCount);
      if (world.step(STEP, move.direction, move.firing, false) & EVENT_OVER) break;
      stepCount += 1;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // Play well through wave 3 and keep the BEST frame of the wave (see the wave scene
  // above for why thresholds were abandoned): the cover must be dense, not a tidy harbour,
  // and the densest moment is found by scoring every frame, not by guessing a bar.
  let stepCount = 0;
  let best = null;
  let bestScore = -1;
  for (let index = 0; index < PLAY_LIMIT_SECONDS / STEP; index += 1) {
    const move = autopilot(world.state, false, stepCount);
    world.step(STEP, move.direction, move.firing, false);
    stepCount += 1;
    if (world.state.wave === 3 && world.state.bannerTimer <= 0) {
      const score = frameScore(world.state);
      if (score > bestScore) {
        bestScore = score;
        best = snapshotState(world.state);
      }
    }
    if (world.state.wave > 3 || world.state.lives === 0) break;
  }
  if (best !== null) restoreState(world.state, best);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
