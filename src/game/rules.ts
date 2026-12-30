import type {
  CollisionResult,
  LaneIndex,
  ObstacleEntity,
  PlayerCollisionState,
  SavedProgress,
  TrackPattern,
} from './types';

export const LANE_WIDTH = 2.85;
export const LANE_X: readonly [number, number, number] = [-LANE_WIDTH, 0, LANE_WIDTH];

export const PLAYER_BASE_HEIGHT = 1.68;
export const PLAYER_ROLL_HEIGHT = 0.68;
export const PLAYER_HALF_WIDTH = 0.42;
export const PLAYER_HALF_DEPTH = 0.36;

export const GRAVITY = 31;
export const JUMP_VELOCITY = 18.8;
export const DOUBLE_JUMP_VELOCITY = 16.5;
export const FAST_FALL_VELOCITY = -26;
export const ROLL_DURATION = 0.96;

export const START_SPEED = 10.5;
export const MAX_SPEED = 18.5;
export const SPEED_ACCEL_PER_SEC = 0.08;

export const MAX_LIVES = 3;
export const LOCATION_DISTANCE = 120;

export const PLACES: readonly string[] = [
  'বরিশাল',
  'বাকেরগঞ্জ',
  'নেয়ামতি',
  'বিবিচিনি',
  'ঝোপখালী',
  'বেতাগী',
  'ভাগলের পাড়',
  'মোল্লাবাড়ি',
];

export const POWER_X2_DURATION = 16;
export const POWER_BOARD_DURATION = 18;
export const POWER_MAGNET_DURATION = 14;
export const STOCKING_TARGET = 10;
export const BASE_MULTIPLIER_START = 17;

export const STORAGE_KEY = 'babur_winter_run_progress_v1';

export const DEFAULT_PROGRESS: SavedProgress = {
  bestScore: 0,
  totalCoins: 0,
  boardCount: 5,
  bestDistance: 0,
};

export function clampLane(lane: number): LaneIndex {
  if (lane <= 0) return 0;
  if (lane >= 2) return 2;
  return 1;
}

export function laneToX(lane: LaneIndex): number {
  return LANE_X[lane];
}

export function computeSpeed(elapsedRunSeconds: number): number {
  const s = START_SPEED + elapsedRunSeconds * SPEED_ACCEL_PER_SEC;
  return Math.min(MAX_SPEED, s);
}

export function getEffectiveMultiplier(baseMultiplier: number, x2Remaining: number): number {
  return x2Remaining > 0 ? baseMultiplier * 2 : baseMultiplier;
}

export function computeScoreIncrement(
  distanceDelta: number,
  baseMultiplier: number,
  x2Remaining: number
): number {
  if (distanceDelta <= 0) return 0;
  const eff = getEffectiveMultiplier(baseMultiplier, x2Remaining);
  return distanceDelta * eff * 0.45;
}

export function formatScore(score: number): string {
  const n = Math.max(0, Math.floor(score));
  return String(n).padStart(6, '0');
}

export const NANA_BARI_INDICES: ReadonlySet<number> = new Set([4, 5, 7]); // ঝোপখালী, বেতাগী, মোল্লাবাড়ি

export function isNanaBariPlace(placeIndex: number): boolean {
  const safe = ((Math.floor(placeIndex) % PLACES.length) + PLACES.length) % PLACES.length;
  return NANA_BARI_INDICES.has(safe);
}

export function getPlaceForDistance(distance: number): { index: number; name: string; isNanaBari: boolean } {
  const safeDist = Math.max(0, Math.floor(distance));
  const index = Math.floor(safeDist / LOCATION_DISTANCE) % PLACES.length;
  return { index, name: PLACES[index], isNanaBari: isNanaBariPlace(index) };
}

export function getNextPlace(placeIndex: number): { index: number; name: string; isNanaBari: boolean } {
  const next = (((Math.floor(placeIndex) + 1) % PLACES.length) + PLACES.length) % PLACES.length;
  return { index: next, name: PLACES[next], isNanaBari: isNanaBariPlace(next) };
}

/**
 * Returns gentle undulating height offset for bumpy village roads (উঁচু নিচু রাস্তা).
 * Always evaluates to 0 at t=0 and t=1 so adjacent chunks stitch cleanly with zero seams.
 */
