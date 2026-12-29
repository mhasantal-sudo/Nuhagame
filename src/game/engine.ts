import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import {
  buildCandyCanePost,
  buildChristmasTree,
  buildGuardCharacter,
  buildHeroCharacter,
  buildHolidayBuilding,
  buildObstacleMesh,
  buildPickupMesh,
  type GuardRig,
  type HeroRig,
} from './models';
import {
  BASE_MULTIPLIER_START,
  clampLane,
  computeScoreIncrement,
  computeSpeed,
  DOUBLE_JUMP_VELOCITY,
  evaluateObstacleCollision,
  FAST_FALL_VELOCITY,
  getEffectiveMultiplier,
  getPlaceForDistance,
  GRAVITY,
  JUMP_VELOCITY,
  LANE_X,
  laneToX,
  loadSavedProgress,
  MAX_LIVES,
  pickTrackPattern,
  PLAYER_BASE_HEIGHT,
  PLAYER_ROLL_HEIGHT,
  POWER_BOARD_DURATION,
  POWER_MAGNET_DURATION,
  POWER_X2_DURATION,
  resolveCrashOutcome,
  ROLL_DURATION,
  saveProgress,
  START_SPEED,
  STOCKING_TARGET,
} from './rules';
import { createGameTextures, type GameTextureSet } from './textures';
import type {
  GamePhase,
  GroundKind,
  HudSnapshot,
  LaneIndex,
  ObstacleEntity,
  PickupEntity,
  SavedProgress,
} from './types';

interface ChunkVisual {
  zStart: number; // closer to +Z
  zEnd: number;   // further toward -Z
  length: number;
  ground: GroundKind;
  group: THREE.Group;
}

interface ActiveObstacle extends ObstacleEntity {
  mesh: THREE.Group;
}

