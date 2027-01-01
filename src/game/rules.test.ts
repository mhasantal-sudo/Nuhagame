import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANE_X,
  PLAYER_BASE_HEIGHT,
  PLAYER_ROLL_HEIGHT,
  BASE_MULTIPLIER_START,
  clampLane,
  computeScoreIncrement,
  computeSpeed,
  evaluateObstacleCollision,
  findSafeLaneAtZ,
  formatScore,
  getBiomeSpeedBonus,
  getEffectiveMultiplier,
  getGroundLabel,
  loadSavedProgress,
  LOCATION_DISTANCE,
  MAX_SPEED,
  pickTrackPattern,
  PLACES,
  getPlaceForDistance,
  resolveCrashOutcome,
  saveProgress,
} from './rules';
import type { ObstacleEntity } from './types';

function makeObs(overrides: Partial<ObstacleEntity>): ObstacleEntity {
  return {
    id: 1,
    kind: 'train_holiday',
    lane: 1,
    z: -10,
    length: 12,
    width: 2.25,
    height: 3.15,
    clearanceY: 0,
    speed: 0,
    ...overrides,
  };
}

test('clampLane bounds lane indices to 0, 1, 2', () => {
  assert.equal(clampLane(-3), 0);
  assert.equal(clampLane(0), 0);
  assert.equal(clampLane(1), 1);
  assert.equal(clampLane(2), 2);
  assert.equal(clampLane(9), 2);
});

test('scoring respects base multiplier and x2 power-up', () => {
  assert.equal(getEffectiveMultiplier(BASE_MULTIPLIER_START, 0), 17);
  assert.equal(getEffectiveMultiplier(BASE_MULTIPLIER_START, 5), 34);
  const s1 = computeScoreIncrement(10, 17, 0);
  const s2 = computeScoreIncrement(10, 17, 5);
  assert.ok(s2 > s1);
  assert.equal(Math.round(s2), Math.round(s1 * 2));
  assert.equal(formatScore(9321), '009321');
});

test('speed ramps smoothly and caps at max speed', () => {
  const s0 = computeSpeed(0);
  const s20 = computeSpeed(20);
  const s999 = computeSpeed(999);
  assert.ok(s20 > s0);
  assert.equal(s999, MAX_SPEED);
});

test('low barrier is avoided when jumping over it and crashes when running into it', () => {
  const barrier = makeObs({ kind: 'low_barrier', length: 0.9, height: 1.15, z: -10 });

  const hit = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 0, z: -10, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    barrier
  );
  assert.equal(hit.type, 'crash');

  const cleared = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 1.25, z: -10, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    barrier
  );
  assert.equal(cleared.type, 'none');
});

test('high barrier is cleared when sliding under it and crashes when standing', () => {
  const high = makeObs({ kind: 'high_barrier', length: 0.9, height: 2.3, clearanceY: 1.05, z: -10 });

  const hit = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 0, z: -10, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    high
  );
  assert.equal(hit.type, 'crash');

  const slide = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 0, z: -10, vy: 0, rolling: true, height: PLAYER_ROLL_HEIGHT },
    high
  );
  assert.equal(slide.type, 'none');
});

test('ramp train supports climbing smoothly onto roof', () => {
  const ramp = makeObs({ kind: 'train_ramp', length: 15, height: 3.05, z: -10, hasRamp: true });
  // Near front of ramp (front edge is -2.5)
  const res = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 0.2, z: -3.2, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    ramp
  );
  assert.equal(res.type, 'top');
  assert.ok(res.surfaceY > 0 && res.surfaceY < 3.05);
});

