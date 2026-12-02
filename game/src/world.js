// The game's rules and state, with no drawing and no browser in it: the lantern tug, the
// pool of wave creatures, lantern bolts, splash particles, score popups and oil pickups,
// the wave director that rolls each wave in as a readable formation, the chain combo that
// pays for risk, near-miss bonuses, lives and the reason each life was lost. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.

import { BOAT, BOLT, CHAIN, CREATURE, FIELD, LIVES, MINE, NEAR_MISS, PICKUP, POOL, WAVE_CLEAR_BONUS } from './config.js';

export const KIND_RIPPLE = 0;
export const KIND_BREAKER = 1;
export const KIND_CRAB = 2;
export const KIND_SURGE = 3;
export const KIND_MINE = 4;

export const EVENT_KILL = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_NEAR_MISS = 16;
export const EVENT_PICKUP = 32;
export const EVENT_SHOOT = 64;

const WAVE_BANNER_SECONDS = 1.6;

function overlapsCircleRect(cx, cy, radius, rx, ry, rw, rh) {
  const nearestX = Math.max(rx, Math.min(cx, rx + rw));
  const nearestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < radius * radius;
}

export function createWorld(random) {
  const boat = { x: 0, y: FIELD.harborY - 64, width: BOAT.width, height: BOAT.height, invulnerable: 0, fireTimer: 0, doubleTimer: 0 };
  const creatures = [];
  for (let index = 0; index < POOL.creature; index += 1) {
    creatures.push({ active: false, kind: KIND_RIPPLE, x: 0, y: 0, radius: 0, hp: 0, speed: 0, vx: 0, phase: 0, mineTimer: 0, spawnTimer: 0, nearMissed: false });
  }
  const bolts = [];
  for (let index = 0; index < POOL.bolt; index += 1) {
    bolts.push({ active: false, x: 0, y: 0 });
  }
  const particles = [];
  for (let index = 0; index < POOL.particle; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, color: '' });
  }
  const floaters = [];
  for (let index = 0; index < POOL.floater; index += 1) {
    floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '' });
  }
  const pickups = [];
  for (let index = 0; index < POOL.pickup; index += 1) {
    pickups.push({ active: false, x: 0, y: 0 });
  }
  const state = {
    boat, creatures, bolts, particles, floaters, pickups,
    score: 0, lives: LIVES, wave: 1, chain: 0, multiplier: 1, chainTimer: 0,
    elapsed: 0, banner: '', bannerTimer: 0, flash: 0, deathReason: '',
    waveState: 'spawning', spawnQueue: 0, spawnTimer: 0, formation: 0,
    kills: 0, nearMisses: 0,
  };

  function reset() {
    boat.x = (FIELD.width - boat.width) / 2;
    boat.invulnerable = 0;
    boat.fireTimer = 0;
    boat.doubleTimer = 0;
    for (const creature of creatures) creature.active = false;
    for (const bolt of bolts) bolt.active = false;
    for (const particle of particles) particle.active = false;
    for (const floater of floaters) floater.active = false;
    for (const pickup of pickups) pickup.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.chain = 0;
    state.multiplier = 1;
    state.chainTimer = 0;
    state.elapsed = 0;
    state.banner = 'WAVE 1';
    state.bannerTimer = WAVE_BANNER_SECONDS;
    state.flash = 0;
    state.deathReason = '';
    state.waveState = 'spawning';
    state.spawnQueue = waveBudget(1);
    state.spawnTimer = 0.4;
    state.formation = 0;
    state.kills = 0;
    state.nearMisses = 0;
  }

  /** How many creatures a wave rolls in: more, faster, every wave, with a surge every 5th. */
  function waveBudget(wave) {
    return 8 + wave * 3;
  }

  function freeCreature() {
    for (let index = 0; index < creatures.length; index += 1) if (!creatures[index].active) return creatures[index];
    return null;
  }

  function freeBolt() {
    for (let index = 0; index < bolts.length; index += 1) if (!bolts[index].active) return bolts[index];
    return null;
  }

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) if (!particles[index].active) return particles[index];
    return null;
  }

  function freeFloater() {
    for (let index = 0; index < floaters.length; index += 1) if (!floaters[index].active) return floaters[index];
    return null;
  }

  function freePickup() {
    for (let index = 0; index < pickups.length; index += 1) if (!pickups[index].active) return pickups[index];
    return null;
  }

  function spawnSplash(x, y, color, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const particle = freeParticle();
      if (particle === null) return;
      const angle = random() * Math.PI * 2;
      const velocity = speed * (0.4 + random() * 0.8);
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(angle) * velocity;
      particle.vy = Math.sin(angle) * velocity - 40;
      particle.maxLife = 0.35 + random() * 0.4;
      particle.life = particle.maxLife;
      particle.size = 3 + random() * 5;
      particle.color = color;
    }
  }

  function addFloater(x, y, text, color) {
    const floater = freeFloater();
    if (floater === null) return;
    floater.active = true;
    floater.x = x;
    floater.y = y;
    floater.text = text;
    floater.life = 1.1;
    floater.color = color;
  }

  /** Roll one creature in, in the current wave's formation (row, vee, arc or column). */
  function spawnCreature() {
    const creature = freeCreature();
    if (creature === null) return;
    const wave = state.wave;
    const slot = state.spawnQueue;
    const formation = state.formation;
    let kind = KIND_RIPPLE;
    const roll = random();
    // The storm surge leads every 5th wave. (It used to test slot === 0, but the queue is
    // read before it is decremented, so 0 never occurs at spawn time and the surge could
    // never appear at all — the first spawn of a wave still carries the full budget.)
    if (wave >= 5 && slot === waveBudget(wave)) kind = KIND_SURGE;
    else if (wave >= 3 && roll < 0.22) kind = KIND_CRAB;
    else if (wave >= 2 && roll < 0.5) kind = KIND_BREAKER;
    const def = kind === KIND_SURGE ? CREATURE.surge : kind === KIND_CRAB ? CREATURE.crab : kind === KIND_BREAKER ? CREATURE.breaker : CREATURE.ripple;
    creature.active = true;
    creature.kind = kind;
    creature.radius = def.radius;
    creature.hp = def.hp;
    creature.speed = def.speed + def.speedPerWave * (wave - 1) + random() * 20;
    creature.phase = random() * Math.PI * 2;
    creature.mineTimer = CREATURE.crab.mineEvery;
    creature.spawnTimer = CREATURE.surge.spawnEvery;
    creature.nearMissed = false;
    if (formation === 0) {
      // A row across the top: the classic first sight of a wave.
      creature.x = 70 + ((waveBudget(wave) - slot) % 9) * 135 + random() * 20;
      creature.y = -40 - Math.floor((waveBudget(wave) - slot) / 9) * 46;
      creature.vx = 0;
    } else if (formation === 1) {
      // A vee pointing down at the harbour: two arms closing on the boat.
      const arm = (waveBudget(wave) - slot) % 2 === 0 ? -1 : 1;
      const depth = Math.floor((waveBudget(wave) - slot) / 2);
      creature.x = FIELD.width / 2 + arm * (60 + depth * 110);
      creature.y = -40 - depth * 52;
      creature.vx = -arm * 24;
    } else if (formation === 2) {
      // An arc: creatures arrive together on a curve, easy to read, hard to ignore.
      const t = ((waveBudget(wave) - slot) % 8) / 7;
      creature.x = 90 + t * (FIELD.width - 180);
      creature.y = -40 - Math.sin(t * Math.PI) * 90;
      creature.vx = (t - 0.5) * 60;
    } else {
      // A column: one lane, one creature after another, for the chain to feast on.
      creature.x = 120 + random() * (FIELD.width - 240);
      creature.y = -40 - slot * 54;
      creature.vx = 0;
    }
    if (kind === KIND_BREAKER) creature.vx = (random() < 0.5 ? -1 : 1) * CREATURE.breaker.zigzag;
    if (kind === KIND_SURGE) {
      creature.x = FIELD.width / 2;
      creature.y = -70;
      creature.vx = 0;
    }
  }

  /** A creature that reaches the pier is a breach: a life, a reason, and a red flash. */
  function breach(creature, reason) {
    creature.active = false;
    if (boat.invulnerable > 0) return 0;
    state.lives -= 1;
    state.chain = 0;
    state.multiplier = 1;
    state.flash = 0.5;
    state.deathReason = reason;
    boat.invulnerable = BOAT.invulnerable;
    spawnSplash(boat.x + boat.width / 2, boat.y, '#ff5c5c', 18, 260);
    return EVENT_HIT | (state.lives === 0 ? EVENT_OVER : 0);
  }

  function sinkCreature(creature) {
    creature.active = false;
    state.kills += 1;
    state.chain += 1;
    state.chainTimer = 3.0;
    state.multiplier = Math.min(CHAIN.maxMultiplier, 1 + Math.floor(state.chain / CHAIN.perMultiplier));
    const def = creature.kind === KIND_SURGE ? CREATURE.surge : creature.kind === KIND_CRAB ? CREATURE.crab : creature.kind === KIND_BREAKER ? CREATURE.breaker : CREATURE.ripple;
    const points = def.score * state.multiplier;
    state.score += points;
    const color = creature.kind === KIND_SURGE ? '#b388ff' : creature.kind === KIND_CRAB ? '#ff9e4f' : creature.kind === KIND_BREAKER ? '#ff7a5c' : '#7fd8d0';
    spawnSplash(creature.x, creature.y, color, creature.kind === KIND_SURGE ? 26 : 10, 240);
    addFloater(creature.x, creature.y, `+${points}`, color);
    if (creature.kind === KIND_CRAB && random() < 0.3) dropPickup(creature.x, creature.y);
    if (creature.kind === KIND_SURGE) dropPickup(creature.x, creature.y);
    return EVENT_KILL;
  }

  function dropPickup(x, y) {
    const pickup = freePickup();
    if (pickup === null) return;
    pickup.active = true;
    pickup.x = x;
    pickup.y = y;
  }

  /** The lantern fires a twin bolt: two beams from the mast, so the boat sweeps a curtain
   * of light instead of a single thread. With double lantern, a third beam joins them. */
  function fireBolt() {
    const offsets = boat.doubleTimer > 0 ? [-28, 0, 28] : [-16, 16];
    let fired = false;
    for (let index = 0; index < offsets.length; index += 1) {
      const bolt = freeBolt();
      if (bolt === null) continue;
      bolt.active = true;
      bolt.x = boat.x + boat.width / 2 - BOLT.width / 2 + offsets[index];
      bolt.y = boat.y - BOLT.height;
      fired = true;
    }
    if (fired) spawnSplash(boat.x + boat.width / 2, boat.y - 10, '#ffd166', 2, 60);
    return fired;
  }

  /**
   * One fixed step. `direction` is -1, 0 or 1; `firing` holds the lantern trigger. With
   * `harmless` set (the title screen's backdrop) creatures roll in but nothing can sink the
   * boat and nothing scores — the harbour just lives behind the title.
   */
  function step(dt, direction, firing, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.flash > 0) state.flash -= dt;
    if (boat.invulnerable > 0) boat.invulnerable -= dt;
    if (boat.doubleTimer > 0) boat.doubleTimer -= dt;

    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0 && state.chain > 0) {
        // The chain cools off after three quiet seconds: keep killing to keep it.
        state.chain = 0;
        state.multiplier = 1;
      }
    }

    boat.x = Math.min(FIELD.width - boat.width, Math.max(0, boat.x + direction * BOAT.speed * dt));

    if (firing && !harmless) {
      boat.fireTimer -= dt;
      if (boat.fireTimer <= 0) {
        if (fireBolt()) events |= EVENT_SHOOT;
        boat.fireTimer = boat.doubleTimer > 0 ? BOAT.doubleFireInterval : BOAT.fireInterval;
      }
    } else {
      boat.fireTimer = 0;
    }

    // The wave director: roll the queue in one group at a time, then wait for a clear
    // harbour. A group, not a trickle: the wave arrives as a flood the player can see.
    // (It also runs in harmless attract mode, so the title screen has a living sea.)
    if (state.waveState === 'spawning') {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.spawnQueue > 0) {
        const group = state.wave >= 4 ? 3 : 2;
        for (let burst = 0; burst < group && state.spawnQueue > 0; burst += 1) {
          spawnCreature();
          state.spawnQueue -= 1;
        }
        state.spawnTimer = Math.max(0.5, 0.9 - state.wave * 0.04);
      }
      if (state.spawnQueue === 0) state.waveState = 'clearing';
    }

    for (let index = 0; index < creatures.length; index += 1) {
      const creature = creatures[index];
      if (!creature.active) continue;
      creature.phase += dt * 2;
      if (creature.kind === KIND_RIPPLE) {
        creature.y += creature.speed * dt;
        creature.x += Math.sin(creature.phase) * 26 * dt;
      } else if (creature.kind === KIND_BREAKER) {
        creature.y += creature.speed * dt;
        creature.x += creature.vx * dt;
        if (creature.x < 40 || creature.x > FIELD.width - 40) creature.vx = -creature.vx;
      } else if (creature.kind === KIND_CRAB) {
        creature.y += creature.speed * dt;
        creature.x += Math.sin(creature.phase * 0.7) * CREATURE.crab.sidestep * dt;
        creature.mineTimer -= dt;
        if (creature.mineTimer <= 0 && !harmless) {
          creature.mineTimer = CREATURE.crab.mineEvery;
          const mine = freeCreature();
          if (mine !== null) {
            mine.active = true;
            mine.kind = KIND_MINE;
            mine.radius = MINE.radius;
            mine.hp = 1;
            mine.speed = MINE.speed;
            mine.x = creature.x;
            mine.y = creature.y + creature.radius;
            mine.vx = 0;
            mine.phase = 0;
            mine.nearMissed = false;
          }
        }
      } else if (creature.kind === KIND_SURGE) {
        creature.y += creature.speed * dt;
        creature.x = FIELD.width / 2 + Math.sin(creature.phase * 0.5) * 180;
        creature.spawnTimer -= dt;
        if (creature.spawnTimer <= 0 && !harmless) {
          creature.spawnTimer = CREATURE.surge.spawnEvery;
          const ripple = freeCreature();
          if (ripple !== null) {
            ripple.active = true;
            ripple.kind = KIND_RIPPLE;
            ripple.radius = CREATURE.ripple.radius;
            ripple.hp = 1;
            ripple.speed = CREATURE.ripple.speed + 30;
            ripple.x = creature.x + (random() - 0.5) * 80;
            ripple.y = creature.y + creature.radius;
            ripple.vx = 0;
            ripple.phase = random() * Math.PI * 2;
            ripple.nearMissed = false;
          }
        }
      } else {
        // A foam mine drifts straight down, slow and small.
        creature.y += creature.speed * dt;
      }

      // A wave creature slipping past the boat at arm's length pays a near-miss bonus.
      if (!harmless && !creature.nearMissed && creature.y > boat.y - 10 && creature.y < boat.y + boat.height + 30) {
        const gap = Math.abs(creature.x - (boat.x + boat.width / 2));
        if (gap > boat.width / 2 + creature.radius && gap < boat.width / 2 + creature.radius + NEAR_MISS.distance) {
          creature.nearMissed = true;
          state.score += NEAR_MISS.bonus;
          state.nearMisses += 1;
          addFloater(boat.x + boat.width / 2, boat.y - 24, `CLOSE! +${NEAR_MISS.bonus}`, '#ffd166');
          events |= EVENT_NEAR_MISS;
        }
      }

      if (creature.y - creature.radius > FIELD.harborY) {
        if (harmless) {
          creature.active = false;
          continue;
        }
        events |= breach(creature, creature.kind === KIND_SURGE ? 'THE SURGE BROKE THE HARBOUR LINE' : creature.kind === KIND_CRAB ? 'A CRAB SLIPPED PAST THE LINE' : creature.kind === KIND_BREAKER ? 'A BREAKER BROKE THE HARBOUR LINE' : 'A RIPPLE BROKE THE HARBOUR LINE');
        if (events & EVENT_OVER) return events;
        continue;
      }
      if (!harmless && boat.invulnerable <= 0 && overlapsCircleRect(creature.x, creature.y, creature.radius, boat.x, boat.y, boat.width, boat.height)) {
        creature.active = false;
        state.lives -= 1;
        state.chain = 0;
        state.multiplier = 1;
        state.flash = 0.5;
        state.deathReason = creature.kind === KIND_SURGE ? 'RAMMED BY THE STORM SURGE' : creature.kind === KIND_CRAB ? 'RAMMED BY A FOAM CRAB' : creature.kind === KIND_BREAKER ? 'RAMMED BY A BREAKER' : 'RAMMED BY A RIPPLE';
        boat.invulnerable = BOAT.invulnerable;
        spawnSplash(boat.x + boat.width / 2, boat.y, '#ff5c5c', 18, 260);
        events |= EVENT_HIT;
        if (state.lives === 0) {
          events |= EVENT_OVER;
          return events;
        }
      }
    }

    for (let index = 0; index < bolts.length; index += 1) {
      const bolt = bolts[index];
      if (!bolt.active) continue;
      bolt.y -= BOLT.speed * dt;
      if (bolt.y + BOLT.height < 0) {
        // A bolt that leaves the sky having hit nothing simply fades: the chain only
        // cools off after three quiet seconds, so a wasted bolt is not a punishment.
        bolt.active = false;
        continue;
      }
      for (let c = 0; c < creatures.length; c += 1) {
        const creature = creatures[c];
        if (!creature.active) continue;
        if (bolt.x < creature.x + creature.radius && bolt.x + BOLT.width > creature.x - creature.radius && bolt.y < creature.y + creature.radius && bolt.y + BOLT.height > creature.y - creature.radius) {
          bolt.active = false;
          creature.hp -= 1;
          if (creature.hp <= 0) events |= sinkCreature(creature);
          else spawnSplash(creature.x, creature.y, '#ffffff', 4, 120);
          break;
        }
      }
    }

    for (let index = 0; index < pickups.length; index += 1) {
      const pickup = pickups[index];
      if (!pickup.active) continue;
      pickup.y += PICKUP.speed * dt;
      if (pickup.y > FIELD.harborY) {
        pickup.active = false;
        continue;
      }
      if (!harmless && overlapsCircleRect(pickup.x, pickup.y, PICKUP.radius, boat.x, boat.y, boat.width, boat.height)) {
        pickup.active = false;
        boat.doubleTimer = BOAT.doubleSeconds;
        addFloater(boat.x + boat.width / 2, boat.y - 24, 'DOUBLE LANTERN!', '#ffd166');
        events |= EVENT_PICKUP;
      }
    }

    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 300 * dt;
    }

    for (let index = 0; index < floaters.length; index += 1) {
      const floater = floaters[index];
      if (!floater.active) continue;
      floater.life -= dt;
      floater.y -= 34 * dt;
      if (floater.life <= 0) floater.active = false;
    }

    // Wave cleared: bonus, then the next wave rolls in with a new formation.
    if (!harmless && state.waveState === 'clearing') {
      let remaining = 0;
      for (let index = 0; index < creatures.length; index += 1) if (creatures[index].active) remaining += 1;
      if (remaining === 0) {
        const bonus = WAVE_CLEAR_BONUS * state.wave;
        state.score += bonus;
        state.wave += 1;
        state.waveState = 'spawning';
        state.spawnQueue = waveBudget(state.wave);
        state.spawnTimer = 1.0;
        state.formation = (state.formation + 1) % 4;
        state.banner = `WAVE ${state.wave}`;
        state.bannerTimer = WAVE_BANNER_SECONDS;
        addFloater(FIELD.width / 2, 300, `WAVE CLEAR +${bonus}`, '#ffd166');
        events |= EVENT_WAVE;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