export function computeRoadBumpOffset(ground: 'highway' | 'dirt' | 'river', tAlongChunk: number): number {
  if (ground !== 'dirt') return 0;
  const t = Math.max(0, Math.min(1, tAlongChunk));
  const envelope = Math.sin(t * Math.PI);
  const wave = Math.sin(t * Math.PI * 3);
  return envelope * (0.28 + 0.14 * wave);
}

export function getRampSurfaceY(obs: ObstacleEntity, playerZ: number): number {
  if (obs.kind !== 'train_ramp') return obs.height;
  // Front edge (closer to +Z) slopes from 0 up to obs.height over the first 4.2 units
  const frontZ = obs.z + obs.length * 0.5;
  const distFromFront = frontZ - playerZ;
  const rampLen = Math.min(4.2, obs.length * 0.42);
  if (distFromFront <= 0) return 0;
  if (distFromFront >= rampLen) return obs.height;
  return (distFromFront / rampLen) * obs.height;
}

/**
 * Evaluates collision between the player AABB and an obstacle.
 * Player runs toward -Z (so front of obstacle faces +Z).
 */
export function evaluateObstacleCollision(
  player: PlayerCollisionState,
  obs: ObstacleEntity
): CollisionResult {
  if (obs.dismissed) {
    return { type: 'none', surfaceY: 0 };
  }

  if (obs.kind === 'ice_floe') {
    const pHalfW = PLAYER_HALF_WIDTH;
    const pHalfD = PLAYER_HALF_DEPTH;
    const obsHalfW = obs.width * 0.5;
    const obsHalfD = obs.length * 0.5;
    const obsCenterX = LANE_X[obs.lane];
    const overlapX = Math.min(player.x + pHalfW, obsCenterX + obsHalfW) -
                     Math.max(player.x - pHalfW, obsCenterX - obsHalfW);
    const overlapZ = Math.min(player.z + pHalfD, obs.z + obsHalfD) -
                     Math.max(player.z - pHalfD, obs.z - obsHalfD);
    if (overlapX > 0.08 && overlapZ > 0.08 && player.y >= -0.25) {
      return { type: 'top', surfaceY: obs.height, obstacleId: obs.id };
    }
    return { type: 'none', surfaceY: 0 };
  }

  const pHalfW = PLAYER_HALF_WIDTH;
  const pHalfD = PLAYER_HALF_DEPTH;
  const pBottom = player.y;
  const pTop = player.y + player.height;

  const obsHalfW = obs.width * 0.5;
  const obsHalfD = obs.length * 0.5;
  const obsCenterX = LANE_X[obs.lane];

  const overlapX = Math.min(player.x + pHalfW, obsCenterX + obsHalfW) -
                   Math.max(player.x - pHalfW, obsCenterX - obsHalfW);
  const overlapZ = Math.min(player.z + pHalfD, obs.z + obsHalfD) -
                   Math.max(player.z - pHalfD, obs.z - obsHalfD);

  if (overlapX <= 0.18 || overlapZ <= 0.16) {
    return { type: 'none', surfaceY: 0 };
  }

  // Overhead barrier: safe if sliding under clearanceY or jumping high over height
  if (obs.kind === 'high_barrier') {
    if (pTop <= obs.clearanceY + 0.25) {
      return { type: 'none', surfaceY: 0 };
    }
    if (pBottom >= obs.height - 0.28) {
      return { type: 'top', surfaceY: obs.height, obstacleId: obs.id };
    }
    return { type: 'crash', surfaceY: 0, obstacleId: obs.id };
  }

  // Low barrier: super forgiving jump clearance for young kids
  if (obs.kind === 'low_barrier') {
    if (pBottom >= obs.height - 0.48) {
      return { type: 'none', surfaceY: 0 };
    }
    return { type: 'crash', surfaceY: 0, obstacleId: obs.id };
  }

  // Ramp train: smoothly walk/run up the front ramp
  if (obs.kind === 'train_ramp') {
    const surfaceY = getRampSurfaceY(obs, player.z);
    if (pBottom >= surfaceY - 0.65 || player.z > obs.z + obsHalfD - 1.2) {
      return { type: 'top', surfaceY, obstacleId: obs.id };
    }
    if (overlapX < 0.34) {
      return { type: 'stumble', surfaceY: 0, obstacleId: obs.id };
    }
    return { type: 'crash', surfaceY: 0, obstacleId: obs.id };
  }

  // Tall trains (holiday tram or freight boxcar)
  if (pBottom >= obs.height - 0.36 && player.vy <= 2.5) {
    return { type: 'top', surfaceY: obs.height, obstacleId: obs.id };
  }

  // Check if player hit from the side while changing lanes (stumble instead of instant death!)
  const frontZ = obs.z + obsHalfD;
  const distPastFront = frontZ - player.z;
  if (overlapX < 0.42 && distPastFront > 0.45) {
    return { type: 'stumble', surfaceY: 0, obstacleId: obs.id };
  }

  return { type: 'crash', surfaceY: 0, obstacleId: obs.id };
}