test('train side graze produces stumble instead of instant crash', () => {
  const train = makeObs({ kind: 'train_holiday', lane: 1, z: -10, length: 12, width: 2.25 });
  // Slightly overlapping the right edge past the front
  const res = evaluateObstacleCollision(
    { lane: 2, x: 1.28, y: 0, z: -10, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    train
  );
  assert.equal(res.type, 'stumble');
});

test('hoverboard absorbs crash and 3 hits trigger gameover', () => {
  const saved = resolveCrashOutcome({ boardRemaining: 8, invulnerableTimer: 0, stumbleTimer: 0, lives: 3 });
  assert.equal(saved.action, 'board_save');
  assert.equal(saved.newBoardRemaining, 0);
  assert.equal(saved.newLives, 3);
  assert.ok(saved.newInvulnerableTimer > 1);

  const ignored = resolveCrashOutcome({ boardRemaining: 0, invulnerableTimer: 1.1, stumbleTimer: 0, lives: 2 });
  assert.equal(ignored.action, 'ignore');
  assert.equal(ignored.newLives, 2);

  const hit1 = resolveCrashOutcome({ boardRemaining: 0, invulnerableTimer: 0, stumbleTimer: 0, lives: 3 });
  assert.equal(hit1.action, 'hit');
  assert.equal(hit1.newLives, 2);
  assert.ok(hit1.newInvulnerableTimer >= 2);

  const hit2 = resolveCrashOutcome({ boardRemaining: 0, invulnerableTimer: 0, stumbleTimer: 0, lives: 2 });
  assert.equal(hit2.action, 'hit');
  assert.equal(hit2.newLives, 1);

  const over = resolveCrashOutcome({ boardRemaining: 0, invulnerableTimer: 0, stumbleTimer: 0, lives: 1 });
  assert.equal(over.action, 'gameover');
  assert.equal(over.newLives, 0);
});

test('places advance in exact order from Barishal to Mollabari', () => {
  assert.equal(PLACES.length, 8);
  assert.equal(getPlaceForDistance(0).name, 'বরিশাল');
  assert.equal(getPlaceForDistance(0).isNanaBari, false);
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 1).name, 'বাকেরগঞ্জ');
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 2).name, 'নেয়ামতি');
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 3).name, 'বিবিচিনি');
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 4).name, 'ঝোপখালী');
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 4).isNanaBari, true);
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 5).name, 'বেতাগী');
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 5).isNanaBari, true);
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 6).name, 'ভাগলের পাড়');
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 6).isNanaBari, false);
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 7).name, 'মোল্লাবাড়ি');
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 7).isNanaBari, true);
  assert.equal(getPlaceForDistance(LOCATION_DISTANCE * 8).name, 'বরিশাল');
});

test('bumpy village dirt road elevation joins cleanly at chunk seams', async () => {
  const { computeRoadBumpOffset } = await import('./rules');
  assert.equal(computeRoadBumpOffset('highway', 0.5), 0);
  assert.equal(computeRoadBumpOffset('river', 0.5), 0);
  assert.equal(computeRoadBumpOffset('dirt', 0), 0);
  assert.equal(Math.abs(computeRoadBumpOffset('dirt', 1)) < 0.0001, true);
  assert.ok(computeRoadBumpOffset('dirt', 0.25) > 0.1);
});

