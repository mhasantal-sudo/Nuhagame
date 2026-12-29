export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type LaneIndex = 0 | 1 | 2; // 0 = left, 1 = center, 2 = right

export type ObstacleKind =
  | 'low_barrier'      // jump over
  | 'high_barrier'     // slide under
  | 'train_holiday'    // tall crimson/green tram (stationary or moving)
  | 'train_boxcar'     // tall grey freight boxcar (stationary or moving)
  | 'train_ramp'       // train with climbable snowy ramp on front
  | 'ice_floe';        // floating safe ice pad inside icy canal gap (visual + step pad)

export type PickupKind =
  | 'coin'
  | 'stocking'
  | 'power_x2'
  | 'power_magnet'
  | 'power_board';

export type GroundKind = 'track' | 'canal';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  lane: LaneIndex;
  z: number;           // center Z in world (player runs toward -Z)
  length: number;      // Z extent
  width: number;       // X extent
  height: number;      // top Y height
  clearanceY: number;  // bottom Y (for high_barrier where player slides under)
  speed: number;       // approaching speed (+Z toward player, 0 = stationary)
  hasRamp?: boolean;
  hitChecked?: boolean;
  dismissed?: boolean;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  phase: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  coins: number;
  totalCoins: number;
  stockings: number;
  stockingTarget: number;
  baseMultiplier: number;
  effectiveMultiplier: number;
  x2Remaining: number;
  x2Duration: number;
  boardRemaining: number;
  boardDuration: number;
  magnetRemaining: number;
  magnetDuration: number;
  boardCount: number;
  distance: number;
  guardClose: boolean;
  lives: number;
  maxLives: number;
  placeIndex: number;
  placeName: string;
  newRecord: boolean;
  crashReason: 'train' | 'barrier' | 'water' | null;
  muted: boolean;
  toastText: string | null;
}

export interface SavedProgress {
  bestScore: number;
  totalCoins: number;
  boardCount: number;
  bestDistance: number;
}

export interface PlayerCollisionState {
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  vy: number;
  rolling: boolean;
  height: number;
}

export interface CollisionResult {
  type: 'none' | 'top' | 'stumble' | 'crash';
  surfaceY: number;
  obstacleId?: number;
}

export interface PatternObstacleSpec {
  kind: ObstacleKind;
  lane: LaneIndex;
  zOffset: number;     // positive offset ahead along the chunk (-Z)
  length: number;
  speed?: number;
  hasRamp?: boolean;
}

export interface PatternPickupSpec {
  kind: PickupKind;
  lane: LaneIndex;
  zOffset: number;
  y: number;
}

export interface TrackPattern {
  id: string;
  length: number;
  ground: GroundKind;
  obstacles: PatternObstacleSpec[];
  pickups: PatternPickupSpec[];
}
