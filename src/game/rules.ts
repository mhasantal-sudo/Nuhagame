import type {
  CollisionResult,
  GroundKind,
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

export const START_SPEED = 10.8;
export const MAX_SPEED = 21.5;
export const SPEED_ACCEL_PER_SEC = 0.11;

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
export function computeRoadBumpOffset(ground: GroundKind, tAlongChunk: number): number {
  if (ground !== 'dirt') return 0;
  const t = Math.max(0, Math.min(1, tAlongChunk));
  const envelope = Math.sin(t * Math.PI);
  const wave = Math.sin(t * Math.PI * 3);
  return envelope * (0.28 + 0.14 * wave);
}

/**
 * Returns playful speed multiplier offset for special Subway Surfers–style paths
 * (slipper slide path boosts speed gently for extra thrill!).
 */
export function getBiomeSpeedBonus(ground: GroundKind): number {
  if (ground === 'slipper') return 2.8;
  if (ground === 'skyway') return 1.3;
  if (ground === 'broken') return 0.8;
  return 0;
}

export function getGroundLabel(ground: GroundKind): string {
  switch (ground) {
    case 'broken':
      return 'ভাঙা রাস্তা';
    case 'tunnel':
      return 'টানেল পথ';
    case 'slipper':
      return 'স্লিপার পথ';
    case 'skyway':
      return 'আকাশ পথ';
    case 'dirt':
      return 'মাটির পথ';
    case 'river':
      return 'নদীর পথ';
    default:
      return 'পিংক রোড';
  }
}

/**
 * Picks the nearest guaranteed solid (non-pit) lane at world z = 0 after a pit fall rescue.
 */
export function findSafeLaneAtZ(
  obstacles: readonly Pick<ObstacleEntity, 'kind' | 'lane' | 'z' | 'length' | 'dismissed'>[],
  preferredLane: LaneIndex,
  z = 0
): LaneIndex {
  const candidates: LaneIndex[] =
    preferredLane === 0 ? [1, 2, 0] : preferredLane === 2 ? [1, 0, 2] : [0, 2, 1];
  for (const lane of candidates) {
    const blocked = obstacles.some(
      (o) =>
        !o.dismissed &&
        o.kind === 'broken_pit' &&
        o.lane === lane &&
        Math.abs(o.z - z) < o.length * 0.5 + 1.8
    );
    if (!blocked) return lane;
  }
  return preferredLane;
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

  // Broken road chasm pit (খাদ): fall in unless player moves aside or jumps over!
  if (obs.kind === 'broken_pit') {
    const pHalfW = PLAYER_HALF_WIDTH;
    const pHalfD = PLAYER_HALF_DEPTH;
    const obsHalfW = obs.width * 0.5;
    const obsHalfD = obs.length * 0.5;
    const obsCenterX = LANE_X[obs.lane];
    const overlapX =
      Math.min(player.x + pHalfW, obsCenterX + obsHalfW) -
      Math.max(player.x - pHalfW, obsCenterX - obsHalfW);
    const overlapZ =
      Math.min(player.z + pHalfD, obs.z + obsHalfD) -
      Math.max(player.z - pHalfD, obs.z - obsHalfD);
    // Generous forgiveness at outer lip edges so dodging sideways right before the hole feels fair
    if (overlapX > 0.34 && overlapZ > 0.32 && player.y <= 0.16 && player.vy <= 3.5) {
      return { type: 'pit', surfaceY: -8.0, obstacleId: obs.id };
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

  // Fast spinning rolling drum (jump cleanly over or dodge sideways!)
  if (obs.kind === 'rolling_drum') {
    if (pBottom >= obs.height - 0.36) {
      return { type: 'none', surfaceY: 0 };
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
 * Generates challenging, vibrant Subway Surfers–style rotating paths with dreamy pink styling:
 * - Pink highway (পিংক রোড) with oncoming buses, cars, rolling drums & rooftop ramps
 * - Broken chasm road (ভাঙা রাস্তা) with collapsed pit gaps — dodge sideways or jump or fall into the abyss!
 * - Glowing arched pink-violet tunnel (টানেল পথ) with overhead arches, oncoming buses & rollers
 * - Glossy pink crystal slipper slide (স্লিপার পথ) with fast speed boost & crisp weaves
 * - Floating skyway road above pink clouds (আকাশ পথ) with open sky chasms, ramps & coin arcs
 * - Undulating village dirt road (মাটির পথ) & Bengal river boats (নদীর পথ)
 */
export function pickTrackPattern(
  chunkIndex: number,
  random: () => number = Math.random
): TrackPattern {
  // Chunk 0: Joyful pink Subway Surfers welcome highway with moving bus & rolling drum preview
  if (chunkIndex === 0) {
    return {
      id: 'pink_highway_welcome',
      length: 34,
      ground: 'highway',
      obstacles: [
        { kind: 'train_holiday', lane: 0, zOffset: 24, length: 12 },
        { kind: 'low_barrier', lane: 2, zOffset: 20, length: 1.0 },
        { kind: 'rolling_drum', lane: 1, zOffset: 30, length: 1.4, speed: 3.4 },
      ],
      pickups: [
        ...buildCoinArc(1, 7, 6, 2.3, 1.0, 0),
        ...buildCoinArc(2, 15, 5, 2.2, 1.0, 2.0),
      ],
    };
  }

  // Chunk 1: Dramatic Broken Chasm Road (ভাঙা রাস্তা) — dodge sideways or jump or fall into the pit!
  if (chunkIndex === 1) {
    return {
      id: 'broken_chasm_intro',
      length: 44,
      ground: 'broken',
      obstacles: [
        // Wave 1: Center & left collapsed -> dodge RIGHT (lane 2)!
        { kind: 'broken_pit', lane: 1, zOffset: 11, length: 6.5 },
        { kind: 'broken_pit', lane: 0, zOffset: 11, length: 6.5 },
        // Wave 2: Center & right collapsed -> dodge LEFT (lane 0)!
        { kind: 'broken_pit', lane: 1, zOffset: 24, length: 6.5 },
        { kind: 'broken_pit', lane: 2, zOffset: 24, length: 6.5 },
        // Wave 3: Left & right collapsed -> weave back CENTER (lane 1) & jump low barrier!
        { kind: 'broken_pit', lane: 0, zOffset: 37, length: 6.5 },
        { kind: 'broken_pit', lane: 2, zOffset: 37, length: 6.5 },
        { kind: 'low_barrier', lane: 1, zOffset: 37, length: 1.0 },
      ],
      pickups: [
        ...buildCoinArc(2, 8, 5, 2.0, 1.0, 0),
        ...buildCoinArc(0, 21, 5, 2.0, 1.0, 0),
        ...buildCoinArc(1, 33, 5, 2.0, 1.0, 2.2),
        { kind: 'power_board', lane: 2, zOffset: 15, y: 1.35 },
      ],
    };
  }

  // Chunk 2: Glowing arched pink subway tunnel with oncoming bus & rolling drum!
  if (chunkIndex === 2) {
    return {
      id: 'pink_tunnel_run',
      length: 42,
      ground: 'tunnel',
      obstacles: [
        { kind: 'low_barrier', lane: 1, zOffset: 11, length: 1.0 },
        { kind: 'high_barrier', lane: 0, zOffset: 20, length: 0.9 },
        { kind: 'high_barrier', lane: 2, zOffset: 20, length: 0.9 },
        { kind: 'rolling_drum', lane: 1, zOffset: 28, length: 1.4, speed: 4.5 },
        { kind: 'train_boxcar', lane: 0, zOffset: 34, length: 8.5, speed: 3.0 },
        { kind: 'train_holiday', lane: 2, zOffset: 36, length: 11 },
      ],
      pickups: [
        ...buildCoinArc(1, 8, 5, 2.2, 1.0, 2.2),
        ...buildCoinArc(0, 16, 4, 2.1, 0.72, 0),
        { kind: 'power_magnet', lane: 1, zOffset: 33, y: 1.35 },
      ],
    };
  }

  // Chunk 3: High-speed glossy pink crystal slipper slide path!
  if (chunkIndex === 3) {
    return {
      id: 'pink_slipper_slide',
      length: 44,
      ground: 'slipper',
      obstacles: [
        { kind: 'low_barrier', lane: 0, zOffset: 11, length: 1.0 },
        { kind: 'rolling_drum', lane: 1, zOffset: 16, length: 1.4, speed: 4.8 },
        { kind: 'low_barrier', lane: 2, zOffset: 20, length: 1.0 },
        { kind: 'high_barrier', lane: 1, zOffset: 28, length: 0.9 },
        { kind: 'train_boxcar', lane: 0, zOffset: 34, length: 8.5, speed: 3.2 },
        { kind: 'low_barrier', lane: 2, zOffset: 37, length: 1.0 },
      ],
      pickups: [
        ...buildCoinArc(2, 9, 5, 2.2, 1.0, 0),
        ...buildCoinArc(1, 24, 5, 2.1, 0.7, 0),
        { kind: 'stocking', lane: 2, zOffset: 31, y: 1.35 },
      ],
    };
  }

  // Chunk 4: Dreamy elevated Skyway road WITH open sky chasm gaps!
  if (chunkIndex === 4) {
    return {
      id: 'pink_skyway_clouds',
      length: 46,
      ground: 'skyway',
      obstacles: [
        { kind: 'broken_pit', lane: 0, zOffset: 10, length: 6.0 },
        { kind: 'broken_pit', lane: 2, zOffset: 10, length: 6.0 },
        { kind: 'train_ramp', lane: 1, zOffset: 22, length: 14, hasRamp: true },
        { kind: 'broken_pit', lane: 1, zOffset: 38, length: 6.0 },
        { kind: 'high_barrier', lane: 2, zOffset: 37, length: 0.9 },
      ],
      pickups: [
        ...buildCoinArc(1, 7, 5, 2.0, 1.0, 0),
        ...buildCoinArc(1, 15, 7, 2.2, 3.6, 0.4),
        { kind: 'stocking', lane: 1, zOffset: 29, y: 3.9 },
        ...buildCoinArc(0, 34, 5, 2.1, 1.0, 0),
      ],
    };
  }

  const difficulty = Math.min(1, chunkIndex / 22);
  const movingSpeed = 3.6 + difficulty * 4.4;
  const cycle = chunkIndex % 7;
  const roll = random();

  // Rotate cleanly through all 7 distinct biomes with escalating Subway Surfers–style intensity!
  if (cycle === 0) {
    const fastLane: LaneIndex = roll < 0.5 ? 0 : 2;
    const altLane: LaneIndex = fastLane === 0 ? 2 : 0;
    return {
      id: 'highway_ramp_run',
      length: 42,
      ground: 'highway',
      obstacles: [
        { kind: 'rolling_drum', lane: 1, zOffset: 10, length: 1.4, speed: movingSpeed * 0.9 },
        { kind: 'train_ramp', lane: 1, zOffset: 24, length: 14, hasRamp: true },
        { kind: 'train_boxcar', lane: fastLane, zOffset: 27, length: 8.5, speed: movingSpeed * 0.65 },
        { kind: 'low_barrier', lane: altLane, zOffset: 15, length: 1.0 },
        { kind: 'high_barrier', lane: altLane, zOffset: 34, length: 0.9 },
      ],
      pickups: [
        ...buildCoinArc(1, 18, 7, 2.3, 3.6, 0.35),
        { kind: 'power_board', lane: 1, zOffset: 34, y: 3.9 },
        ...buildCoinArc(altLane, 20, 4, 2.2, 1.0, 0),
      ],
    };
  }

  if (cycle === 1) {
    // Hardcore broken chasm zigzag — always leaves 1 solid safe lane per row!
    const safe1: LaneIndex = roll < 0.33 ? 0 : roll < 0.66 ? 1 : 2;
    const safe2: LaneIndex = safe1 === 0 ? 2 : safe1 === 2 ? 0 : roll < 0.5 ? 0 : 2;
    const safe3: LaneIndex = 1;
    const pits = (safe: LaneIndex, zOffset: number, len: number) =>
      ([0, 1, 2] as LaneIndex[])
        .filter((l) => l !== safe)
        .map((lane) => ({ kind: 'broken_pit' as const, lane, zOffset, length: len }));
    return {
      id: 'broken_chasm_zigzag',
      length: 46,
      ground: 'broken',
      obstacles: [
        ...pits(safe1, 10, 6.8),
        { kind: 'low_barrier', lane: safe1, zOffset: 10, length: 1.0 },
        ...pits(safe2, 24, 7.0),
        { kind: 'high_barrier', lane: safe2, zOffset: 24, length: 0.9 },
        ...pits(safe3, 38, 7.2),
        { kind: 'rolling_drum', lane: safe3, zOffset: 38, length: 1.4, speed: movingSpeed * 0.75 },
      ],
      pickups: [
        ...buildCoinArc(safe1, 7, 5, 2.0, 1.0, 2.2),
        ...buildCoinArc(safe2, 21, 5, 2.0, 0.72, 0),
        ...buildCoinArc(safe3, 35, 5, 2.0, 1.0, 2.2),
        { kind: 'stocking', lane: safe2, zOffset: 17, y: 1.4 },
      ],
    };
  }

  if (cycle === 2) {
    const trainLane: LaneIndex = roll < 0.5 ? 0 : 2;
    const clearLane: LaneIndex = trainLane === 0 ? 2 : 0;
    return {
      id: 'pink_tunnel_rush',
      length: 44,
      ground: 'tunnel',
      obstacles: [
        { kind: 'train_holiday', lane: trainLane, zOffset: 18, length: 12, speed: movingSpeed * 0.7 },
        { kind: 'rolling_drum', lane: clearLane, zOffset: 14, length: 1.4, speed: movingSpeed * 0.95 },
        { kind: 'low_barrier', lane: 1, zOffset: 13, length: 1.0 },
        { kind: 'high_barrier', lane: 1, zOffset: 27, length: 0.9 },
        { kind: 'train_boxcar', lane: clearLane, zOffset: 35, length: 8.5, speed: movingSpeed * 0.6 },
        { kind: 'low_barrier', lane: trainLane, zOffset: 36, length: 1.0 },
      ],
      pickups: [
        ...buildCoinArc(1, 9, 5, 2.2, 1.0, 2.2),
        ...buildCoinArc(1, 23, 5, 2.0, 0.72, 0),
        { kind: roll < 0.5 ? 'power_x2' : 'power_magnet', lane: clearLane, zOffset: 22, y: 1.45 },
      ],
    };
  }

  if (cycle === 3) {
    return {
      id: 'river_boat_crossing',
      length: 42,
      ground: 'river',
      obstacles: [
        { kind: 'ice_floe', lane: 1, zOffset: 10, length: 7.2 },
        { kind: 'ice_floe', lane: 0, zOffset: 15, length: 7.2 },
        { kind: 'ice_floe', lane: 2, zOffset: 15, length: 7.2 },
        { kind: 'ice_floe', lane: 1, zOffset: 24, length: 7.0 },
        { kind: 'ice_floe', lane: 0, zOffset: 31, length: 7.0 },
        { kind: 'ice_floe', lane: 2, zOffset: 31, length: 7.0 },
        { kind: 'ice_floe', lane: 1, zOffset: 36, length: 6.8 },
      ],
      pickups: [
        ...buildCoinArc(1, 7, 8, 3.0, 1.4, 1.1),
        { kind: 'power_board', lane: 1, zOffset: 24, y: 1.75 },
      ],
    };
  }

  if (cycle === 4) {
    return {
      id: 'pink_slipper_dash',
      length: 44,
      ground: 'slipper',
      obstacles: [
        { kind: 'high_barrier', lane: 0, zOffset: 12, length: 0.9 },
        { kind: 'rolling_drum', lane: 1, zOffset: 15, length: 1.4, speed: movingSpeed * 0.95 },
        { kind: 'low_barrier', lane: 2, zOffset: 20, length: 1.0 },
        { kind: 'train_boxcar', lane: 1, zOffset: 30, length: 8.5, speed: movingSpeed * 0.72 },
        { kind: 'high_barrier', lane: 2, zOffset: 34, length: 0.9 },
        { kind: 'low_barrier', lane: 0, zOffset: 36, length: 1.0 },
      ],
      pickups: [
        ...buildCoinArc(0, 8, 5, 2.2, 0.72, 0),
        ...buildCoinArc(2, 16, 5, 2.1, 1.0, 2.2),
        { kind: 'stocking', lane: 2, zOffset: 30, y: 1.35 },
      ],
    };
  }

  if (cycle === 5) {
    const rampLane: LaneIndex = roll < 0.5 ? 0 : 2;
    const otherLane: LaneIndex = rampLane === 0 ? 2 : 0;
    return {
      id: 'pink_skyway_soar',
      length: 46,
      ground: 'skyway',
      obstacles: [
        { kind: 'broken_pit', lane: otherLane, zOffset: 12, length: 6.5 },
        { kind: 'broken_pit', lane: 1, zOffset: 12, length: 6.5 },
        { kind: 'train_ramp', lane: rampLane, zOffset: 22, length: 14, hasRamp: true },
        { kind: 'high_barrier', lane: 1, zOffset: 32, length: 0.9 },
        { kind: 'broken_pit', lane: rampLane, zOffset: 39, length: 6.5 },
        { kind: 'rolling_drum', lane: otherLane, zOffset: 36, length: 1.4, speed: movingSpeed * 0.8 },
      ],
      pickups: [
        ...buildCoinArc(rampLane, 16, 7, 2.2, 3.65, 0.35),
        ...buildCoinArc(1, 28, 5, 2.0, 0.72, 0),
        { kind: roll < 0.5 ? 'power_magnet' : 'power_x2', lane: 1, zOffset: 39, y: 1.5 },
      ],
    };
  }

  // cycle === 6: Rosy village dirt bump road with oncoming vehicle & roller combo
  return {
    id: 'dirt_village_weave',
    length: 40,
    ground: 'dirt',
    obstacles: [
      { kind: 'low_barrier', lane: 0, zOffset: 12, length: 1.2 },
      { kind: 'low_barrier', lane: 1, zOffset: 18, length: 1.2 },
      { kind: 'rolling_drum', lane: 2, zOffset: 16, length: 1.4, speed: movingSpeed * 0.8 },
      { kind: 'high_barrier', lane: 1, zOffset: 29, length: 0.9 },
      { kind: 'train_boxcar', lane: 2, zOffset: 28, length: 8, speed: movingSpeed * 0.5 },
      { kind: 'low_barrier', lane: 0, zOffset: 34, length: 1.2 },
    ],
    pickups: [
      ...buildCoinArc(1, 14, 5, 2.1, 1.0, 2.2),
      ...buildCoinArc(1, 26, 4, 2.2, 0.7, 0),
      { kind: 'stocking', lane: 0, zOffset: 25, y: 1.3 },
    ],
  };
}
