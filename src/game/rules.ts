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

export function getPlaceForDistance(distance: number): { index: number; name: string } {
  const safeDist = Math.max(0, Math.floor(distance));
  const index = Math.floor(safeDist / LOCATION_DISTANCE) % PLACES.length;
  return { index, name: PLACES[index] };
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
  if (obs.dismissed || obs.kind === 'ice_floe') {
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
 * Generates curated, fair, and exciting track chunks modeled directly after the
 * winter holiday railway screenshots:
 * - Warm starter lane with gleaming coin lines
 * - Red/green holiday trams & grey freight boxcars
 * - Climbable snowy ramp trains with rooftop coin trails
 * - Low & high winter barricades
 * - Bright icy blue canal sections with floating ice floes!
 */
export function pickTrackPattern(
  chunkIndex: number,
  random: () => number = Math.random
): TrackPattern {
  // Always keep the opening 2 chunks generous, scenic, and safe on center lane
  if (chunkIndex === 0) {
    return {
      id: 'opening_welcome',
      length: 34,
      ground: 'track',
      obstacles: [
        { kind: 'train_holiday', lane: 0, zOffset: 24, length: 13 },
        { kind: 'low_barrier', lane: 2, zOffset: 22, length: 0.9 },
      ],
      pickups: [
        ...buildCoinArc(1, 8, 7, 2.4, 1.0, 0),
        ...buildCoinArc(2, 16, 5, 2.2, 1.0, 1.7),
      ],
    };
  }

  if (chunkIndex === 1) {
    return {
      id: 'opening_ramp',
      length: 36,
      ground: 'track',
      obstacles: [
        { kind: 'train_ramp', lane: 1, zOffset: 20, length: 15, hasRamp: true },
        { kind: 'train_boxcar', lane: 2, zOffset: 25, length: 12 },
      ],
      pickups: [
        ...buildCoinArc(1, 13, 6, 2.5, 3.6, 0.3),
        { kind: 'stocking', lane: 1, zOffset: 28, y: 3.9 },
        ...buildCoinArc(0, 10, 6, 2.5, 1.0, 0),
      ],
    };
  }

  // Every 5th chunk can be an icy blue winter canal section (screenshot 1)
  if (chunkIndex % 5 === 3) {
    const trainLane: LaneIndex = random() < 0.5 ? 1 : 2;
    const coinLane: LaneIndex = trainLane === 1 ? 0 : 1;
    return {
      id: 'icy_canal_floes',
      length: 38,
      ground: 'canal',
      obstacles: [
        { kind: 'ice_floe', lane: 0, zOffset: 11, length: 5.5 },
        { kind: 'ice_floe', lane: 1, zOffset: 17, length: 5.5 },
        { kind: 'ice_floe', lane: 2, zOffset: 14, length: 5.5 },
        { kind: 'ice_floe', lane: 0, zOffset: 26, length: 5.5 },
        { kind: 'train_boxcar', lane: trainLane, zOffset: 30, length: 12 },
      ],
      pickups: [
        ...buildCoinArc(coinLane, 7, 7, 2.8, 1.15, 0.6),
        { kind: 'power_board', lane: coinLane, zOffset: 29, y: 1.3 },
      ],
    };
  }

  const difficulty = Math.min(1, chunkIndex / 28);
  const movingSpeed = 2.8 + difficulty * 3.5;
  const roll = random();

  if (roll < 0.18) {
    return {
      id: 'holiday_weave',
      length: 38,
      ground: 'track',
      obstacles: [
        { kind: 'train_holiday', lane: 0, zOffset: 16, length: 12 },
        { kind: 'train_boxcar', lane: 2, zOffset: 18, length: 12 },
        { kind: 'low_barrier', lane: 1, zOffset: 14, length: 0.9 },
        { kind: 'high_barrier', lane: 1, zOffset: 28, length: 0.9 },
      ],
      pickups: [
        ...buildCoinArc(1, 10, 5, 2.1, 1.0, 2.1),
        ...buildCoinArc(1, 25, 4, 2.2, 0.6, 0),
        { kind: 'stocking', lane: 1, zOffset: 34, y: 1.25 },
      ],
    };
  }

  if (roll < 0.36) {
    const rampLane: LaneIndex = random() < 0.5 ? 0 : 2;
    const midLane: LaneIndex = 1;
    const oppLane: LaneIndex = rampLane === 0 ? 2 : 0;
    return {
      id: 'ramp_rooftop_run',
      length: 40,
      ground: 'track',
      obstacles: [
        { kind: 'train_ramp', lane: rampLane, zOffset: 17, length: 15, hasRamp: true },
        { kind: 'train_holiday', lane: midLane, zOffset: 23, length: 12, speed: movingSpeed * 0.65 },
        { kind: 'train_holiday', lane: oppLane, zOffset: 15, length: 12 },
      ],
      pickups: [
        ...buildCoinArc(rampLane, 11, 7, 2.3, 3.6, 0.4),
        { kind: random() < 0.5 ? 'power_x2' : 'power_magnet', lane: rampLane, zOffset: 29, y: 3.9 },
        ...buildCoinArc(oppLane, 27, 4, 2.2, 1.0, 0),
      ],
    };
  }

  if (roll < 0.54) {
    return {
      id: 'double_barriers',
      length: 34,
      ground: 'track',
      obstacles: [
        { kind: 'low_barrier', lane: 0, zOffset: 11, length: 0.9 },
        { kind: 'high_barrier', lane: 1, zOffset: 11, length: 0.9 },
        { kind: 'low_barrier', lane: 2, zOffset: 11, length: 0.9 },
        { kind: 'train_boxcar', lane: 0, zOffset: 26, length: 12, speed: movingSpeed * 0.5 },
        { kind: 'train_holiday', lane: 2, zOffset: 26, length: 12 },
      ],
      pickups: [
        ...buildCoinArc(1, 16, 6, 2.2, 1.0, 0),
        { kind: 'stocking', lane: 1, zOffset: 30, y: 1.25 },
      ],
    };
  }

  if (roll < 0.72) {
    const fastLane: LaneIndex = (Math.floor(random() * 3) as LaneIndex);
    const safeLane: LaneIndex = ((fastLane + 1) % 3) as LaneIndex;
    const thirdLane: LaneIndex = ((fastLane + 2) % 3) as LaneIndex;
    return {
      id: 'oncoming_express',
      length: 42,
      ground: 'track',
      obstacles: [
        { kind: 'train_boxcar', lane: fastLane, zOffset: 32, length: 12, speed: movingSpeed },
        { kind: 'train_holiday', lane: thirdLane, zOffset: 20, length: 13 },
        { kind: 'low_barrier', lane: safeLane, zOffset: 16, length: 0.9 },
      ],
      pickups: [
        ...buildCoinArc(safeLane, 10, 8, 2.4, 1.0, 1.8),
        { kind: random() < 0.45 ? 'power_board' : 'stocking', lane: safeLane, zOffset: 32, y: 1.3 },
      ],
    };
  }

  if (roll < 0.88) {
    return {
      id: 'slalom_trams',
      length: 42,
      ground: 'track',
      obstacles: [
        { kind: 'train_holiday', lane: 0, zOffset: 14, length: 12 },
        { kind: 'train_boxcar', lane: 1, zOffset: 26, length: 12 },
        { kind: 'train_holiday', lane: 2, zOffset: 34, length: 12 },
        { kind: 'low_barrier', lane: 2, zOffset: 14, length: 0.9 },
      ],
      pickups: [
        ...buildCoinArc(1, 7, 5, 2.1, 1.0, 0),
        ...buildCoinArc(0, 23, 6, 2.1, 1.0, 0),
        { kind: 'power_x2', lane: 2, zOffset: 21, y: 1.35 },
      ],
    };
  }

  return {
    id: 'gift_boulevard',
    length: 36,
    ground: 'track',
    obstacles: [
      { kind: 'train_ramp', lane: 1, zOffset: 16, length: 15, hasRamp: true },
      { kind: 'low_barrier', lane: 0, zOffset: 12, length: 0.9 },
      { kind: 'high_barrier', lane: 2, zOffset: 12, length: 0.9 },
    ],
    pickups: [
      ...buildCoinArc(0, 18, 5, 2.1, 1.0, 0),
      ...buildCoinArc(1, 10, 6, 2.4, 3.6, 0.35),
      ...buildCoinArc(2, 18, 5, 2.1, 1.0, 0),
      { kind: 'power_magnet', lane: 1, zOffset: 28, y: 3.9 },
    ],
  };
}