export function resolveCrashOutcome(params: {
  boardRemaining: number;
  invulnerableTimer: number;
  stumbleTimer: number;
  lives?: number;
}): {
  action: 'ignore' | 'board_save' | 'hit' | 'gameover';
  newBoardRemaining: number;
  newInvulnerableTimer: number;
  newLives: number;
} {
  const currentLives = params.lives ?? 1;
  if (params.invulnerableTimer > 0) {
    return {
      action: 'ignore',
      newBoardRemaining: params.boardRemaining,
      newInvulnerableTimer: params.invulnerableTimer,
      newLives: currentLives,
    };
  }
  if (params.boardRemaining > 0) {
    return {
      action: 'board_save',
      newBoardRemaining: 0,
      newInvulnerableTimer: 2.0,
      newLives: currentLives,
    };
  }
  const nextLives = Math.max(0, currentLives - 1);
  if (nextLives > 0) {
    return {
      action: 'hit',
      newBoardRemaining: 0,
      newInvulnerableTimer: 2.2,
      newLives: nextLives,
    };
  }
  return {
    action: 'gameover',
    newBoardRemaining: 0,
    newInvulnerableTimer: 0,
    newLives: 0,
  };
}

export function buildCoinArc(
  lane: LaneIndex,
  startZ: number,
  count: number,
  spacing: number,
  baseY: number,
  arcHeight: number
) {
  const result: { kind: 'coin'; lane: LaneIndex; zOffset: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    const y = baseY + Math.sin(t * Math.PI) * arcHeight;
    result.push({
      kind: 'coin',
      lane,
      zOffset: startZ + i * spacing,
      y,
    });
  }
  return result;
}

export function loadSavedProgress(storage: Pick<Storage, 'getItem'> | null | undefined): SavedProgress {
  if (!storage) return { ...DEFAULT_PROGRESS };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
        ? Math.max(0, Math.floor(parsed.bestScore))
        : 0,
      totalCoins: typeof parsed.totalCoins === 'number' && Number.isFinite(parsed.totalCoins)
        ? Math.max(0, Math.floor(parsed.totalCoins))
        : 0,
      boardCount: typeof parsed.boardCount === 'number' && Number.isFinite(parsed.boardCount)
        ? Math.max(0, Math.floor(parsed.boardCount))
        : DEFAULT_PROGRESS.boardCount,
      bestDistance: typeof parsed.bestDistance === 'number' && Number.isFinite(parsed.bestDistance)
        ? Math.max(0, Math.floor(parsed.bestDistance))
        : 0,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  progress: SavedProgress
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in restricted frames
  }
}

/**
 * Generates curated, child-friendly road chunks modeling the real journey from
 * Barishal to Betagi and Mollabari:
 * - Paved highway with colorful Bangladeshi buses, cars, and CNGs
 * - Rural broken village dirt road (কাঁচা রাস্তা) with mud potholes to jump over & bamboo arches
 * - Wide southern Bengal river crossings (নদী) with floating wooden country boats (নৌকা)!
 */
