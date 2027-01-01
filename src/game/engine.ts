import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { KidCommentary } from './commentary';
import {
  buildCandyCanePost,
  buildChristmasTree,
  buildGuardCharacter,
  buildHeroCharacter,
  buildHolidayBuilding,
  buildJuhaCharacter,
  buildObstacleMesh,
  buildPickupMesh,
  buildRoadSignboard,
  type GuardRig,
  type HeroRig,
  type JuhaRig,
} from './models';
import {
  BASE_MULTIPLIER_START,
  clampLane,
  computeRoadBumpOffset,
  computeScoreIncrement,
  computeSpeed,
  DOUBLE_JUMP_VELOCITY,
  evaluateObstacleCollision,
  FAST_FALL_VELOCITY,
  findSafeLaneAtZ,
  getBiomeSpeedBonus,
  getEffectiveMultiplier,
  getNextPlace,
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
  PatternObstacleSpec,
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

function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    Math.min(window.innerWidth, window.innerHeight) < 700
  );
}

function createSafeRenderer(mobile: boolean): THREE.WebGLRenderer {
  return new THREE.WebGLRenderer({
    antialias: !mobile,
    powerPreference: 'default',
    failIfMajorPerformanceCaveat: false,
  });
}

export class WinterRunnerEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private audio = new GameAudio();

  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: GameTextureSet;

  private hero: HeroRig;
  private juha: JuhaRig;
  private guard: GuardRig;
  private commentary: KidCommentary;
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
  private juhaX = 1.05;
  private juhaY = 0;
  private currentGround: GroundKind = 'highway';
  private lastGroundAnnounced: GroundKind = 'highway';
  private biomeSpeedBonus = 0;
  private isFallingInPit = false;
  private pitFallTimer = 0;
  private roadBumpY = 0;
  private sceneryCounter = 0;
  private coinStreakCount = 0;
  private newRecord = false;
  private crashReason: 'train' | 'barrier' | 'water' | 'pit' | null = null;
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
  private contextLost = false;
  private frameId = 0;
  private lastFrameTime = 0;
  private resizeObserver: ResizeObserver | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  // Touch swipe tracking (triggers immediately on pointermove for instant feel!)
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;
  private touchTriggered = false;
  private lastTapTime = 0;
  private slideCameraDip = 0;

  // Shared geometries/materials for Barishal–Betagi & pink Subway-style biome road chunks (never disposed during recycling)
  private grassBankMat: THREE.MeshStandardMaterial;
  private dirtRoadMat: THREE.MeshStandardMaterial;
  private trackBedMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private curbMat: THREE.MeshStandardMaterial;
  private pinkCurbMat: THREE.MeshStandardMaterial;
  private tunnelWallMat: THREE.MeshStandardMaterial;
  private tunnelRoofMat: THREE.MeshStandardMaterial;
  private tunnelArchMat: THREE.MeshStandardMaterial;
  private tunnelGlowMat: THREE.MeshBasicMaterial;
  private slipperRoadMat: THREE.MeshStandardMaterial;
  private slipperRailMat: THREE.MeshStandardMaterial;
  private skywayRoadMat: THREE.MeshStandardMaterial;
  private skywayRailMat: THREE.MeshStandardMaterial;
  private brokenRoadMat: THREE.MeshStandardMaterial;
  private brokenCurbMat: THREE.MeshStandardMaterial;
  private cloudMat: THREE.MeshStandardMaterial;
  private sharedChunkMaterials = new Set<THREE.Material>();

  // Pre-allocated color targets for zero-GC Subway Surfers-style sky/fog mood lerping
  private targetBgColor = new THREE.Color(0xffb6d9);
  private targetFogColor = new THREE.Color(0xffd9ec);

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.progress = loadSavedProgress(typeof window !== 'undefined' ? window.localStorage : null);

    this.isMobile = isMobileDevice();
    this.renderer = createSafeRenderer(this.isMobile);
    this.isSoftwareGl = isSoftwareGlContext(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.isMobile ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    // Cap DPR strongly on phones (<= 1.25) and desktop (<= 2.0) to eliminate lag/hanging & VRAM spikes
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : this.isMobile
          ? Math.min(window.devicePixelRatio || 1, 1.25)
          : Math.min(window.devicePixelRatio || 1, 2)
    );
    // Disable expensive real-time shadow pass on mobile GPUs (characters already have soft contact shadows!)
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isMobile;
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Properly pause rendering on WebGL context loss & resume on restore so Chromium never blocks the page
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Dreamy pastel cotton-candy pink Subway Surfers-style sky & soft rosy horizon mist
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xffb6d9);
    this.scene.fog = new THREE.Fog(0xffd9ec, this.isMobile ? 32 : 42, this.isMobile ? 104 : 148);

    // Skip heavy RoomEnvironment PBR pass on phones for silky-smooth frame rates
    if (!this.isMobile) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.34;
      pmrem.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.2, 220);
    this.camera.position.set(0.55, 1.95, 4.35);
    this.camera.lookAt(0, 1.18, -0.3);

    // Warm tropical sun + bright sky / lush green ground bounce light
    const hemi = new THREE.HemisphereLight(0xc8ebff, 0x4d7340, this.isMobile ? 1.15 : 0.82);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3d6, this.isMobile ? 1.38 : 1.52);
    sun.position.set(16, 28, 18);
    if (!this.isSoftwareGl && !this.isMobile) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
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

    const rim = new THREE.DirectionalLight(0xc4f0df, 0.56);
    rim.position.set(-14, 10, -20);
    this.scene.add(rim);

    // Lightweight anisotropy on mobile GPUs (2x vs 16x on desktop) for sharp fast road rendering
    const maxAniso = this.isMobile ? 2 : this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createGameTextures(maxAniso);

    // Warm sunny tropical sky backdrop dome
    const skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 130),
      new THREE.MeshBasicMaterial({ map: this.textures.skyDome, depthWrite: false, fog: false })
    );
    skyBackdrop.position.set(0, 38, -142);
    this.scene.add(skyBackdrop);

    // Shared road, dirt path, grass embankment, and Bengal river materials
    this.grassBankMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassBank,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.dirtRoadMat = new THREE.MeshStandardMaterial({
      map: this.textures.dirtRoad,
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.curbMat = new THREE.MeshStandardMaterial({
      color: 0xe684b5,
      roughness: 0.72,
      metalness: 0.05,
    });
    this.pinkCurbMat = new THREE.MeshStandardMaterial({
      color: 0xff5fa2,
      emissive: 0xd81b60,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.1,
    });
    this.trackBedMat = new THREE.MeshStandardMaterial({
      map: this.textures.trackBed,
      color: 0xffffff,
      roughness: 0.76,
      metalness: 0.04,
    });
    this.tunnelWallMat = new THREE.MeshStandardMaterial({
      map: this.textures.tunnelWall,
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.12,
    });
    this.tunnelRoofMat = new THREE.MeshStandardMaterial({
      color: 0x5c2266,
      emissive: 0x3b1144,
      emissiveIntensity: 0.35,
      roughness: 0.6,
      metalness: 0.1,
      side: THREE.BackSide,
    });
    this.tunnelArchMat = new THREE.MeshStandardMaterial({
      color: 0xff77bb,
      emissive: 0xff2f92,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.18,
    });
    this.tunnelGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffd8f0,
    });
    this.slipperRoadMat = new THREE.MeshStandardMaterial({
      map: this.textures.slipperTrack,
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.16,
      emissive: 0xff5fa2,
      emissiveIntensity: 0.14,
    });
    this.slipperRailMat = new THREE.MeshStandardMaterial({
      color: 0xfff0f8,
      emissive: 0xff6fb5,
      emissiveIntensity: 0.38,
      roughness: 0.2,
      metalness: 0.15,
    });
    this.skywayRoadMat = new THREE.MeshStandardMaterial({
      map: this.textures.skywayTrack,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.1,
      emissive: 0xffa6d1,
      emissiveIntensity: 0.12,
    });
    this.skywayRailMat = new THREE.MeshStandardMaterial({
      color: 0xffd6ec,
      emissive: 0xff4fa3,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.22,
    });
    this.brokenRoadMat = new THREE.MeshStandardMaterial({
      color: 0xd85d96,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.brokenCurbMat = new THREE.MeshStandardMaterial({
      color: 0xffbe3b,
      emissive: 0xc86400,
      emissiveIntensity: 0.25,
      roughness: 0.5,
      metalness: 0.08,
    });
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff2f8,
      emissive: 0xffc8e2,
      emissiveIntensity: 0.24,
      roughness: 0.95,
      metalness: 0.0,
    });
    this.waterMat = new THREE.MeshStandardMaterial({
      map: this.textures.canalWater,
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.12,
      emissive: 0x0d5466,
      emissiveIntensity: 0.16,
    });
    this.sharedChunkMaterials.add(this.grassBankMat);
    this.sharedChunkMaterials.add(this.dirtRoadMat);
    this.sharedChunkMaterials.add(this.curbMat);
    this.sharedChunkMaterials.add(this.pinkCurbMat);
    this.sharedChunkMaterials.add(this.trackBedMat);
    this.sharedChunkMaterials.add(this.tunnelWallMat);
    this.sharedChunkMaterials.add(this.tunnelRoofMat);
    this.sharedChunkMaterials.add(this.tunnelArchMat);
    this.sharedChunkMaterials.add(this.tunnelGlowMat);
    this.sharedChunkMaterials.add(this.slipperRoadMat);
    this.sharedChunkMaterials.add(this.slipperRailMat);
    this.sharedChunkMaterials.add(this.skywayRoadMat);
    this.sharedChunkMaterials.add(this.skywayRailMat);
    this.sharedChunkMaterials.add(this.brokenRoadMat);
    this.sharedChunkMaterials.add(this.brokenCurbMat);
    this.sharedChunkMaterials.add(this.cloudMat);
    this.sharedChunkMaterials.add(this.waterMat);

    // Distant lush green Bengal tree line silhouette
    this.buildSkyline();
    this.scene.add(this.skylineGroup);

    // Dynamic scrolling world group
    this.scene.add(this.worldGroup);

    // Playful Bengali kid-voice commentary (plays via unlocked Web Audio + ducks background music!)
    this.commentary = new KidCommentary(
      (speaking) => {
        this.audio.setMusicDuck(speaking);
      },
      {
        playWavBase64: (b64, onEnd) => this.audio.playVoiceBase64(b64, { volume: 1.0, onEnd }),
        stopWav: () => this.audio.stopVoice(),
      }
    );

    // Hero character (Noha with genuine real photo face!)
    this.hero = buildHeroCharacter(this.textures);
    this.scene.add(this.hero.root);

    // Cute little sister companion (Juha with genuine real photo face!)
    this.juha = buildJuhaCharacter(this.textures);
    this.scene.add(this.juha.root);

    // Chasing Mother (আম্মু with genuine real photo face!)
    this.guard = buildGuardCharacter(this.textures);
    this.scene.add(this.guard.root);

    // Subtle warm sunlit floating dust/pollen motes (tropical daylight vibe, NO falling snow!)
    const moteCount = 90;
    this.snowPositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 34;
      this.snowPositions[i * 3 + 1] = 1 + Math.random() * 11;
      this.snowPositions[i * 3 + 2] = -Math.random() * 54 + 8;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfff6cf,
      size: 0.13,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(moteGeo, moteMat);
    this.snowPoints.visible = false;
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
    // Paint frame 0 immediately so the title screen 3D village appears right away
    this.renderer.render(this.scene, this.camera);

    // Listeners
    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  }

  private buildSkyline(): void {
    // Soft distant lush Bengal countryside tree canopies & misty river hills
    const hillMatFar = new THREE.MeshBasicMaterial({ color: 0x8cc29e });
    const hillMatNear = new THREE.MeshBasicMaterial({ color: 0x5f9968 });
    const treeCount = 18;
    for (let i = 0; i < treeCount; i++) {
      const r = 7 + (i % 4) * 2.5;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(r, 12, 8),
        i % 2 === 0 ? hillMatFar : hillMatNear
      );
      dome.scale.set(1.5, 0.72, 0.55);
      dome.position.set(-72 + i * 8.6, 1.5 + (i % 3) * 1.4, -112 - (i % 2) * 10);
      this.skylineGroup.add(dome);
    }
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

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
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

    this.audio.unlock();
    this.commentary.unlockAndFlush();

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
    this.audio.unlock();
    this.commentary.unlockAndFlush();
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
    this.commentary.unlockAndFlush();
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
    this.guardOffsetZ = 2.85;
    this.guardTargetOffsetZ = 3.35;
    this.guardX = 0;
    this.juhaX = 1.05;
    this.juhaY = 0;
    this.currentGround = 'highway';
    this.lastGroundAnnounced = 'highway';
    this.biomeSpeedBonus = 0;
    this.isFallingInPit = false;
    this.pitFallTimer = 0;
    this.roadBumpY = 0;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(0xffb6d9);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(0xffd9ec);
    }
    this.sceneryCounter = 0;
    this.coinStreakCount = 0;
    this.newRecord = false;
    this.crashReason = null;
    this.toastText = null;
    this.toastTimer = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;

    this.hero.hoverboard.visible = false;
    this.hero.root.rotation.set(0, 0, 0);
    this.juha.root.rotation.set(0, 0, 0);
    this.juha.root.visible = true;
    this.guard.root.visible = true;

    this.resetWorldObjects();
    this.commentary.say('start', { force: true });
    this.syncBodyState();
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.stopMusic();
      this.commentary.stop();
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
    this.commentary.stop();
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.rollTimer = 0;
    this.currentGround = 'highway';
    this.lastGroundAnnounced = 'highway';
    this.biomeSpeedBonus = 0;
    this.isFallingInPit = false;
    this.pitFallTimer = 0;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(0xffb6d9);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(0xffd9ec);
    }
    this.hero.hoverboard.visible = false;
    this.resetWorldObjects();
    this.syncBodyState();
    this.emitHud(true);
  }

  public toggleMute(): void {
    const muted = this.audio.toggleMute();
    this.commentary.setMuted(muted);
    if (!muted) {
      this.audio.unlock();
      if (this.phase === 'playing') {
        this.audio.startMusic();
      }
    }
    this.emitHud(true);
  }

  public setBuddyAudioFocus(focused: boolean): void {
    this.audio.setVoiceFocus(focused);
    this.commentary.setSuppressed(focused);
    this.emitHud(true);
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public playBuddyWav(base64Wav: string, playbackRate: number, onEnd: () => void): Promise<boolean> {
    this.audio.unlock();
    return this.audio.playVoiceBase64(base64Wav, { playbackRate, volume: 1.0, onEnd });
  }

  public stopBuddyWav(): void {
    this.audio.stopVoice();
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
      this.commentary.say('double_jump');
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
    this.commentary.say('slide');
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

  private disposeObject3D(root: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
        geometries.add(mesh.geometry);
      }
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !this.sharedChunkMaterials.has(m)) {
            materials.add(m);
          }
        }
      } else if (mat && !this.sharedChunkMaterials.has(mat)) {
        materials.add(mat);
      }
    });

    // Dispose per-instance geometries & materials only — shared Textures live on this.textures
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
  }

  private resetWorldObjects(): void {
    for (const c of this.chunkVisuals) {
      this.worldGroup.remove(c.group);
      this.disposeObject3D(c.group);
    }
    for (const o of this.obstacles) {
      this.worldGroup.remove(o.mesh);
      this.disposeObject3D(o.mesh);
    }
    for (const p of this.pickups) {
      this.worldGroup.remove(p.mesh);
      this.disposeObject3D(p.mesh);
    }
    for (const s of this.sceneryItems) {
      this.worldGroup.remove(s);
      this.disposeObject3D(s);
    }
    this.chunkVisuals = [];
    this.obstacles = [];
    this.pickups = [];
    this.sceneryItems = [];

    this.nextChunkIndex = 0;
    this.farthestChunkZ = 14;
    this.lastSceneryZ = 16;

    // Starter Barishal highway pad under Babu & Mother
    this.createGroundChunk(14, -4, 'highway');
    this.farthestChunkZ = -4;

    // Populate initial chunks ahead
    const initialChunks = this.isMobile ? 3 : 4;
    for (let i = 0; i < initialChunks; i++) {
      this.spawnNextChunk();
    }

    // Populate initial scenery on both flanks (slightly lighter spacing on mobile GPUs)
    const sceneryAheadZ = this.isMobile ? -92 : -130;
    const sceneryStep = this.isMobile ? 11.2 : 8.4;
    while (this.lastSceneryZ > sceneryAheadZ) {
      this.spawnSceneryPair(this.lastSceneryZ);
      this.lastSceneryZ -= sceneryStep;
    }

    // Position actors cleanly (face camera together on Title screen!)
    this.hero.root.position.set(this.phase === 'title' ? -0.35 : 0, 0, 0);
    this.hero.root.rotation.set(0, this.phase === 'title' ? Math.PI : 0, 0);
    this.juha.root.position.set(this.phase === 'title' ? 0.65 : 1.05, 0, this.phase === 'title' ? -0.15 : 0.25);
    this.juha.root.rotation.set(0, this.phase === 'title' ? Math.PI : 0, 0);
    this.guard.root.position.set(0, 0, 2.85);
  }

  private buildCutawayLaneSlabs(
    group: THREE.Group,
    length: number,
    obstacles: readonly PatternObstacleSpec[],
    roadMat: THREE.Material,
    thickness: number,
    yPos: number
  ): void {
    // Always keep outer narrow shoulders solid framing the 3 running lanes
    for (const sx of [-4.86, 4.86]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.14, thickness, length + 0.08), roadMat);
      strip.position.set(sx, yPos, 0);
      strip.receiveShadow = true;
      group.add(strip);
    }

    for (let lane = 0; lane < 3; lane++) {
      const gaps = obstacles
        .filter((o) => o.kind === 'broken_pit' && o.lane === lane)
        .map((o) => [
          Math.max(0, o.zOffset - o.length * 0.5),
          Math.min(length, o.zOffset + o.length * 0.5),
        ] as [number, number])
        .sort((a, b) => a[0] - b[0]);

      let cursor = 0;
      const laneX = LANE_X[lane as LaneIndex];
      for (const [gStart, gEnd] of gaps) {
        if (gStart > cursor + 0.12) {
          const segLen = gStart - cursor;
          const segZ = length * 0.5 - (cursor + gStart) * 0.5;
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(2.86, thickness, segLen + 0.06),
            roadMat
          );
          slab.position.set(laneX, yPos, segZ);
          slab.receiveShadow = true;
          group.add(slab);
        }
        cursor = Math.max(cursor, gEnd);
      }
      if (length > cursor + 0.12) {
        const segLen = length - cursor;
        const segZ = length * 0.5 - (cursor + length) * 0.5;
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(2.86, thickness, segLen + 0.06),
          roadMat
        );
        slab.position.set(laneX, yPos, segZ);
        slab.receiveShadow = true;
        group.add(slab);
      }
    }
  }

  private createGroundChunk(
    zStart: number,
    zEnd: number,
    ground: GroundKind,
    obstacles: readonly PatternObstacleSpec[] = []
  ): void {
    const length = zStart - zEnd;
    const midZ = (zStart + zEnd) * 0.5;
    const group = new THREE.Group();
    group.position.z = midZ;

    if (ground === 'highway') {
      // Vibrant pink Subway Surfers-style 3-lane track with glowing berry-pink side curbs
      const road = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, length + 0.08), this.trackBedMat);
      road.position.y = -0.14;
      road.receiveShadow = true;
      group.add(road);

      for (const sx of [-5.5, 5.5]) {
        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, length + 0.08), this.pinkCurbMat);
        shoulder.position.set(sx, -0.02, 0);
        shoulder.receiveShadow = true;
        group.add(shoulder);
      }

      // Rosy grass embankments flanking the pink road
      for (const sx of [-9.4, 9.4]) {
        const grass = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.42, length + 0.1), this.grassBankMat);
        grass.position.set(sx, 0.04, 0);
        grass.receiveShadow = true;
        group.add(grass);
      }
    } else if (ground === 'broken') {
      // Broken Chasm Road (ভাঙা রাস্তা): REAL cutaway slabs leaving deep abyssal pit gaps!
      this.buildCutawayLaneSlabs(group, length, obstacles, this.brokenRoadMat, 0.28, -0.16);

      // Crisp yellow lane divider strips seated cleanly ONLY along solid lane seams (never floating over holes!)
      const dashCount = Math.max(4, Math.floor(length / 4.2));
      const seamDefs: readonly [number, LaneIndex, LaneIndex][] = [
        [-1.425, 0, 1],
        [1.425, 1, 2],
      ];
      for (const [lx, laneA, laneB] of seamDefs) {
        for (let d = 0; d < dashCount; d++) {
          const zOff = ((d + 0.5) / dashCount) * length;
          const overPit = obstacles.some(
            (o) =>
              o.kind === 'broken_pit' &&
              (o.lane === laneA || o.lane === laneB) &&
              Math.abs(o.zOffset - zOff) < o.length * 0.5 + 1.0
          );
          if (overPit) continue;
          const dash = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.03, 1.8),
            this.brokenCurbMat
          );
          dash.position.set(lx, -0.01, length * 0.5 - zOff);
          group.add(dash);
        }
      }

      // Amber hazard warning curbs framing both sides of the broken road
      for (const sx of [-5.5, 5.5]) {
        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, length + 0.08), this.brokenCurbMat);
        shoulder.position.set(sx, 0.0, 0);
        group.add(shoulder);
      }

      // Cracked dark-magenta outer embankment shelves
      for (const sx of [-9.4, 9.4]) {
        const grass = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.42, length + 0.1), this.grassBankMat);
        grass.position.set(sx, 0.04, 0);
        grass.receiveShadow = true;
        group.add(grass);
      }
    } else if (ground === 'tunnel') {
      // Arched pink-violet subway tunnel (টানেল পথ) with tiled walls, glowing arches & ceiling light strips
      const road = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, length + 0.08), this.trackBedMat);
      road.position.y = -0.14;
      road.receiveShadow = true;
      group.add(road);

      for (const sx of [-5.45, 5.45]) {
        // Low glowing pink tunnel curb stripe
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.38, length + 0.08), this.pinkCurbMat);
        curb.position.set(sx, 0.02, 0);
        group.add(curb);

        // Glossy tiled pink-violet subway side wall
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.95, length + 0.1), this.tunnelWallMat);
        wall.position.set(sx + (sx < 0 ? -0.35 : 0.35), 1.32, 0);
        group.add(wall);

        // Crisp glowing cornice trim joining wall to vaulted ceiling arch
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, length + 0.1), this.pinkCurbMat);
        cornice.position.set(sx + (sx < 0 ? -0.35 : 0.35), 2.75, 0);
        group.add(cornice);
      }

      // Curved vaulted tunnel roof ceiling (smooth radial match so ceiling never clips arches)
      const roofGeo = new THREE.CylinderGeometry(
        6.02,
        6.02,
        length + 0.12,
        this.isMobile ? 16 : 20,
        1,
        true,
        Math.PI * 0.5,
        Math.PI
      );
      const roof = new THREE.Mesh(roofGeo, this.tunnelRoofMat);
      roof.rotation.x = Math.PI * 0.5;
      roof.position.y = 2.75;
      group.add(roof);

      // Repeating neon-pink subway arch ribs & staggered overhead ceiling light bars
      const archCount = Math.max(2, Math.floor(length / 7.2));
      for (let a = 0; a < archCount; a++) {
        const az = length * 0.5 - ((a + 0.5) / archCount) * length;
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(5.84, 0.26, 6, this.isMobile ? 16 : 22, Math.PI),
          this.tunnelArchMat
        );
        arch.position.set(0, 2.75, az);
        group.add(arch);

        if (a < archCount - 1) {
          const lz = length * 0.5 - ((a + 1) / archCount) * length;
          const lightBar = new THREE.Mesh(
            new THREE.BoxGeometry(1.15, 0.12, 2.2),
            this.tunnelGlowMat
          );
          lightBar.position.set(0, 8.58, lz);
          group.add(lightBar);
        }
      }
    } else if (ground === 'slipper') {
      // Glossy crystal-pink chevron speed slide (স্লিপার পথ) with glowing white-pink bumper rails
      const slide = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, length + 0.1), this.slipperRoadMat);
      slide.position.y = -0.14;
      slide.receiveShadow = true;
      group.add(slide);

      for (const sx of [-5.52, 5.52]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, length + 0.1), this.slipperRailMat);
        rail.position.set(sx, 0.14, 0);
        group.add(rail);

        // Sleek glossy top tube on each bumper rail
        const tube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, length + 0.1, 8),
          this.pinkCurbMat
        );
        tube.rotation.x = Math.PI * 0.5;
        tube.position.set(sx, 0.52, 0);
        group.add(tube);
      }

      // Soft pink-tinted roadside embankments
      for (const sx of [-9.4, 9.4]) {
        const grass = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.42, length + 0.1), this.grassBankMat);
        grass.position.set(sx, 0.04, 0);
        grass.receiveShadow = true;
        group.add(grass);
      }
    } else if (ground === 'skyway') {
      // Elevated pearl-pink glass sky road (আকাশ পথ) with real open sky gaps above fluffy clouds!
      const hasPits = obstacles.some((o) => o.kind === 'broken_pit');
      if (hasPits) {
        this.buildCutawayLaneSlabs(group, length, obstacles, this.skywayRailMat, 0.3, -0.17);
      } else {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.3, length + 0.1), this.skywayRoadMat);
        deck.position.y = -0.17;
        deck.receiveShadow = true;
        group.add(deck);
      }

      // Glowing pink side guard rails & vertical posts (no grass banks!)
      for (const sx of [-5.45, 5.45]) {
        const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, length + 0.1), this.pinkCurbMat);
        baseTrim.position.set(sx, -0.02, 0);
        group.add(baseTrim);

        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, length + 0.1), this.skywayRailMat);
        topRail.position.set(sx, 0.92, 0);
        group.add(topRail);

        const postCount = Math.max(2, Math.floor(length / 6.5));
        for (let p = 0; p <= postCount; p++) {
          const pz = length * 0.5 - (p / postCount) * length;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.18), this.skywayRailMat);
          post.position.set(sx, 0.46, pz);
          group.add(post);
        }
      }

      // Fluffy marshmallow pink-white clouds floating below and flanking the sky road
      const cloudClusters = this.isMobile ? 4 : 6;
      for (let c = 0; c < cloudClusters; c++) {
        const cz = length * 0.5 - ((c + 0.5) / cloudClusters) * length;
        const side = c % 2 === 0 ? -1 : 1;
        const cx = side * (6.8 + (c % 3) * 2.1);
        const cy = -1.65 - (c % 2) * 0.7;

        const puff1 = new THREE.Mesh(new THREE.SphereGeometry(2.1, 8, 6), this.cloudMat);
        puff1.position.set(cx, cy, cz);
        puff1.scale.set(1.4, 0.72, 1.15);
        group.add(puff1);

        const puff2 = new THREE.Mesh(new THREE.SphereGeometry(1.55, 7, 5), this.cloudMat);
        puff2.position.set(cx + side * 1.9, cy + 0.35, cz - 0.8);
        puff2.scale.set(1.25, 0.7, 1.0);
        group.add(puff2);

        // Soft cloud pillow directly beneath the floating deck
        const under = new THREE.Mesh(new THREE.SphereGeometry(2.35, 7, 5), this.cloudMat);
        under.position.set((c % 3 - 1) * 3.1, -2.55, cz);
        under.scale.set(1.5, 0.58, 1.2);
        group.add(under);
      }
    } else if (ground === 'dirt') {
      // Rural broken & undulating village dirt road (উঁচু নিচু কাঁচা মাটির রাস্তা!)
      const segs = 8;
      const segLen = length / segs;
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs;
        const t1 = (s + 1) / segs;
        const tMid = (t0 + t1) * 0.5;
        const y0 = computeRoadBumpOffset('dirt', t0);
        const y1 = computeRoadBumpOffset('dirt', t1);
        const yMid = (y0 + y1) * 0.5;
        const slopeAngle = Math.atan2(y1 - y0, segLen);
        const sz = length * 0.5 - tMid * length;

        const dirtSeg = new THREE.Mesh(
          new THREE.BoxGeometry(10.8, 0.28, segLen + 0.22),
          this.dirtRoadMat
        );
        dirtSeg.position.set(0, yMid - 0.16, sz);
        dirtSeg.rotation.x = slopeAngle;
        dirtSeg.receiveShadow = true;
        group.add(dirtSeg);

        // Grassy earthen village shoulder rising with the bump
        for (const sx of [-5.45, 5.45]) {
          const edge = new THREE.Mesh(
            new THREE.BoxGeometry(0.7, 0.34, segLen + 0.22),
            this.grassBankMat
          );
          edge.position.set(sx, yMid - 0.05, sz);
          edge.rotation.x = slopeAngle;
          edge.receiveShadow = true;
          group.add(edge);
        }
      }

      for (const sx of [-9.4, 9.4]) {
        const grass = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.42, length + 0.1), this.grassBankMat);
        grass.position.set(sx, 0.04, 0);
        grass.receiveShadow = true;
        group.add(grass);
      }
    } else {
      // Wide lush green-blue Bengal river crossing (নদী)
      const water = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.2, length + 0.1), this.waterMat);
      water.position.y = -0.22;
      water.receiveShadow = true;
      group.add(water);

      // Natural grassy earthen riverbanks
      for (const sx of [-5.35, 5.35]) {
        const bank = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.48, length + 0.1), this.grassBankMat);
        bank.position.set(sx, 0.04, 0);
        bank.receiveShadow = true;
        group.add(bank);
      }

      for (const sx of [-9.4, 9.4]) {
        const grass = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.42, length + 0.1), this.grassBankMat);
        grass.position.set(sx, 0.04, 0);
        grass.receiveShadow = true;
        group.add(grass);
      }
    }

    this.worldGroup.add(group);
    this.chunkVisuals.push({ zStart, zEnd, length, ground, group });
  }

  private spawnNextChunk(): void {
    const pattern = pickTrackPattern(this.nextChunkIndex);
    const zStart = this.farthestChunkZ;
    const zEnd = zStart - pattern.length;
    this.createGroundChunk(zStart, zEnd, pattern.ground, pattern.obstacles);

    for (const spec of pattern.obstacles) {
      const id = this.nextEntityId++;
      const z = zStart - spec.zOffset;
      const tChunk = Math.max(0, Math.min(1, spec.zOffset / pattern.length));
      const bumpY = computeRoadBumpOffset(pattern.ground, tChunk);
      const mesh = buildObstacleMesh(spec.kind, spec.length, this.textures);
      mesh.position.set(LANE_X[spec.lane], bumpY, z);
      this.worldGroup.add(mesh);

      const height =
        spec.kind === 'low_barrier'
          ? 0.95
          : spec.kind === 'rolling_drum'
            ? 1.12
            : spec.kind === 'broken_pit'
              ? 0.2
              : spec.kind === 'high_barrier'
                ? 2.48
                : spec.kind === 'ice_floe'
                  ? 0.32
                  : 3.1;
      const clearanceY = spec.kind === 'high_barrier' ? 1.26 : 0;
      const width =
        spec.kind === 'broken_pit'
          ? 2.55
          : spec.kind === 'ice_floe'
            ? 2.45
            : spec.kind === 'high_barrier'
              ? 2.4
              : 2.25;

      this.obstacles.push({
        id,
        kind: spec.kind,
        lane: spec.lane,
        z,
        length: spec.length,
        width,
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
    // Keep arched pink tunnel walls and floating cloud skyway clean & unobstructed
    for (const chunk of this.chunkVisuals) {
      if (chunk.zStart + 1.5 >= zPos && chunk.zEnd - 1.5 <= zPos) {
        if (chunk.ground === 'tunnel' || chunk.ground === 'skyway') {
          this.sceneryCounter += 1;
          return;
        }
        break;
      }
    }

    const seed = Math.abs(Math.floor(zPos * 0.7)) + Math.floor(Math.random() * 5);

    for (const side of [-1, 1] as const) {
      const container = new THREE.Group();

      // Natural spacing of Bangladeshi tin-roof shops/houses mixed with open lush coconut groves!
      if ((seed + (side === 1 ? 1 : 0)) % 3 !== 0) {
        const bldg = buildHolidayBuilding(seed + (side === 1 ? 2 : 0), side, this.textures);
        bldg.position.set(side * 10.6, 0.24, 0);
        container.add(bldg);
      } else {
        const backPalm = buildChristmasTree();
        backPalm.position.set(side * 9.8, 0.24, 1.2);
        backPalm.scale.setScalar(1.08 + (seed % 3) * 0.08);
        container.add(backPalm);
      }

      const isSignSlot =
        (this.sceneryCounter === 2 && side === 1) ||
        (this.sceneryCounter === 4 && side === -1) ||
        (this.sceneryCounter > 4 && this.sceneryCounter % 4 === 0 && side === (this.sceneryCounter % 8 === 0 ? -1 : 1));

      if (isSignSlot) {
        const curPlace = getPlaceForDistance(this.worldScrollZ);
        const signPlaceIdx =
          this.sceneryCounter % 8 === 0 ? getNextPlace(curPlace.index).index : curPlace.index;
        const sign = buildRoadSignboard(signPlaceIdx, side, this.textures);
        sign.position.set(side * 6.45, 0.16, 1.4);
        container.add(sign);
      } else {
        // Tall curved coconut palm trees & roadside banana plants/bushes (never blocking signboards!)
        const palm = buildChristmasTree();
        palm.position.set(side * 6.5, 0.24, 2.8);
        palm.scale.setScalar(0.84 + (seed % 3) * 0.08);
        palm.rotation.y = side * 0.4 + (seed % 5) * 0.3;
        container.add(palm);

        const bush = buildCandyCanePost();
        bush.position.set(side * 6.1, 0.24, -1.6);
        bush.scale.setScalar(0.95 + (seed % 2) * 0.14);
        container.add(bush);
      }

      container.position.z = zPos;
      this.worldGroup.add(container);
      this.sceneryItems.push(container);
    }
    this.sceneryCounter += 1;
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
    // Gentle sunlit floating pollen/dust motes drifting smoothly through warm tropical air
    for (let i = 0; i < this.snowPositions.length; i += 3) {
      this.snowPositions[i] += Math.sin(this.titleClock * 0.7 + i) * 0.35 * dt;
      this.snowPositions[i + 1] += Math.cos(this.titleClock * 0.5 + i) * 0.25 * dt;
      this.snowPositions[i + 2] += scrollVel * 0.28 * dt;
      if (this.snowPositions[i + 1] < 0.8 || this.snowPositions[i + 1] > 13) {
        this.snowPositions[i + 1] = 2 + Math.random() * 9;
      }
      if (this.snowPositions[i + 2] > 10) {
        this.snowPositions[i + 2] = -46 - Math.random() * 8;
        this.snowPositions[i] = (Math.random() - 0.5) * 34;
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
    this.guard.root.position.set(this.guardX, this.roadBumpY, this.guardOffsetZ);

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

  private animateJuha(dt: number, running: boolean): void {
    if (!running) {
      // Title screen: smiling little sister Juha waving happily beside Noha!
      this.juha.root.position.set(0.65, 0, -0.15);
      this.juha.root.rotation.y = THREE.MathUtils.damp(this.juha.root.rotation.y, Math.PI, 8, dt);
      this.juha.body.position.y = 0.56 + Math.sin(this.titleClock * 3.8 + 1.1) * 0.035;
      this.juha.leftArm.rotation.x = -2.1 + Math.sin(this.titleClock * 7.2 + 0.6) * 0.3;
      this.juha.rightArm.rotation.x = -0.35 + Math.sin(this.titleClock * 2.8) * 0.12;
      this.juha.leftLeg.rotation.x = 0;
      this.juha.rightLeg.rotation.x = 0;
      this.juha.head.rotation.z = Math.sin(this.titleClock * 2.4 + 0.5) * 0.06;
      return;
    }

    // Companion runs playfully right beside Noha (stays cleanly inside the road edge!)
    const side = this.lane === 2 ? -1 : 1;
    const targetX = Math.max(-4.35, Math.min(4.35, this.playerX + side * 1.12));
    this.juhaX = THREE.MathUtils.damp(this.juhaX, targetX, 9.5, dt);
    this.juhaY = THREE.MathUtils.damp(this.juhaY, this.playerY, 12, dt);
    this.juha.root.position.set(this.juhaX, this.juhaY, 0.32);
    this.juha.root.rotation.y = THREE.MathUtils.damp(this.juha.root.rotation.y, 0, 14, dt);

    const jSwing = Math.sin(this.runCycle * 1.08 + 0.8);
    let targetBodyY = 0.56 + Math.abs(jSwing) * 0.08;
    let targetBodyRotX = 0.15;
    let targetLegL = jSwing * 0.9;
    let targetLegR = -jSwing * 0.9;
    let targetArmL = -jSwing * 0.8;
    let targetArmR = jSwing * 0.8;

    if (this.rollTimer > 0) {
      targetBodyY = 0.34;
      targetBodyRotX = 0.88;
      targetLegL = -0.7;
      targetLegR = 0.38;
      targetArmL = 0.6;
      targetArmR = 0.6;
    } else if (!this.isGrounded) {
      targetBodyY = 0.62;
      targetBodyRotX = 0.06;
      targetArmL = -2.1;
      targetArmR = -2.1;
      targetLegL = -0.5;
      targetLegR = 0.35;
    }

    this.juha.body.position.y = THREE.MathUtils.damp(this.juha.body.position.y, targetBodyY, 16, dt);
    this.juha.body.rotation.x = THREE.MathUtils.damp(this.juha.body.rotation.x, targetBodyRotX, 16, dt);
    this.juha.leftLeg.rotation.x = THREE.MathUtils.damp(this.juha.leftLeg.rotation.x, targetLegL, 16, dt);
    this.juha.rightLeg.rotation.x = THREE.MathUtils.damp(this.juha.rightLeg.rotation.x, targetLegR, 16, dt);
    this.juha.leftArm.rotation.x = THREE.MathUtils.damp(this.juha.leftArm.rotation.x, targetArmL, 16, dt);
    this.juha.rightArm.rotation.x = THREE.MathUtils.damp(this.juha.rightArm.rotation.x, targetArmR, 16, dt);
    this.juha.contactShadow.position.y = 0.03 - Math.max(0, this.juhaY - this.roadBumpY);
  }

  private stepSimulation(dt: number): void {
    this.titleClock += dt;

    if (this.phase === 'title') {
      this.animateHeroPose(dt, false, 0);
      this.hero.root.position.set(-0.35, 0, 0);
      this.animateJuha(dt, false);
      this.guard.root.visible = false;
      this.updateSnow(dt, 3.0);
      this.updateParticles(dt);

      // Gentle living showcase framing BOTH smiling sisters Noha & Juha with big Barishal signboard ahead!
      const targetCamX = Math.sin(this.titleClock * 0.45) * 0.45 + 0.55;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 4, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.98, 4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 4.7, 4, dt);
      _tmpVec.set(0.18, 1.12, -0.35);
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
    this.biomeSpeedBonus = THREE.MathUtils.damp(
      this.biomeSpeedBonus,
      getBiomeSpeedBonus(this.currentGround),
      4.5,
      dt
    );
    this.speed = computeSpeed(this.elapsedRun) + this.biomeSpeedBonus;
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
        this.guardTargetOffsetZ = 3.05; // Mother trails visibly behind Babu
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

    // Check place milestone celebration toast & Bengali kid commentary across all 8 locations
    const curPlace = getPlaceForDistance(this.worldScrollZ);
    if (curPlace.index !== this.lastPlaceIndex) {
      this.lastPlaceIndex = curPlace.index;
      this.showToast(
        curPlace.isNanaBari ? `★ নানাবাড়ি: ${curPlace.name}!` : `স্বাগতম: ${curPlace.name}!`
      );
      this.commentary.say('place', {
        placeName: curPlace.name,
        isNanaBari: curPlace.isNanaBari,
        force: true,
      });
      this.spawnBurst(this.playerX, this.playerY + 1.4, -1, 0xffe45e, 10);
    } else if (this.elapsedRun > 10 && Math.floor(this.elapsedRun) % 13 === 0) {
      this.commentary.say('idle');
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
      this.commentary.say('jump');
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

    // Remove old ground chunks & spawn fresh ones ahead BEFORE scenery so tunnel/skyway checks stay accurate
    while (this.chunkVisuals.length > 0 && this.chunkVisuals[0].zEnd > 22) {
      const old = this.chunkVisuals.shift()!;
      this.worldGroup.remove(old.group);
      this.disposeObject3D(old.group);
    }
    const chunkAheadZ = this.isMobile ? -86 : -115;
    while (this.farthestChunkZ > chunkAheadZ) {
      this.spawnNextChunk();
    }

    // Scroll side buildings & trees
    for (let i = this.sceneryItems.length - 1; i >= 0; i--) {
      const s = this.sceneryItems[i];
      s.position.z += moveDz;
      if (s.position.z > 22) {
        this.worldGroup.remove(s);
        this.disposeObject3D(s);
        this.sceneryItems.splice(i, 1);
      }
    }
    this.lastSceneryZ += moveDz;
    const sceneryAheadZ = this.isMobile ? -92 : -130;
    const sceneryStep = this.isMobile ? 11.2 : 8.4;
    while (this.lastSceneryZ > sceneryAheadZ) {
      this.spawnSceneryPair(this.lastSceneryZ);
      this.lastSceneryZ -= sceneryStep;
    }

    // Compute active chunk road type & undulating bump elevation at player z = 0
    let activeBump = 0;
    for (const chunk of this.chunkVisuals) {
      if (chunk.zStart >= 0 && chunk.zEnd <= 0) {
        this.currentGround = chunk.ground;
        const t = Math.max(0, Math.min(1, chunk.zStart / Math.max(0.01, chunk.length)));
        activeBump = computeRoadBumpOffset(chunk.ground, t);
        if (this.currentGround !== this.lastGroundAnnounced) {
          this.lastGroundAnnounced = this.currentGround;
          if (this.currentGround === 'highway') this.commentary.say('ground_highway');
          else if (this.currentGround === 'broken') this.commentary.say('ground_broken', { force: true });
          else if (this.currentGround === 'tunnel') this.commentary.say('ground_tunnel');
          else if (this.currentGround === 'slipper') this.commentary.say('ground_slipper');
          else if (this.currentGround === 'skyway') this.commentary.say('ground_skyway');
          else if (this.currentGround === 'dirt') this.commentary.say('ground_dirt');
          else this.commentary.say('ground_river');
        }
        break;
      }
    }
    this.roadBumpY = activeBump;

    // Smooth Subway Surfers-style sky & fog palette shifting per road biome
    if (this.currentGround === 'broken') {
      this.targetBgColor.setHex(0x6e1c3f);
      this.targetFogColor.setHex(0xa8325a);
    } else if (this.currentGround === 'tunnel') {
      this.targetBgColor.setHex(0x4a2259);
      this.targetFogColor.setHex(0x7c347a);
    } else if (this.currentGround === 'slipper') {
      this.targetBgColor.setHex(0xffcbe8);
      this.targetFogColor.setHex(0xffe5f4);
    } else if (this.currentGround === 'skyway') {
      this.targetBgColor.setHex(0xffd0e0);
      this.targetFogColor.setHex(0xffeaf2);
    } else if (this.currentGround === 'dirt') {
      this.targetBgColor.setHex(0xf7c5c9);
      this.targetFogColor.setHex(0xfce0e2);
    } else if (this.currentGround === 'river') {
      this.targetBgColor.setHex(0xbde4f0);
      this.targetFogColor.setHex(0xf4dce8);
    } else {
      this.targetBgColor.setHex(0xffb6d9);
      this.targetFogColor.setHex(0xffd9ec);
    }
    const colorLerp = Math.min(1, dt * 3.6);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(this.targetBgColor, colorLerp);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.lerp(this.targetFogColor, colorLerp);
    }

    // Update obstacles & evaluate collisions
    let supportY = this.isFallingInPit ? -8.0 : activeBump;
    const playerHeight = this.rollTimer > 0 ? PLAYER_ROLL_HEIGHT : PLAYER_BASE_HEIGHT;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      // Approaching trains & rolling drums move toward +Z when close
      const extraDz = obs.z > -72 && obs.speed > 0 ? obs.speed * dt : 0;
      obs.z += moveDz + extraDz;
      obs.mesh.position.z = obs.z;

      if (obs.kind === 'ice_floe') {
        obs.mesh.position.y = Math.sin(this.titleClock * 3 + obs.id) * 0.05;
      } else if (obs.kind === 'rolling_drum') {
        const spinner = obs.mesh.getObjectByName('spinner');
        if (spinner) {
          spinner.rotation.x += dt * 9.5;
        }
      }

      if (obs.z > 20) {
        this.worldGroup.remove(obs.mesh);
        this.disposeObject3D(obs.mesh);
        this.obstacles.splice(i, 1);
        continue;
      }

      if (this.isFallingInPit) continue;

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
      } else if (res.type === 'pit' && !obs.dismissed) {
        if (this.boardRemaining > 0) {
          // Hoverboard glides safely over open chasm pits!
          this.spawnBurst(this.playerX, 0.1, 0, 0xff77c8, 2);
        } else if (this.invulnerableTimer <= 0) {
          this.isFallingInPit = true;
          this.pitFallTimer = 0.48;
          this.playerVy = -6.8;
          this.isGrounded = false;
          this.rollTimer = 0;
          this.trauma = 0.55;
          supportY = -8.0;
          this.audio.playStumble();
          this.spawnBurst(this.playerX, 0.05, 0, 0xffbe3b, 14);
        }
      } else if (res.type === 'stumble' && !obs.hitChecked) {
        obs.hitChecked = true;
        this.handleStumble(obs);
      } else if (res.type === 'crash' && !obs.dismissed) {
        this.handleCrash(obs);
        if (this.phase !== 'playing') return;
      }
    }

    if (this.isFallingInPit) {
      this.pitFallTimer -= dt;
      if (this.pitFallTimer <= 0 || this.playerY <= -2.85) {
        this.handlePitFallOutcome();
        if (this.phase !== 'playing') return;
      }
    }

    this.groundY = supportY;
    if (this.playerY <= supportY) {
      if (!this.isGrounded && this.playerVy < -8) {
        this.squashX = 1.2;
        this.squashY = 0.8;
        this.audio.playLand();
        this.spawnBurst(this.playerX, supportY + 0.05, 0, supportY > 0.25 ? 0xd9a76c : 0xdcc59e, 4);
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
        this.disposeObject3D(p.mesh);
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

    // Hero, companion Juha & chasing Mother positions and poses
    this.hero.root.position.set(this.playerX, this.playerY, 0);
    this.animateHeroPose(dt, true, this.speed);
    this.animateJuha(dt, true);
    this.animateGuard(dt, this.speed);
    this.updateSnow(dt, this.speed);
    this.updateParticles(dt);

    // Smooth chase camera with subtle speed FOV kick + silky slide dip + decaying trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const shake = this.trauma * this.trauma * 0.55;
    const biomeFovKick =
      this.currentGround === 'slipper' ? 3.5 : this.currentGround === 'skyway' ? 2.0 : 0;
    const targetFov =
      56 + (this.speed - START_SPEED) * 0.42 + (this.boardRemaining > 0 ? 4 : 0) + biomeFovKick;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }

    const desiredDip = this.rollTimer > 0 ? -0.58 : 0;
    this.slideCameraDip = THREE.MathUtils.damp(this.slideCameraDip, desiredDip, 11, dt);

    const camTargetX = this.playerX * 0.62;
    const camTargetY = Math.max(4.1, 5.15 + this.playerY * 0.36 + this.slideCameraDip);
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camTargetX, 8, dt) + (Math.random() - 0.5) * shake;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camTargetY, 9.5, dt) + (Math.random() - 0.5) * shake;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 8.75, 5.5, dt);
    _tmpVec.set(this.playerX * 0.42, 1.2 + this.playerY * 0.28 + this.slideCameraDip * 0.55, -8.2);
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
      this.coinStreakCount += 1;
      this.score += 10 * getEffectiveMultiplier(this.baseMultiplier, this.x2Remaining) * 0.15;
      this.audio.playCoin();
      this.spawnBurst(p.x, p.y, p.z, 0xffdd33, 5);
      if (this.coinStreakCount % 12 === 0) {
        this.commentary.say('coin_streak');
      }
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
        this.commentary.say('coin_streak', { force: true });
      }
      this.emitHud(true);
    } else if (p.kind === 'power_x2') {
      this.x2Remaining = POWER_X2_DURATION;
      this.audio.playPowerUp();
      this.spawnBurst(p.x, p.y, p.z, 0x33aaff, 12);
      this.showToast('২ গুণ স্কোর চালু!');
      this.commentary.say('powerup');
      this.emitHud(true);
    } else if (p.kind === 'power_magnet') {
      this.magnetRemaining = POWER_MAGNET_DURATION;
      this.audio.playPowerUp();
      this.spawnBurst(p.x, p.y, p.z, 0xff5555, 12);
      this.showToast('কয়েন ম্যাগনেট চালু!');
      this.commentary.say('powerup');
      this.emitHud(true);
    } else if (p.kind === 'power_board') {
      this.progress.boardCount += 1;
      saveProgress(typeof window !== 'undefined' ? window.localStorage : null, this.progress);
      this.audio.playBoardOn();
      this.spawnBurst(p.x, p.y, p.z, 0xffca28, 10);
      this.showToast('+১ স্লে হোভারবোর্ড!');
      this.commentary.say('powerup');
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
    this.showToast('সাবধান নোহা! আম্মু কাছে আসছে');
    this.commentary.say(this.lives <= 1 ? 'hit_1' : 'hit_2', { force: true });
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
      this.commentary.say('board_save', { force: true });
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
          ? 'আঘাত লেগেছে নোহা! আর ২ বার সুযোগ আছে'
          : 'সাবধান নোহা-জুহা! আম্মু প্রায় ধরে ফেলেছে!'
      );
      this.commentary.say(outcome.newLives === 2 ? 'hit_2' : 'hit_1', { force: true });
      this.emitHud(true);
      return;
    }

    // 3rd hit: Mother catches Noha & Juha!
    this.lives = 0;
    this.crashReason =
      obs.kind === 'low_barrier' || obs.kind === 'high_barrier' || obs.kind === 'rolling_drum'
        ? 'barrier'
        : obs.kind === 'broken_pit'
          ? 'pit'
          : 'train';
    this.trauma = 0.85;
    this.hitstopTimer = 0.08;
    this.guardOffsetZ = 1.15;
    this.guard.root.position.set(this.playerX, 0, 1.15);
    this.guard.root.visible = true;
    this.spawnBurst(this.playerX, this.playerY + 1.0, 0, 0xff9ec2, 22);
    this.audio.playCrash();
    this.commentary.say('gameover', { force: true });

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

  private handlePitFallOutcome(): void {
    const outcome = resolveCrashOutcome({
      boardRemaining: 0,
      invulnerableTimer: 0,
      stumbleTimer: this.stumbleTimer,
      lives: this.lives,
    });
    this.isFallingInPit = false;
    this.pitFallTimer = 0;

    if (outcome.action === 'hit') {
      this.lives = outcome.newLives;
      this.invulnerableTimer = 2.4;
      this.stumbleTimer = 5.5;
      this.guardTargetOffsetZ = outcome.newLives === 2 ? 2.55 : 1.75;
      // Rescue cleanly onto guaranteed solid adjacent lane above road!
      const safeLane = findSafeLaneAtZ(this.obstacles, this.lane, 0);
      this.lane = safeLane;
      this.playerX = laneToX(safeLane);
      this.playerY = 1.5;
      this.playerVy = 6.2;
      this.isGrounded = false;
      this.trauma = 0.6;
      this.spawnBurst(this.playerX, 0.4, 0, 0xffd23f, 18);
      this.showToast(
        outcome.newLives === 2
          ? 'খাদে পড়ে গেছো! আর ২ বার সুযোগ আছে'
          : 'সাবধান! খাদে পড়ে গেছো — শেষ সুযোগ!'
      );
      this.commentary.say('pit_fall', { force: true });
      this.emitHud(true);
      return;
    }

    // Final life lost inside the broken road chasm!
    this.lives = 0;
    this.crashReason = 'pit';
    this.trauma = 0.9;
    this.spawnBurst(this.playerX, 0.2, 0, 0xff3b6b, 24);
    this.audio.playCrash();
    this.commentary.say('pit_fall', { force: true });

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
    const minInterval = this.isMobile ? 130 : 90;
    if (!force && now - this.lastHudEmit < minInterval) return;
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
      isNanaBari: place.isNanaBari,
      groundKind: this.currentGround,
      commentaryText: this.commentary.getCaption(),
      commentaryError: this.commentary.getVoiceError(),
      newRecord: this.newRecord,
      crashReason: this.crashReason,
      muted: this.audio.isMuted(),
      toastText: this.toastText,
    });
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed || this.contextLost) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || (typeof gl.isContextLost === 'function' && gl.isContextLost()) || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.contextLost) {
        if (sync && !gl.isContextLost()) gl.deleteSync(sync);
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
    if (this.disposed || this.contextLost) return;
    const gl = this.renderer.getContext();
    if (!gl || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
      this.contextLost = true;
      return;
    }
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed || this.contextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.handleWindowBlur);
    const el = this.renderer.domElement;
    el.removeEventListener('webglcontextlost', this.handleContextLost, false);
    el.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('pointermove', this.handlePointerMove);
    el.removeEventListener('pointerup', this.handlePointerUp);
    el.removeEventListener('pointercancel', this.handlePointerCancel);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    this.commentary.dispose();
    for (const c of this.chunkVisuals) this.disposeObject3D(c.group);
    for (const o of this.obstacles) this.disposeObject3D(o.mesh);
    for (const p of this.pickups) this.disposeObject3D(p.mesh);
    for (const s of this.sceneryItems) this.disposeObject3D(s);
    this.disposeObject3D(this.skylineGroup);
    this.disposeObject3D(this.hero.root);
    this.disposeObject3D(this.juha.root);
    this.disposeObject3D(this.guard.root);
    this.textures.dispose();
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.grassBankMat.dispose();
    this.dirtRoadMat.dispose();
    this.curbMat.dispose();
    this.pinkCurbMat.dispose();
    this.trackBedMat.dispose();
    this.tunnelWallMat.dispose();
    this.tunnelRoofMat.dispose();
    this.tunnelArchMat.dispose();
    this.tunnelGlowMat.dispose();
    this.slipperRoadMat.dispose();
    this.slipperRailMat.dispose();
    this.skywayRoadMat.dispose();
    this.skywayRailMat.dispose();
    this.brokenRoadMat.dispose();
    this.brokenCurbMat.dispose();
    this.cloudMat.dispose();
    this.waterMat.dispose();
    this.sharedChunkMaterials.clear();
    this.renderer.dispose();
  }
}