test('pickTrackPattern showcases pink highway, broken chasm, tunnel, slipper, skyway and rotates all 7 biomes', () => {
  const c0 = pickTrackPattern(0);
  const c1 = pickTrackPattern(1);
  const c2 = pickTrackPattern(2);
  const c3 = pickTrackPattern(3);
  const c4 = pickTrackPattern(4);
  assert.equal(c0.ground, 'highway');
  assert.equal(c1.ground, 'broken');
  assert.equal(c2.ground, 'tunnel');
  assert.equal(c3.ground, 'slipper');
  assert.equal(c4.ground, 'skyway');

  const seen = new Set<string>();
  let riverChunk = null;
  for (let i = 0; i < 14; i++) {
    const p = pickTrackPattern(i);
    seen.add(p.ground);
    if (p.ground === 'river' && !riverChunk) riverChunk = p;

    // Guarantee EVERY broken_pit z-row leaves at least 1 solid safe lane!
    const pitOffsets = [...new Set(p.obstacles.filter((o) => o.kind === 'broken_pit').map((o) => o.zOffset))];
    for (const zOff of pitOffsets) {
      const blockedLanes = new Set(
        p.obstacles
          .filter((o) => o.kind === 'broken_pit' && Math.abs(o.zOffset - zOff) < 4)
          .map((o) => o.lane)
      );
      assert.ok(blockedLanes.size < 3, `Chunk ${p.id} at zOffset=${zOff} blocked all 3 lanes with pits!`);
    }
  }
  assert.deepEqual(
    [...seen].sort(),
    ['broken', 'dirt', 'highway', 'river', 'skyway', 'slipper', 'tunnel']
  );
  assert.ok(riverChunk && riverChunk.obstacles.some((o) => o.kind === 'ice_floe'));

  assert.equal(getBiomeSpeedBonus('slipper'), 2.8);
  assert.equal(getBiomeSpeedBonus('skyway'), 1.3);
  assert.equal(getBiomeSpeedBonus('broken'), 0.8);
  assert.equal(getBiomeSpeedBonus('highway'), 0);
  assert.equal(getGroundLabel('broken'), 'ভাঙা রাস্তা');
  assert.equal(getGroundLabel('tunnel'), 'টানেল পথ');
  assert.equal(getGroundLabel('slipper'), 'স্লিপার পথ');
  assert.equal(getGroundLabel('skyway'), 'আকাশ পথ');

  const boat = makeObs({ kind: 'ice_floe', lane: 1, z: -10, length: 7.5, width: 2.45, height: 0.32 });
  const ride = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 0.2, z: -10, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    boat
  );
  assert.equal(ride.type, 'top');
  assert.equal(ride.surfaceY, 0.32);
});

test('broken_pit drops player into chasm unless jumping or dodging, and findSafeLaneAtZ picks solid lane', () => {
  const pit = makeObs({ kind: 'broken_pit', lane: 1, z: 0, length: 6.5, width: 2.55, height: 0.2 });

  const fell = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 0, z: 0, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    pit
  );
  assert.equal(fell.type, 'pit');

  const jumped = evaluateObstacleCollision(
    { lane: 1, x: LANE_X[1], y: 0.9, z: 0, vy: 2, rolling: false, height: PLAYER_BASE_HEIGHT },
    pit
  );
  assert.equal(jumped.type, 'none');

  const dodged = evaluateObstacleCollision(
    { lane: 2, x: LANE_X[2], y: 0, z: 0, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
    pit
  );
  assert.equal(dodged.type, 'none');

  const safe = findSafeLaneAtZ(
    [
      makeObs({ kind: 'broken_pit', lane: 1, z: 0, length: 6.5 }),
      makeObs({ kind: 'broken_pit', lane: 0, z: 0, length: 6.5 }),
    ],
    1,
    0
  );
  assert.equal(safe, 2);
});

test('rolling_drum crashes when standing and clears cleanly when jumping over', () => {
  const drum = makeObs({ kind: 'rolling_drum', lane: 1, z: -5, length: 1.4, width: 2.25, height: 1.12 });
  assert.equal(
    evaluateObstacleCollision(
      { lane: 1, x: LANE_X[1], y: 0, z: -5, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
      drum
    ).type,
    'crash'
  );
  assert.equal(
    evaluateObstacleCollision(
      { lane: 1, x: LANE_X[1], y: 0.95, z: -5, vy: 0, rolling: false, height: PLAYER_BASE_HEIGHT },
      drum
    ).type,
    'none'
  );
});

test('saveProgress and loadSavedProgress round-trip cleanly', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  saveProgress(mockStorage, { bestScore: 12345, totalCoins: 67, boardCount: 4, bestDistance: 420 });
  const loaded = loadSavedProgress(mockStorage);
  assert.deepEqual(loaded, { bestScore: 12345, totalCoins: 67, boardCount: 4, bestDistance: 420 });
});