interface ActivePickup extends PickupEntity {
  mesh: THREE.Group;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const _tmpVec = new THREE.Vector3();

function isSoftwareGlContext(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createSafeRenderer(): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    { antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false },
    { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
    { antialias: false, preserveDrawingBuffer: false },
  ];
  let lastError: unknown;
  for (const opts of attempts) {
    try {
      return new THREE.WebGLRenderer(opts);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('WebGL context could not be created');
}

export class WinterRunnerEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private audio = new GameAudio();

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: GameTextureSet;

  private hero: HeroRig;
  private guard: GuardRig;
  private worldGroup = new THREE.Group();
  private chunkVisuals: ChunkVisual[] = [];
  private obstacles: ActiveObstacle[] = [];
  private pickups: ActivePickup[] = [];
  private particles: Particle[] = [];
  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private skylineGroup = new THREE.Group();

  private phase: GamePhase = 'title';
  private progress: SavedProgress;

  // Player simulation state
  private lane: LaneIndex = 1;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private isGrounded = true;
  private groundY = 0;
  private rollTimer = 0;
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private airJumpsUsed = 0;
  private runCycle = 0;
  private squashX = 1;
  private squashY = 1;

  // Run state
  private speed = START_SPEED;
  private elapsedRun = 0;
  private worldScrollZ = 0; // total distance traveled
  private lastPlaceIndex = 0;
  private lives = MAX_LIVES;
  private score = 0;
  private coins = 0;
  private stockings = 0;
  private baseMultiplier = BASE_MULTIPLIER_START;
  private x2Remaining = 0;
  private boardRemaining = 0;
  private magnetRemaining = 0;
  private invulnerableTimer = 0;
  private stumbleTimer = 0;
  private guardOffsetZ = 2.6;
  private guardTargetOffsetZ = 2.6;
  private guardX = 0;
  private newRecord = false;
  private crashReason: 'train' | 'barrier' | 'water' | null = null;
  private toastText: string | null = null;
  private toastTimer = 0;

  // Feel / juice
  private trauma = 0;
  private hitstopTimer = 0;
  private titleClock = 0;
  private lastHudEmit = 0;
  private nextEntityId = 1;
  private nextChunkIndex = 0;
  private farthestChunkZ = 18;
  private lastSceneryZ = 16;
  private sceneryItems: THREE.Group[] = [];

  // Loop management
  private disposed = false;
  private frameId = 0;
  private lastFrameTime = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Touch swipe tracking (triggers immediately on pointermove for instant feel!)
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;
  private touchTriggered = false;
  private lastTapTime = 0;
  private slideCameraDip = 0;

  // Shared geometries/materials for chunks
  private railMat: THREE.MeshStandardMaterial;
  private sleeperMat: THREE.MeshStandardMaterial;
  private sidewalkMat: THREE.MeshStandardMaterial;
  private snowBankMat: THREE.MeshStandardMaterial;
  private trackBedMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private railGeo: THREE.BoxGeometry;
  private sleeperGeo: THREE.BoxGeometry;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.progress = loadSavedProgress(typeof window !== 'undefined' ? window.localStorage : null);

    this.renderer = createSafeRenderer();
    this.isSoftwareGl = isSoftwareGlContext(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // WebGL context safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Bright crisp winter daylight sky & deeper horizon fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x52a1f0);
    this.scene.fog = new THREE.Fog(0xaed6fb, 40, 140);

    // Balanced reflection environment (bright highlights on coins & rails without washing out walls!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.36;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.2, 220);
    this.camera.position.set(0.55, 1.95, 4.35);
    this.camera.lookAt(0, 1.18, -0.3);

    // Warm sun + cool winter sky/ground bounce light
    const hemi = new THREE.HemisphereLight(0xaad6ff, 0x4b5f78, 0.72);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d4, 1.42);
    sun.position.set(16, 26, 18);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -22;
      sun.shadow.camera.right = 22;
      sun.shadow.camera.top = 28;
      sun.shadow.camera.bottom = -28;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 75;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x9cd8ff, 0.72);
    rim.position.set(-14, 10, -20);
    this.scene.add(rim);

    // HD Procedural textures (max anisotropy up to 16 for razor-sharp angled rails & track bed!)
    this.textures = createGameTextures(this.renderer.capabilities.getMaxAnisotropy());

    // HD gradient sky backdrop dome with soft sunlit winter horizon glow
    const skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 130),
      new THREE.MeshBasicMaterial({ map: this.textures.skyDome, depthWrite: false, fog: false })
    );
    skyBackdrop.position.set(0, 38, -142);
    this.scene.add(skyBackdrop);

    // Shared track materials
    this.railMat = new THREE.MeshStandardMaterial({
      color: 0xb6d2ea,
      roughness: 0.24,
      metalness: 0.85,
    });
    this.sleeperMat = new THREE.MeshStandardMaterial({
      color: 0x5c3f26,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xbdd1e0,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.snowBankMat = new THREE.MeshStandardMaterial({
      color: 0xdff1ff,
      roughness: 0.95,
      metalness: 0.0,
    });
    this.trackBedMat = new THREE.MeshStandardMaterial({
      map: this.textures.trackBed,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.waterMat = new THREE.MeshStandardMaterial({
      map: this.textures.canalWater,
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.15,
      emissive: 0x0b4c7a,
      emissiveIntensity: 0.18,
    });
    this.railGeo = new THREE.BoxGeometry(0.14, 0.14, 1);
    this.sleeperGeo = new THREE.BoxGeometry(1.88, 0.1, 0.34);

    // Distant silhouette winter skyline
    this.buildSkyline();
    this.scene.add(this.skylineGroup);

    // Dynamic scrolling world group
    this.scene.add(this.worldGroup);

    // Hero character (the adorable child from the photo!)
    this.hero = buildHeroCharacter(this.textures);
    this.scene.add(this.hero.root);

    // Chasing blue-uniformed inspector/guard
    this.guard = buildGuardCharacter(this.textures);
    this.scene.add(this.guard.root);

    // Falling snow particles
    const snowCount = 190;
    this.snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 38;
      this.snowPositions[i * 3 + 1] = Math.random() * 18;
      this.snowPositions[i * 3 + 2] = -Math.random() * 58 + 10;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.28,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.scene.add(this.snowPoints);

    // Pooled particle bursts (zero GC inside tick)
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd533 });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5, active: false });
    }

    // Build initial winter station & tracks
    this.resetWorldObjects();
    this.syncBodyState();
    this.emitHud(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Listeners
    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  }

  private buildSkyline(): void {
    const towerMat = new THREE.MeshBasicMaterial({ color: 0x99cbf7 });
    const towerHeights = [28, 42, 34, 52, 38, 46, 26, 40, 32, 48, 30];
    for (let i = 0; i < towerHeights.length; i++) {
      const h = towerHeights[i];
      const w = 6 + (i % 3) * 3;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), towerMat);
      tower.position.set(-48 + i * 9.5, h * 0.5 - 2, -108 - (i % 2) * 8);
      this.skylineGroup.add(tower);
    }
    // High glowing blue winter sky pillar beam inspired by screenshot 1
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xaad9ff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 90), beamMat);
    beam.position.set(-14, 38, -98);
    this.skylineGroup.add(beam);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.handleWindowBlur);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    el.addEventListener('pointermove', this.handlePointerMove);
    el.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('pointercancel', this.handlePointerCancel);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleWindowBlur = (): void => {
    this.touchActive = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const key = e.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(key)) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (key === 'Enter' || key === ' ') {
        this.startRun();
      }
      return;
    }

    if (this.phase === 'gameover') {
      if (key === 'Enter' || key === ' ') {
        this.startRun();
      }
      return;
    }

    if (key === 'Escape' || key === 'p' || key === 'P') {
      this.togglePause();
      return;
    }

    if (key === 'm' || key === 'M') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing') return;

    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      this.shiftLane(-1);
    } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      this.shiftLane(1);
    } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
      this.triggerJump();
    } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
      this.triggerSlide();
    } else if (key === ' ' || key === 'e' || key === 'E' || key === 'Shift') {
      this.activateHoverboard();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    this.touchActive = true;
    this.touchTriggered = false;
    this.touchStartX = e.clientX;
    this.touchStartY = e.clientY;
    const now = performance.now();
    if (now - this.lastTapTime < 280) {
      this.activateHoverboard();
      this.lastTapTime = 0;
    } else {
      this.lastTapTime = now;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.touchActive || this.touchTriggered || this.phase !== 'playing') return;
    const dx = e.clientX - this.touchStartX;
    const dy = e.clientY - this.touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 22) return;
    this.touchTriggered = true;
    if (absX > absY) {
      this.shiftLane(dx > 0 ? 1 : -1);
    } else {
      if (dy < 0) this.triggerJump();
      else this.triggerSlide();
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.touchActive || this.phase !== 'playing') return;
    if (!this.touchTriggered) {
      const dx = e.clientX - this.touchStartX;
      const dy = e.clientY - this.touchStartY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (Math.max(absX, absY) >= 22) {
        if (absX > absY) {
          this.shiftLane(dx > 0 ? 1 : -1);
        } else {
          if (dy < 0) this.triggerJump();
          else this.triggerSlide();
        }
      }
    }
    this.touchActive = false;
    this.touchTriggered = false;
  };

  private handlePointerCancel = (): void => {
    this.touchActive = false;
    this.touchTriggered = false;
  };

  public startRun(): void {
    this.audio.unlock();
    this.audio.startMusic();
    this.phase = 'playing';
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.groundY = 0;
    this.rollTimer = 0;
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
    this.airJumpsUsed = 0;
    this.squashX = 1;
    this.squashY = 1;

    this.speed = START_SPEED;
    this.elapsedRun = 0;
    this.worldScrollZ = 0;
    this.lastPlaceIndex = 0;
    this.lives = MAX_LIVES;
    this.score = 0;
    this.coins = 0;
    this.stockings = 0;
    this.baseMultiplier = BASE_MULTIPLIER_START;
    this.x2Remaining = 0;
    this.boardRemaining = 0;
    this.magnetRemaining = 0;
    this.invulnerableTimer = 0;
    this.stumbleTimer = 0;
    this.guardOffsetZ = 2.65;
    this.guardTargetOffsetZ = 4.2;
    this.guardX = 0;
    this.newRecord = false;
    this.crashReason = null;
    this.toastText = null;
    this.toastTimer = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;

    this.hero.hoverboard.visible = false;
    this.hero.root.rotation.set(0, 0, 0);
    this.guard.root.visible = true;

    this.resetWorldObjects();
    this.syncBodyState();
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.stopMusic();
      this.syncBodyState();
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameTime = performance.now();
      this.audio.startMusic();
      this.syncBodyState();
      this.emitHud(true);
    }
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.audio.stopMusic();
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.rollTimer = 0;
    this.hero.hoverboard.visible = false;
    this.resetWorldObjects();
    this.syncBodyState();
    this.emitHud(true);
  }

  public toggleMute(): void {
    const muted = this.audio.toggleMute();
    if (!muted && this.phase === 'playing') {
      this.audio.startMusic();
    }
    this.emitHud(true);
  }

  public shiftLane(dir: -1 | 1): void {
    if (this.phase !== 'playing') return;
    const next = clampLane(this.lane + dir);
    if (next !== this.lane) {
      this.lane = next;
      this.audio.playLaneShift();
    }
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    // Allow snappy slide-cancel straight into a smooth high jump!
    if (this.rollTimer > 0) {
      this.rollTimer = 0;
    }
    // Gentle mid-air double jump so 4-year-olds can leap extra high joyfully!
    if (!this.isGrounded && this.coyoteTimer <= 0 && this.airJumpsUsed < 1) {
      this.airJumpsUsed = 1;
      this.playerVy = DOUBLE_JUMP_VELOCITY;
      this.squashX = 0.82;
      this.squashY = 1.26;
      this.audio.playJump();
      this.spawnBurst(this.playerX, this.playerY + 0.15, 0, 0xfff3a8, 7);
      return;
    }
    this.jumpBufferTimer = 0.18;
  }

  public triggerSlide(): void {
    if (this.phase !== 'playing') return;
    if (!this.isGrounded) {
      // Crisp fast-fall dive right into a smooth ground slide!
      this.playerVy = Math.min(this.playerVy, FAST_FALL_VELOCITY);
      this.rollTimer = ROLL_DURATION;
      this.squashX = 1.15;
      this.squashY = 0.78;
      this.audio.playSlide();
      return;
    }
    this.rollTimer = ROLL_DURATION;
    this.squashX = 1.2;
    this.squashY = 0.74;
    this.spawnBurst(this.playerX, this.playerY + 0.12, 0.25, 0xeef8ff, 4);
    this.audio.playSlide();
  }

  public activateHoverboard(): void {
    if (this.phase !== 'playing') return;
    if (this.boardRemaining > 0) return;
    if (this.progress.boardCount <= 0) {
      this.showToast('আর কোনো স্লে বোর্ড নেই');
      return;
    }
    this.progress.boardCount -= 1;
    saveProgress(typeof window !== 'undefined' ? window.localStorage : null, this.progress);
    this.boardRemaining = POWER_BOARD_DURATION;
    this.hero.hoverboard.visible = true;
    this.audio.playBoardOn();
    this.spawnBurst(this.playerX, this.playerY + 0.4, 0, 0xffd533, 12);
    this.showToast('স্লে বোর্ড চালু!');
    this.emitHud(true);
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastTimer = 1.7;
  }

  private syncBodyState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.phase;
    }
  }

  private resetWorldObjects(): void {
    for (const c of this.chunkVisuals) this.worldGroup.remove(c.group);
    for (const o of this.obstacles) this.worldGroup.remove(o.mesh);
    for (const p of this.pickups) this.worldGroup.remove(p.mesh);
    for (const s of this.sceneryItems) this.worldGroup.remove(s);
    this.chunkVisuals = [];
    this.obstacles = [];
    this.pickups = [];
    this.sceneryItems = [];

    this.nextChunkIndex = 0;
    this.farthestChunkZ = 14;
    this.lastSceneryZ = 16;

    // Starter flat station pad under the player & guard
    this.createGroundChunk(14, -4, 'track');
    this.farthestChunkZ = -4;

    // Populate initial chunks ahead
    for (let i = 0; i < 4; i++) {
      this.spawnNextChunk();
    }

    // Populate initial winter town scenery on both flanks
    while (this.lastSceneryZ > -130) {
      this.spawnSceneryPair(this.lastSceneryZ);
      this.lastSceneryZ -= 8.4;
    }

    // Position actors cleanly (face camera immediately on Title screen!)
    this.hero.root.position.set(0, 0, 0);
    this.hero.root.rotation.set(0, this.phase === 'title' ? Math.PI : 0, 0);
    this.guard.root.position.set(0, 0, 2.7);
  }

  private createGroundChunk(zStart: number, zEnd: number, ground: GroundKind): void {
    const length = zStart - zEnd;
    const midZ = (zStart + zEnd) * 0.5;
    const group = new THREE.Group();
    group.position.z = midZ;

    if (ground === 'track') {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, length + 0.08), this.trackBedMat);
      bed.position.y = -0.14;
      bed.receiveShadow = true;
      group.add(bed);

      // 3 parallel tracks: wooden sleepers + shiny steel rails
      const sleeperCount = Math.floor(length / 1.45);
      for (const lx of LANE_X) {
        for (let i = 0; i < sleeperCount; i++) {
          const sz = -length * 0.5 + 0.72 + i * (length / sleeperCount);
          const sleeper = new THREE.Mesh(this.sleeperGeo, this.sleeperMat);
          sleeper.position.set(lx, -0.01, sz);
          sleeper.receiveShadow = true;
          group.add(sleeper);
        }
        for (const railOff of [-0.66, 0.66]) {
          const rail = new THREE.Mesh(this.railGeo, this.railMat);
          rail.scale.set(1, 1, length + 0.06);
          rail.position.set(lx + railOff, 0.06, 0);
          group.add(rail);
        }
      }
    } else {
      // Bright icy blue winter canal water section (screenshot 1!)
      const water = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.2, length + 0.1), this.waterMat);
      water.position.y = -0.22;
      water.receiveShadow = true;
      group.add(water);

      // Low icy retaining walls flanking the canal
      for (const sx of [-5.25, 5.25]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, length + 0.1), this.snowBankMat);
        edge.position.set(sx, 0.1, 0);
        group.add(edge);
      }
    }

    // Left & right snowy sidewalks
    for (const sx of [-7.4, 7.4]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.42, length + 0.1), this.sidewalkMat);
      walk.position.set(sx, 0.05, 0);
      walk.receiveShadow = true;
      group.add(walk);
    }

    this.worldGroup.add(group);
    this.chunkVisuals.push({ zStart, zEnd, length, ground, group });
  }

  private spawnNextChunk(): void {
    const pattern = pickTrackPattern(this.nextChunkIndex);
    const zStart = this.farthestChunkZ;
    const zEnd = zStart - pattern.length;
    this.createGroundChunk(zStart, zEnd, pattern.ground);

    for (const spec of pattern.obstacles) {
      const id = this.nextEntityId++;
      const z = zStart - spec.zOffset;
      const mesh = buildObstacleMesh(spec.kind, spec.length, this.textures);
      mesh.position.set(LANE_X[spec.lane], 0, z);
      this.worldGroup.add(mesh);

      const height =
        spec.kind === 'low_barrier'
          ? 1.15
          : spec.kind === 'high_barrier'
            ? 2.48
            : spec.kind === 'ice_floe'
              ? 0.24
              : 3.1;
      const clearanceY = spec.kind === 'high_barrier' ? 1.26 : 0;

      this.obstacles.push({
        id,
        kind: spec.kind,
        lane: spec.lane,
        z,
        length: spec.length,
        width: spec.kind === 'ice_floe' ? 2.4 : spec.kind === 'high_barrier' ? 2.4 : 2.25,
        height,
        clearanceY,
        speed: spec.speed ?? 0,
        hasRamp: spec.hasRamp,
        mesh,
      });
    }

    for (const pSpec of pattern.pickups) {
      const id = this.nextEntityId++;
      const z = zStart - pSpec.zOffset;
      const x = LANE_X[pSpec.lane];
      const mesh = buildPickupMesh(pSpec.kind);
      mesh.position.set(x, pSpec.y, z);
      this.worldGroup.add(mesh);

      this.pickups.push({
        id,
        kind: pSpec.kind,
        lane: pSpec.lane,
        x,
        y: pSpec.y,
        z,
        collected: false,
        phase: Math.random() * Math.PI * 2,
        mesh,
      });
    }

    this.farthestChunkZ = zEnd;
    this.nextChunkIndex += 1;
  }

  private spawnSceneryPair(zPos: number): void {
    const seed = Math.abs(Math.floor(zPos * 0.7)) + Math.floor(Math.random() * 5);

    for (const side of [-1, 1] as const) {
      const container = new THREE.Group();
      const bldg = buildHolidayBuilding(seed + (side === 1 ? 2 : 0), side, this.textures);
      bldg.position.set(side * 9.8, 0.22, 0);
      container.add(bldg);

      // Festive sidewalk props: Christmas tree or candy-cane post tucked cleanly along curb
      if (seed % 2 === 0) {
        const tree = buildChristmasTree();
        tree.position.set(side * 6.0, 0.24, 2.8);
        tree.scale.setScalar(0.76 + (seed % 3) * 0.06);
        container.add(tree);
      } else {
        const cane = buildCandyCanePost();
        cane.position.set(side * 5.85, 0.24, -1.5);
        container.add(cane);
      }

      container.position.z = zPos;
      this.worldGroup.add(container);
      this.sceneryItems.push(container);
    }

    // Overhead festive glowing winter garland lights strung high along a true curved cable
    if (seed % 2 === 0) {
      const arch = new THREE.Group();
      const wirePoints: THREE.Vector3[] = [];
      const count = 12;
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        wirePoints.push(new THREE.Vector3(-7.4 + t * 14.8, 7.65 - Math.sin(t * Math.PI) * 0.72, 0));
      }
      const curve = new THREE.CatmullRomCurve3(wirePoints);
      const wireMat = new THREE.MeshBasicMaterial({ color: 0x1f3d2f });
      const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.032, 6, false), wireMat);
      arch.add(cord);

      const socketMat = new THREE.MeshBasicMaterial({ color: 0x264034 });
      const bulbColors = [0xffe478, 0xff6b7f, 0x6dd9ff, 0xffb84d];
      const bulbGeo = new THREE.SphereGeometry(0.1, 12, 10);
      const socketGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.07, 8);
      for (let i = 1; i < count; i++) {
        const pt = curve.getPoint(i / count);
        const socket = new THREE.Mesh(socketGeo, socketMat);
        socket.position.set(pt.x, pt.y - 0.03, 0);
        arch.add(socket);

        const bulb = new THREE.Mesh(
          bulbGeo,
          new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length] })
        );
        bulb.position.set(pt.x, pt.y - 0.1, 0);
        arch.add(bulb);
      }
      arch.position.z = zPos;
      this.worldGroup.add(arch);
      this.sceneryItems.push(arch);
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.25;
      p.vx = (Math.random() - 0.5) * 8;
      p.vy = 2 + Math.random() * 6;
      p.vz = (Math.random() - 0.5) * 5;
      p.mesh.position.set(x, y, z);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 6 * dt;
      p.mesh.rotation.y += 5 * dt;
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, s));
    }
  }

  private updateSnow(dt: number, scrollVel: number): void {
    for (let i = 0; i < this.snowPositions.length; i += 3) {
      this.snowPositions[i] += Math.sin(this.titleClock + i) * 0.45 * dt;
      this.snowPositions[i + 1] -= (2.2 + (i % 5) * 0.35) * dt;
      this.snowPositions[i + 2] += scrollVel * 0.45 * dt;
      if (this.snowPositions[i + 1] < 0) {
        this.snowPositions[i + 1] = 16 + Math.random() * 3;
      }
      if (this.snowPositions[i + 2] > 12) {
        this.snowPositions[i + 2] = -48 - Math.random() * 8;
        this.snowPositions[i] = (Math.random() - 0.5) * 38;
      }
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;
  }

  private animateHeroPose(dt: number, running: boolean, speed: number): void {
    if (!running) {
      // Title screen: face camera smiling warmly with playful little idle bounce & wave!
      this.hero.root.rotation.y = THREE.MathUtils.damp(this.hero.root.rotation.y, Math.PI, 8, dt);
      this.hero.body.position.y = 0.62 + Math.sin(this.titleClock * 3.4) * 0.04;
      this.hero.leftArm.rotation.x = -0.35 + Math.sin(this.titleClock * 2.5) * 0.12;
      this.hero.rightArm.rotation.x = -2.2 + Math.sin(this.titleClock * 7.5) * 0.28; // cheerful wave!
      this.hero.rightArm.rotation.z = -0.25;
      this.hero.leftLeg.rotation.x = 0;
      this.hero.rightLeg.rotation.x = 0;
      this.hero.scarfTailL.rotation.x = 0.28 + Math.sin(this.titleClock * 4.5) * 0.12;
      this.hero.scarfTailR.rotation.x = 0.22 + Math.cos(this.titleClock * 4.2) * 0.12;
      this.hero.head.rotation.z = Math.sin(this.titleClock * 2.1) * 0.06;
      this.hero.body.rotation.x = 0;
      this.hero.body.scale.set(1, 1, 1);
      return;
    }

    this.hero.root.rotation.y = THREE.MathUtils.damp(this.hero.root.rotation.y, 0, 14, dt);
    this.runCycle += dt * (speed * 0.78);
    const swing = Math.sin(this.runCycle);

    // Smooth squash & stretch damping
    this.squashX = THREE.MathUtils.damp(this.squashX, 1, 12, dt);
    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 12, dt);
    this.hero.body.scale.set(this.squashX, this.squashY, this.squashX);

    // Target pose parameters — smoothly damped every frame so ZERO hard snapping!
    let targetBodyY = 0.62 + Math.abs(swing) * 0.09;
    let targetBodyRotX = 0.14;
    let targetRootRotZ = (laneToX(this.lane) - this.playerX) * -0.075;
    let targetLegL = swing * 0.95;
    let targetLegR = -swing * 0.95;
    let targetArmLX = -swing * 0.85;
    let targetArmRX = swing * 0.85;
    let targetArmLZ = 0.15;
    let targetArmRZ = -0.15;
    let poseSpeed = 16;

    if (this.rollTimer > 0) {
      // Silky low winter slide-glide pose under high barriers!
      poseSpeed = 20;
      targetBodyY = 0.36;
      targetBodyRotX = 0.96;
      targetLegL = -0.78;
      targetLegR = 0.42;
      targetArmLX = 0.68;
      targetArmRX = 0.68;
      targetArmLZ = 0.44;
      targetArmRZ = -0.44;
    } else if (this.boardRemaining > 0) {
      // Riding the golden wooden sleigh hoverboard!
      poseSpeed = 14;
      targetBodyY = 0.8 + Math.sin(this.titleClock * 8) * 0.04;
      targetBodyRotX = 0.08;
      targetRootRotZ = (laneToX(this.lane) - this.playerX) * -0.095;
      targetArmLX = -0.45;
      targetArmRX = -0.45;
      targetArmLZ = 0.58;
      targetArmRZ = -0.58;
      targetLegL = -0.24;
      targetLegR = 0.24;
      this.hero.hoverboard.rotation.z = THREE.MathUtils.damp(
        this.hero.hoverboard.rotation.z,
        Math.sin(this.titleClock * 6) * 0.06 + (laneToX(this.lane) - this.playerX) * -0.06,
        12,
        dt
      );
    } else if (!this.isGrounded) {
      // Graceful joyful airborne jump pose (smooth upward arms + tucked legs!)
      poseSpeed = 14;
      const apexFactor = Math.max(-1, Math.min(1, this.playerVy / 10));
      targetBodyY = 0.66;
      targetBodyRotX = -0.08 * apexFactor + 0.08;
      targetRootRotZ = (laneToX(this.lane) - this.playerX) * -0.075;
      targetArmLX = -2.25 - 0.15 * apexFactor;
      targetArmRX = -2.25 - 0.15 * apexFactor;
      targetArmLZ = 0.36;
      targetArmRZ = -0.36;
      targetLegL = -0.58 - 0.16 * apexFactor;
      targetLegR = 0.38;
    }

    this.hero.body.position.y = THREE.MathUtils.damp(this.hero.body.position.y, targetBodyY, poseSpeed, dt);
    this.hero.body.rotation.x = THREE.MathUtils.damp(this.hero.body.rotation.x, targetBodyRotX, poseSpeed, dt);
    this.hero.root.rotation.z = THREE.MathUtils.damp(this.hero.root.rotation.z, targetRootRotZ, 12, dt);
    this.hero.leftLeg.rotation.x = THREE.MathUtils.damp(this.hero.leftLeg.rotation.x, targetLegL, poseSpeed, dt);
    this.hero.rightLeg.rotation.x = THREE.MathUtils.damp(this.hero.rightLeg.rotation.x, targetLegR, poseSpeed, dt);
    this.hero.leftArm.rotation.x = THREE.MathUtils.damp(this.hero.leftArm.rotation.x, targetArmLX, poseSpeed, dt);
    this.hero.rightArm.rotation.x = THREE.MathUtils.damp(this.hero.rightArm.rotation.x, targetArmRX, poseSpeed, dt);
    this.hero.leftArm.rotation.z = THREE.MathUtils.damp(this.hero.leftArm.rotation.z, targetArmLZ, poseSpeed, dt);
    this.hero.rightArm.rotation.z = THREE.MathUtils.damp(this.hero.rightArm.rotation.z, targetArmRZ, poseSpeed, dt);

    // Fluttering orange scarf trails in the winter breeze!
    const scarfTargetL = (this.rollTimer > 0 ? 1.15 : 0.68) + Math.sin(this.titleClock * 16) * 0.22;
    const scarfTargetR = (this.rollTimer > 0 ? 1.05 : 0.56) + Math.cos(this.titleClock * 15) * 0.22;
    this.hero.scarfTailL.rotation.x = THREE.MathUtils.damp(this.hero.scarfTailL.rotation.x, scarfTargetL, 14, dt);
    this.hero.scarfTailR.rotation.x = THREE.MathUtils.damp(this.hero.scarfTailR.rotation.x, scarfTargetR, 14, dt);
    this.hero.head.rotation.z = THREE.MathUtils.damp(this.hero.head.rotation.z, Math.sin(this.runCycle * 0.5) * 0.04, 10, dt);

    // Blink briefly during post-hoverboard invulnerability
    this.hero.body.visible =
      this.invulnerableTimer > 0 ? Math.floor(this.invulnerableTimer * 18) % 2 === 0 : true;
    this.hero.contactShadow.scale.setScalar(Math.max(0.45, 1 - this.playerY * 0.12));
    this.hero.contactShadow.position.y = 0.03 - this.playerY + this.groundY;
  }

  private animateGuard(dt: number, speed: number): void {
    this.guardOffsetZ = THREE.MathUtils.damp(this.guardOffsetZ, this.guardTargetOffsetZ, 4.5, dt);
    this.guardX = THREE.MathUtils.damp(this.guardX, this.playerX, 5.2, dt);
    this.guard.root.position.set(this.guardX, 0, this.guardOffsetZ);

    const gSwing = Math.sin(this.runCycle * 0.95 + 0.4);
    this.guard.body.position.y = 0.78 + Math.abs(gSwing) * 0.08;
    this.guard.body.rotation.x = 0.18;
    this.guard.leftLeg.rotation.x = gSwing * 0.85;
    this.guard.rightLeg.rotation.x = -gSwing * 0.85;
    this.guard.leftArm.rotation.x = -gSwing * 0.95;
    this.guard.rightArm.rotation.x = gSwing * 0.95;
    this.guard.root.visible = this.guardOffsetZ < 9.5;
    void speed;
  }

  private stepSimulation(dt: number): void {
    this.titleClock += dt;

    if (this.phase === 'title') {
      this.animateHeroPose(dt, false, 0);
      this.hero.root.position.set(0, 0, 0);
      this.guard.root.visible = false;
      this.updateSnow(dt, 3.0);
      this.updateParticles(dt);

      // Gentle living winter showcase camera framing the smiling child right on the track
      const targetCamX = Math.sin(this.titleClock * 0.45) * 0.45 + 0.55;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 4, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.95, 4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 4.35, 4, dt);
      _tmpVec.set(0, 1.18, -0.3);
      this.camera.lookAt(_tmpVec);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.updateParticles(dt);
      this.updateSnow(dt, this.phase === 'gameover' ? 1.5 : 0);
      return;
    }

    // Playing state!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.trauma = Math.max(0, this.trauma - dt * 1.4);
      this.updateParticles(dt);
      return;
    }

    this.elapsedRun += dt;
    this.speed = computeSpeed(this.elapsedRun);
    const moveDz = this.speed * dt;
    this.worldScrollZ += moveDz;

    // Score ticks up continuously by distance & multiplier
    const prevScoreFloor = Math.floor(this.score);
    this.score += computeScoreIncrement(moveDz, this.baseMultiplier, this.x2Remaining);
    if (Math.floor(this.score) > prevScoreFloor && this.score > this.progress.bestScore && this.progress.bestScore > 0 && !this.newRecord) {
      this.newRecord = true;
      this.showToast('নতুন সর্বোচ্চ স্কোর!');
    }

    // Timers
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.invulnerableTimer > 0) this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    if (this.stumbleTimer > 0) {
      this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
      if (this.stumbleTimer === 0) {
        this.guardTargetOffsetZ = 6.2; // guard falls back if she runs cleanly
      }
    }
    if (this.x2Remaining > 0) this.x2Remaining = Math.max(0, this.x2Remaining - dt);
    if (this.magnetRemaining > 0) this.magnetRemaining = Math.max(0, this.magnetRemaining - dt);
    if (this.boardRemaining > 0) {
      this.boardRemaining = Math.max(0, this.boardRemaining - dt);
      if (this.boardRemaining === 0) {
        this.hero.hoverboard.visible = false;
      }
    }
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer === 0) this.toastText = null;
    }

    // Check place milestone celebration toast across all 8 locations
    const curPlace = getPlaceForDistance(this.worldScrollZ);
    if (curPlace.index !== this.lastPlaceIndex) {
      this.lastPlaceIndex = curPlace.index;
      this.showToast(`স্বাগতম: ${curPlace.name}!`);
      this.spawnBurst(this.playerX, this.playerY + 1.4, -1, 0xffe45e, 10);
    }

    // Horizontal lane damping
    this.playerX = THREE.MathUtils.damp(this.playerX, laneToX(this.lane), 16, dt);

    // Coyote time & buffered super-high jump
    if (this.isGrounded) {
      this.coyoteTimer = 0.14;
      this.airJumpsUsed = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVy = JUMP_VELOCITY;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.airJumpsUsed = 0;
      this.rollTimer = 0;
      this.squashX = 0.82;
      this.squashY = 1.24;
      this.audio.playJump();
      this.spawnBurst(this.playerX, this.playerY + 0.1, 0, 0xe8f6ff, 6);
    }

    // Vertical gravity & landing
    const prevY = this.playerY;
    this.playerVy -= GRAVITY * dt;
    this.playerY += this.playerVy * dt;

    // Scroll world chunks toward +Z (player stays at z=0)
    for (const chunk of this.chunkVisuals) {
      chunk.zStart += moveDz;
      chunk.zEnd += moveDz;
      chunk.group.position.z += moveDz;
    }
    this.farthestChunkZ += moveDz;

    // Scroll side buildings & trees
    for (let i = this.sceneryItems.length - 1; i >= 0; i--) {
      const s = this.sceneryItems[i];
      s.position.z += moveDz;
      if (s.position.z > 22) {
        this.worldGroup.remove(s);
        this.sceneryItems.splice(i, 1);
      }
    }
    this.lastSceneryZ += moveDz;
    while (this.lastSceneryZ > -130) {
      this.spawnSceneryPair(this.lastSceneryZ);
      this.lastSceneryZ -= 8.4;
    }

    // Remove old ground chunks & spawn fresh ones ahead
    while (this.chunkVisuals.length > 0 && this.chunkVisuals[0].zEnd > 22) {
      const old = this.chunkVisuals.shift()!;
      this.worldGroup.remove(old.group);
    }
    while (this.farthestChunkZ > -115) {
      this.spawnNextChunk();
    }

    // Update obstacles & evaluate collisions
    let supportY = 0;
    const playerHeight = this.rollTimer > 0 ? PLAYER_ROLL_HEIGHT : PLAYER_BASE_HEIGHT;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      // Approaching trains also move toward +Z when close
      const extraDz = obs.z > -72 && obs.speed > 0 ? obs.speed * dt : 0;
      obs.z += moveDz + extraDz;
      obs.mesh.position.z = obs.z;

      if (obs.kind === 'ice_floe') {
        obs.mesh.position.y = Math.sin(this.titleClock * 3 + obs.id) * 0.05;
      }

      if (obs.z > 20) {
        this.worldGroup.remove(obs.mesh);
        this.obstacles.splice(i, 1);
        continue;
      }

      const res = evaluateObstacleCollision(
        {
          lane: this.lane,
          x: this.playerX,
          y: prevY,
          z: 0,
          vy: this.playerVy,
          rolling: this.rollTimer > 0,
          height: playerHeight,
        },
        obs
      );

      if (res.type === 'top') {
        supportY = Math.max(supportY, res.surfaceY);
      } else if (res.type === 'stumble' && !obs.hitChecked) {
        obs.hitChecked = true;
        this.handleStumble(obs);
      } else if (res.type === 'crash' && !obs.dismissed) {
        this.handleCrash(obs);
        if (this.phase !== 'playing') return;
      }
    }

    this.groundY = supportY;
    if (this.playerY <= supportY) {
      if (!this.isGrounded && this.playerVy < -8) {
        this.squashX = 1.2;
        this.squashY = 0.8;
        this.audio.playLand();
        this.spawnBurst(this.playerX, supportY + 0.05, 0, 0xe8f6ff, 4);
      }
      this.playerY = supportY;
      this.playerVy = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }

    // Update pickups & magnet pull
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.z += moveDz;

      if (p.collected || p.z > 14) {
        this.worldGroup.remove(p.mesh);
        this.pickups.splice(i, 1);
        continue;
      }

      // Spin pickup playfully
      p.mesh.rotation.y += dt * 3.2;
      const bob = Math.sin(this.titleClock * 5 + p.phase) * 0.1;

      if (this.magnetRemaining > 0 && p.kind === 'coin' && p.z > -15 && p.z < 3) {
        p.x = THREE.MathUtils.damp(p.x, this.playerX, 11, dt);
        p.y = THREE.MathUtils.damp(p.y, this.playerY + 1.0, 11, dt);
        p.z = THREE.MathUtils.damp(p.z, 0, 11, dt);
      }

      p.mesh.position.set(p.x, p.y + bob, p.z);

      // Forgiving wide pickup distance check for young kids
      const dx = p.x - this.playerX;
      const dy = p.y - (this.playerY + 0.9);
      const dz = p.z;
      const radius = p.kind === 'coin' ? 1.55 : 1.65;
      if (dx * dx + dy * dy + dz * dz < radius * radius) {
        p.collected = true;
        this.collectPickup(p);
      }
    }

    // Hero & guard positions and poses
    this.hero.root.position.set(this.playerX, this.playerY, 0);
    this.animateHeroPose(dt, true, this.speed);
    this.animateGuard(dt, this.speed);
    this.updateSnow(dt, this.speed);
    this.updateParticles(dt);

    // Smooth chase camera with subtle speed FOV kick + silky slide dip + decaying trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const shake = this.trauma * this.trauma * 0.55;
    const targetFov = 56 + (this.speed - START_SPEED) * 0.42 + (this.boardRemaining > 0 ? 4 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }

    const desiredDip = this.rollTimer > 0 ? -0.58 : 0;
    this.slideCameraDip = THREE.MathUtils.damp(this.slideCameraDip, desiredDip, 11, dt);

    const camTargetX = this.playerX * 0.62;
    const camTargetY = Math.max(3.45, 4.45 + this.playerY * 0.36 + this.slideCameraDip);
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camTargetX, 8, dt) + (Math.random() - 0.5) * shake;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camTargetY, 9.5, dt) + (Math.random() - 0.5) * shake;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 7.5, 5.5, dt);
    _tmpVec.set(this.playerX * 0.42, 1.55 + this.playerY * 0.28 + this.slideCameraDip * 0.55, -10.5);
    this.camera.lookAt(_tmpVec);

    // Throttled HUD updates (~10Hz)
    const now = performance.now();
    if (now - this.lastHudEmit > 95) {
      this.emitHud(false);
    }
  }

  private collectPickup(p: PickupEntity): void {
    if (p.kind === 'coin') {
      this.coins += 1;
      this.score += 10 * getEffectiveMultiplier(this.baseMultiplier, this.x2Remaining) * 0.15;
      this.audio.playCoin();
      this.spawnBurst(p.x, p.y, p.z, 0xffdd33, 5);
    } else if (p.kind === 'stocking') {
      this.stockings += 1;
      this.audio.playStocking();
      this.spawnBurst(p.x, p.y, p.z, 0xff4455, 10);
      if (this.stockings >= STOCKING_TARGET) {
        this.stockings = 0;
        this.baseMultiplier += 1;
        this.coins += 50;
        this.score += 500;
        this.showToast('বোনাস +৫০ কয়েন! গুণক বেড়েছে');
      }
      this.emitHud(true);
    } else if (p.kind === 'power_x2') {
      this.x2Remaining = POWER_X2_DURATION;
      this.audio.playPowerUp();
      this.spawnBurst(p.x, p.y, p.z, 0x33aaff, 12);
      this.showToast('২ গুণ স্কোর চালু!');
      this.emitHud(true);
    } else if (p.kind === 'power_magnet') {
      this.magnetRemaining = POWER_MAGNET_DURATION;
      this.audio.playPowerUp();
      this.spawnBurst(p.x, p.y, p.z, 0xff5555, 12);
      this.showToast('কয়েন ম্যাগনেট চালু!');
      this.emitHud(true);
    } else if (p.kind === 'power_board') {
      this.progress.boardCount += 1;
      saveProgress(typeof window !== 'undefined' ? window.localStorage : null, this.progress);
      this.audio.playBoardOn();
      this.spawnBurst(p.x, p.y, p.z, 0xffca28, 10);
      this.showToast('+১ স্লে হোভারবোর্ড!');
      this.emitHud(true);
    }
  }

  private handleStumble(obs: ActiveObstacle): void {
    // Push player cleanly back into her target lane
    const otherSide = this.playerX >= LANE_X[obs.lane] ? 1 : -1;
    this.lane = clampLane(obs.lane + otherSide);
    this.trauma = 0.45;
    this.stumbleTimer = 4.5;
    this.guardTargetOffsetZ = Math.max(2.05, 4.2 - (MAX_LIVES - this.lives) * 0.9);
    this.audio.playStumble();
    this.spawnBurst(this.playerX, this.playerY + 0.9, 0, 0xffffff, 8);
    this.showToast('সাবধান বাবু! মা কাছে আসছে');
    this.emitHud(true);
  }

  private handleCrash(obs: ActiveObstacle): void {
    const outcome = resolveCrashOutcome({
      boardRemaining: this.boardRemaining,
      invulnerableTimer: this.invulnerableTimer,
      stumbleTimer: this.stumbleTimer,
      lives: this.lives,
    });

    if (outcome.action === 'ignore') return;

    if (outcome.action === 'board_save') {
      this.boardRemaining = outcome.newBoardRemaining;
      this.invulnerableTimer = outcome.newInvulnerableTimer;
      this.hero.hoverboard.visible = false;
      obs.dismissed = true;
      obs.mesh.visible = false;
      this.trauma = 0.65;
      this.hitstopTimer = 0.05;
      this.audio.playBoardSave();
      this.spawnBurst(this.playerX, this.playerY + 0.8, 0, 0xffb733, 22);
      this.showToast('হোভারবোর্ড রক্ষা করেছে!');
      this.emitHud(true);
      return;
    }

    if (outcome.action === 'hit') {
      this.lives = outcome.newLives;
      this.invulnerableTimer = outcome.newInvulnerableTimer;
      this.stumbleTimer = 6.0;
      this.guardTargetOffsetZ = outcome.newLives === 2 ? 2.55 : 1.75;
      obs.dismissed = true;
      obs.mesh.visible = false;
      this.trauma = 0.65;
      this.hitstopTimer = 0.06;
      this.audio.playStumble();
      this.spawnBurst(this.playerX, this.playerY + 0.9, 0, 0xffe066, 16);
      this.showToast(
        outcome.newLives === 2
          ? 'আঘাত লেগেছে! আর ২ বার সুযোগ আছে'
          : 'সাবধান! মা প্রায় ধরে ফেলেছে!'
      );
      this.emitHud(true);
      return;
    }

    // 3rd hit: Mother catches Babu!
    this.lives = 0;
    this.crashReason = obs.kind === 'low_barrier' || obs.kind === 'high_barrier' ? 'barrier' : 'train';
    this.trauma = 0.85;
    this.hitstopTimer = 0.08;
    this.guardOffsetZ = 1.15;
    this.guard.root.position.set(this.playerX, 0, 1.15);
    this.guard.root.visible = true;
    this.spawnBurst(this.playerX, this.playerY + 1.0, 0, 0xff9ec2, 22);
    this.audio.playCrash();

    const finalScore = Math.floor(this.score);
    const finalDist = Math.floor(this.worldScrollZ);
    if (finalScore > this.progress.bestScore) {
      this.progress.bestScore = finalScore;
      this.newRecord = true;
    }
    this.progress.totalCoins += this.coins;
    if (finalDist > this.progress.bestDistance) {
      this.progress.bestDistance = finalDist;
    }
    saveProgress(typeof window !== 'undefined' ? window.localStorage : null, this.progress);

    this.phase = 'gameover';
    this.syncBodyState();
    this.emitHud(true);
  }

  private emitHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 90) return;
    this.lastHudEmit = now;

    const place = getPlaceForDistance(this.worldScrollZ);

    this.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      bestScore: Math.max(this.progress.bestScore, Math.floor(this.score)),
      coins: this.coins,
      totalCoins: this.progress.totalCoins,
      stockings: this.stockings,
      stockingTarget: STOCKING_TARGET,
      baseMultiplier: this.baseMultiplier,
      effectiveMultiplier: getEffectiveMultiplier(this.baseMultiplier, this.x2Remaining),
      x2Remaining: this.x2Remaining,
      x2Duration: POWER_X2_DURATION,
      boardRemaining: this.boardRemaining,
      boardDuration: POWER_BOARD_DURATION,
      magnetRemaining: this.magnetRemaining,
      magnetDuration: POWER_MAGNET_DURATION,
      boardCount: this.progress.boardCount,
      distance: Math.floor(this.worldScrollZ),
      guardClose: this.stumbleTimer > 0,
      lives: this.lives,
      maxLives: MAX_LIVES,
      placeIndex: place.index,
      placeName: place.name,
      newRecord: this.newRecord,
      crashReason: this.crashReason,
      muted: this.audio.isMuted(),
      toastText: this.toastText,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.handleWindowBlur);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('pointermove', this.handlePointerMove);
    el.removeEventListener('pointerup', this.handlePointerUp);
    el.removeEventListener('pointercancel', this.handlePointerCancel);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    this.textures.dispose();
    this.railMat.dispose();
    this.sleeperMat.dispose();
    this.sidewalkMat.dispose();
    this.snowBankMat.dispose();
    this.trackBedMat.dispose();
    this.waterMat.dispose();
    this.railGeo.dispose();
    this.sleeperGeo.dispose();
    this.renderer.dispose();
  }
}