export function pickTrackPattern(
  chunkIndex: number,
  random: () => number = Math.random
): TrackPattern {
  // Chunk 0: Scenic Barishal paved highway welcome
  if (chunkIndex === 0) {
    return {
      id: 'barishal_highway_welcome',
      length: 34,
      ground: 'highway',
      obstacles: [
        { kind: 'train_holiday', lane: 0, zOffset: 24, length: 12 },
        { kind: 'low_barrier', lane: 2, zOffset: 20, length: 1.0 },
      ],
      pickups: [
        ...buildCoinArc(1, 7, 7, 2.5, 1.0, 0),
        ...buildCoinArc(2, 15, 5, 2.3, 1.0, 1.9),
      ],
    };
  }

  // Chunk 1: Village dirt road (কাঁচা রাস্তা) with small broken potholes to jump over!
  if (chunkIndex === 1) {
    return {
      id: 'rural_dirt_road',
      length: 36,
      ground: 'dirt',
      obstacles: [
        { kind: 'low_barrier', lane: 1, zOffset: 14, length: 1.2 },
        { kind: 'low_barrier', lane: 0, zOffset: 24, length: 1.2 },
        { kind: 'high_barrier', lane: 2, zOffset: 22, length: 0.9 },
      ],
      pickups: [
        ...buildCoinArc(1, 10, 5, 2.2, 1.0, 2.2),
        { kind: 'stocking', lane: 1, zOffset: 29, y: 1.3 },
        ...buildCoinArc(2, 19, 4, 2.2, 0.7, 0),
      ],
    };
  }

  // Chunk 2 & every 3rd chunk: Wide river crossing with wooden Bangladeshi boats (নৌকা)!
  if (chunkIndex % 3 === 2) {
    return {
      id: 'river_boat_crossing',
      length: 40,
      ground: 'river',
      obstacles: [
        { kind: 'ice_floe', lane: 1, zOffset: 10, length: 7.5 },
        { kind: 'ice_floe', lane: 0, zOffset: 14, length: 7.5 },
        { kind: 'ice_floe', lane: 2, zOffset: 14, length: 7.5 },
        { kind: 'ice_floe', lane: 1, zOffset: 22, length: 7.5 },
        { kind: 'ice_floe', lane: 0, zOffset: 29, length: 7.5 },
        { kind: 'ice_floe', lane: 2, zOffset: 29, length: 7.5 },
        { kind: 'ice_floe', lane: 1, zOffset: 33, length: 7.0 },
      ],
      pickups: [
        ...buildCoinArc(1, 7, 8, 3.0, 1.4, 1.1),
        { kind: 'power_board', lane: 1, zOffset: 24, y: 1.75 },
      ],
    };
  }

  const difficulty = Math.min(1, chunkIndex / 30);
  const movingSpeed = 2.6 + difficulty * 3.2;
  const roll = random();

  // Rural broken dirt road with mud ditches & village bamboo arch
  if (roll < 0.34) {
    return {
      id: 'dirt_village_weave',
      length: 38,
      ground: 'dirt',
      obstacles: [
        { kind: 'low_barrier', lane: 0, zOffset: 13, length: 1.2 },
        { kind: 'low_barrier', lane: 1, zOffset: 19, length: 1.2 },
        { kind: 'high_barrier', lane: 1, zOffset: 30, length: 0.9 },
        { kind: 'train_boxcar', lane: 2, zOffset: 22, length: 8 },
      ],
      pickups: [
        ...buildCoinArc(1, 15, 5, 2.1, 1.0, 2.2),
        ...buildCoinArc(1, 27, 4, 2.2, 0.7, 0),
        { kind: 'stocking', lane: 0, zOffset: 27, y: 1.3 },
      ],
    };
  }

  // Highway with colorful passenger buses & approaching private cars
  if (roll < 0.68) {
    const busLane: LaneIndex = random() < 0.5 ? 0 : 2;
    const carLane: LaneIndex = busLane === 0 ? 2 : 0;
    return {
      id: 'highway_bus_traffic',
      length: 40,
      ground: 'highway',
      obstacles: [
        { kind: 'train_holiday', lane: busLane, zOffset: 18, length: 12, speed: movingSpeed * 0.6 },
        { kind: 'train_boxcar', lane: carLane, zOffset: 28, length: 8.5, speed: movingSpeed * 0.8 },
        { kind: 'low_barrier', lane: 1, zOffset: 16, length: 1.0 },
      ],
      pickups: [
        ...buildCoinArc(1, 12, 6, 2.2, 1.0, 2.1),
        { kind: random() < 0.5 ? 'power_x2' : 'power_magnet', lane: 1, zOffset: 30, y: 1.45 },
      ],
    };
  }

  // Highway ramp bus rooftop adventure
  return {
    id: 'highway_ramp_run',
    length: 40,
    ground: 'highway',
    obstacles: [
      { kind: 'train_ramp', lane: 1, zOffset: 18, length: 14, hasRamp: true },
      { kind: 'train_boxcar', lane: 0, zOffset: 24, length: 8.5 },
      { kind: 'low_barrier', lane: 2, zOffset: 14, length: 1.0 },
    ],
    pickups: [
      ...buildCoinArc(1, 12, 7, 2.3, 3.6, 0.35),
      { kind: 'power_board', lane: 1, zOffset: 30, y: 3.9 },
      ...buildCoinArc(2, 19, 4, 2.2, 1.0, 0),
    ],
  };
}
