import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarConfig, BlockType, EmoteId, GiftItemDef, PlayerState, RoundState } from '../shared/types';
import { BLOCK_CATALOG, EMOTE_DEFS, GIFT_ITEMS, SQUAD_MARKS, ZONES, doesBlockMatchLetter } from '../shared/types';
import { buildArmMaterials, buildAvatarRig, type AvatarRig } from './avatarBuilder';
import { disposeBlockMaterials, getBlockAtlas, getBlockMaterial, type BlockAtlas } from './textures';
import {
  CHUNK_SIZE,
  InfiniteWorld,
  WORLD_MAX_Y,
  chunkKey,
  getBiomeLandmarkCoords,
  getZoneAtWorld,
} from './worldGen';

export interface VoxelEngineCallbacks {
  onMove: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    zoneId: number;
    walking: boolean;
    mining: boolean;
    hearts: number;
  }) => void;
  onBlockUpdate: (x: number, y: number, z: number, blockType: BlockType | null) => void;
  onChallengeMetric: (metric: 'jump' | 'break' | 'place' | 'zone' | 'move_near_friend') => void;
  onFell: (zoneId: number, livesLeft: number, awaitingRevive: boolean) => void;
  onRevived: () => void;
  onZoneChanged: (zoneId: number) => void;
  onHeartsChanged: (hearts: number) => void;
  onLivesChanged: (lives: number) => void;
  onPointerLockChange: (locked: boolean) => void;
  onPlaySfx: (sfx: 'break' | 'place' | 'jump') => void;
  onNearestPlayerChange?: (player: { id: string; name: string; dist: number } | null) => void;
  onSantaLaugh?: () => void;
  onSantaDrop?: (tier: 'normal' | 'mega') => void;
  onGiftCollected?: (item: GiftItemDef) => void;
  onPlayFirework?: () => void;
  onSwordSlash?: () => void;
  onSwordHit?: (targetPlayerId: string) => void;
  onSwordStateChange?: (equipped: boolean) => void;
  onChestTimerTick?: (secondsLeft: number, nextTier: 'normal' | 'mega') => void;
  onSnowballHitPlayer?: (targetPlayerId: string) => void;
}

type AnimalKind = 'polar_bear' | 'penguin' | 'snow_fox' | 'rabbit' | 'sheep' | 'deer';

interface VoxelAnimal {
  kind: AnimalKind;
  group: THREE.Group;
  legs: THREE.Mesh[];
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  waitTimer: number;
  speed: number;
  walkPhase: number;
  hopOffset: number;
}

interface GiftChestEntity {
  group: THREE.Group;
  parachute: THREE.Group;
  beacon: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  targetY: number;
  landed: boolean;
  age: number;
  sparkleTimer: number;
}

interface RemoteActor {
  name: string;
  rig: AvatarRig;
  avatarKey: string;
  isAdmin: boolean;
  targetPos: THREE.Vector3;
  targetYaw: number;
  currentYaw: number;
  targetPitch: number;
  walking: boolean;
  mining: boolean;
  emote: EmoteId | null;
  emoteAt: number;
  phase: number;
  blend: number;
}

interface ChunkMeshGroup {
  cx: number;
  cz: number;
  group: THREE.Group;
  opaque?: THREE.Mesh;
  cutout?: THREE.Mesh;
  water?: THREE.Mesh;
  purgeLetter: string | null;
}

interface FaceDef {
  dir: [number, number, number];
  shade: number;
  uvType: 'top' | 'bottom' | 'side';
  verts: Array<[number, number, number]>;
  uvs: Array<[number, number]>;
}

// Verified CCW outward normals for every cube face centered at (0,0,0) spanning [-0.5, +0.5]
const FACES: FaceDef[] = [
  {
    dir: [0, 1, 0],
    shade: 1.0,
    uvType: 'top',
    verts: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [0, -1, 0],
    shade: 0.56,
    uvType: 'bottom',
    verts: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [1, 0, 0],
    shade: 0.74,
    uvType: 'side',
    verts: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [-1, 0, 0],
    shade: 0.74,
    uvType: 'side',
    verts: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [0, 0, 1],
    shade: 0.86,
    uvType: 'side',
    verts: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [0, 0, -1],
    shade: 0.86,
    uvType: 'side',
    verts: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
];

const AO_CURVE = [0.56, 0.72, 0.86, 1.0];

// Reusable scratch objects (zero GC allocations inside render loop)
const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _pos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _targetColor = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const _camTarget = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

// Exact player collision constants (units = blocks)
const PLAYER_RADIUS = 0.28;
const PLAYER_HEIGHT = 1.72;
const PLAYER_EYE_HEIGHT = 1.56;
const FIXED_DT = 1 / 60;
const EPS = 0.0005;
const RENDER_RADIUS = 4; // 9x9 = 81 chunks = 144x144 block horizon streaming infinitely!

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function makeBufferGeo(
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export class VoxelEngine {
  private container: HTMLElement;
  private callbacks: VoxelEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private accumulator = 0;
  private rafId = 0;
  private disposed = false;

  private world = new InfiniteWorld();
  private atlas: BlockAtlas;
  private chunkMeshes = new Map<string, ChunkMeshGroup>();
  private worldGroup = new THREE.Group();
  private highlightMesh: THREE.LineSegments;
  private particleGroup = new THREE.Group();
  private particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];
  private particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

  // Authentic Minecraft sky elements (always anchored relative to player so they span infinitely!)
  private cloudInst: THREE.InstancedMesh;
  private cloudOffset = 0;
  private sunGroup = new THREE.Group();

  // Winter wonderland: falling 3D snowflakes, flying Santa sleigh ("Qor bobo"), gift chests, animals & throwable snowballs
  private snowPoints: THREE.Points;
  private snowOffsets: Float32Array;
  private santaGroup = new THREE.Group();
  private santaTrailTimer = 0;
  private santaAngle = 0.4;
  private santaDropTimer = 300; // 5 minutes first drop, then 10 minutes MEGA drop!
  private santaNextTier: 'normal' | 'mega' = 'normal';
  private lastChestTickSec = -1;
  private giftChests: GiftChestEntity[] = [];
  private fireworkRockets: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number; color: string; trailTimer: number }> = [];
  private animals: VoxelAnimal[] = [];
  private equippedGiftId: string | null = null;
  private swordEquipped = false;
  private handSwordGroup = new THREE.Group();
  private swordSwing = 0;
  private snowballs: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number; tint?: string; isFirework?: boolean }> = [];
  private snowballGeo = new THREE.SphereGeometry(0.18, 8, 8);
  private snowballMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.04 });
  private frostBallMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc' });
  private magicBallMat = new THREE.MeshBasicMaterial({ color: '#e879f9' });
  private fireworkBallMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });
  private starBallMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  private nearestPlayerId: string | null = null;

  // First-person Minecraft right arm + held block
  private handPivot = new THREE.Group();
  private handArmMesh: THREE.Mesh;
  private handArmDisposables: Array<{ dispose: () => void }> = [];
  private handBlockMesh: THREE.Mesh;
  private handSwing = 0;
  private handBobPhase = 0;

  // Player state
  private localRig: AvatarRig | null = null;
  private localEmote: EmoteId | null = null;
  private localEmoteUntil = 0;
  private localEmoteStart = 0;
  private localAvatarConfig: AvatarConfig;
  private localPos = new THREE.Vector3(0, 10, 0);
  private lastSafePos = new THREE.Vector3(0, 10, 0);
  private localVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = -0.14;
  private onGround = false;
  private hearts = 10;
  private lives = 3;
  private eliminated = false;
  private awaitingRevive = false;
  private currentZoneId = 0;
  private thirdPerson = false;
  private selectedBlock: BlockType = 'snow_brick';
  private activeRound: RoundState | null = null;
  private miningTimer = 0;
  private walkPhase = 0;
  private isWalking = false;
  private walkBlend = 0;
  private fellCooldown = 0;
  private fallStartY = 10;
  private lastMoveSent = 0;
  private controlsLockedByUi = false;

  // Input state
  private keys = new Set<string>();
  private isPointerLocked = false;
  private isDraggingLook = false;
  private dragMoved = false;
  private downMouseX = 0;
  private downMouseY = 0;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Remote players
  private remoteActors = new Map<string, RemoteActor>();
  private localPlayerId = '';
  private maxAnisotropy = 4;

  // Smooth sky transition
  private fog = new THREE.Fog('#b5dcff', 38, 72);
  private bgColor = new THREE.Color('#78b7ff');
  private sunLight: THREE.DirectionalLight;

  constructor(
    container: HTMLElement,
    initialAvatar: AvatarConfig,
    startZoneId: number,
    callbacks: VoxelEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.localAvatarConfig = initialAvatar;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(probe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 220);
    this.scene.add(this.camera);

    // Padded crisp Minecraft texture atlas
    this.atlas = getBlockAtlas(this.maxAnisotropy);
    this.scene.add(this.worldGroup);

    // Authentic first-person Minecraft right arm + held block attached to camera
    this.handPivot.position.set(0.56, -0.44, -0.78);
    this.handPivot.rotation.set(0.18, -0.42, 0.12);
    this.handArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.58, 0.19),
      this.buildLocalHandMats(initialAvatar),
    );
    this.handArmMesh.position.set(0, -0.1, 0);
    this.handBlockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.28, 0.28),
      getBlockMaterial(this.selectedBlock, this.maxAnisotropy),
    );
    this.handBlockMesh.position.set(-0.08, 0.2, -0.18);
    this.handBlockMesh.rotation.set(0.25, 0.65, 0);
    this.buildHandSword();
    this.handSwordGroup.visible = false;
    this.handPivot.add(this.handArmMesh, this.handBlockMesh, this.handSwordGroup);
    this.camera.add(this.handPivot);

    // Authentic warm Minecraft daylight rig
    const hemi = new THREE.HemisphereLight('#e6f3ff', '#6c6454', 1.05);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#fff6de', 1.25);
    this.sunLight.position.set(60, 95, 55);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.left = -48;
      this.sunLight.shadow.camera.right = 48;
      this.sunLight.shadow.camera.top = 48;
      this.sunLight.shadow.camera.bottom = -48;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rim = new THREE.DirectionalLight('#9dc9ff', 0.36);
    rim.position.set(-40, 35, -35);
    this.scene.add(rim);

    // Square Minecraft pixel Sun
    const sunCore = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 15),
      new THREE.MeshBasicMaterial({ color: '#fff8c4', fog: false, side: THREE.DoubleSide }),
    );
    const sunHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(25, 25),
      new THREE.MeshBasicMaterial({ color: '#ffe88a', transparent: true, opacity: 0.25, fog: false, depthWrite: false, side: THREE.DoubleSide }),
    );
    sunHalo.position.set(0, 0, -0.2);
    this.sunGroup.add(sunCore, sunHalo);
    this.scene.add(this.sunGroup);

    // Infinite drifting blocky clouds anchored around player
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    const cloudGeo = new THREE.BoxGeometry(12, 1.4, 8);
    this.cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, 28);
    this.cloudInst.frustumCulled = false;
    this.scene.add(this.cloudInst);

    // 3D Falling Snowflakes wrapping seamlessly around player
    const flakeCount = 380;
    const snowPositions = new Float32Array(flakeCount * 3);
    this.snowOffsets = new Float32Array(flakeCount * 3);
    for (let i = 0; i < flakeCount; i++) {
      this.snowOffsets[i * 3] = (Math.random() - 0.5) * 44;
      this.snowOffsets[i * 3 + 1] = Math.random() * 24;
      this.snowOffsets[i * 3 + 2] = (Math.random() - 0.5) * 44;
      snowPositions[i * 3] = this.snowOffsets[i * 3];
      snowPositions[i * 3 + 1] = this.snowOffsets[i * 3 + 1];
      snowPositions[i * 3 + 2] = this.snowOffsets[i * 3 + 2];
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.24,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    // Blocky Minecraft Flying Santa Claus ("Qor bobo") on Sleigh with 2 Reindeer!
    this.buildSantaSleigh();
    this.scene.add(this.santaGroup);

    // Crisp dark Minecraft block selection outline
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012));
    const hlMat = new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.88 });
    this.highlightMesh = new THREE.LineSegments(hlGeo, hlMat);
    this.highlightMesh.visible = false;
    this.scene.add(this.highlightMesh);

    this.scene.add(this.particleGroup);

    this.setLocalAvatar(initialAvatar);
    this.teleportToZone(startZoneId, false);
    this.streamChunksAroundPlayer(99); // Build initial horizon immediately
    this.buildAnimals();

    this.updateCloudPositions();
    this.bindEvents();
    this.startLoop();
  }

  private buildLocalHandMats(avatar: AvatarConfig): THREE.MeshStandardMaterial[] {
    for (const d of this.handArmDisposables) d.dispose();
    this.handArmDisposables = [];
    const track = <T extends { dispose: () => void }>(x: T): T => {
      this.handArmDisposables.push(x);
      return x;
    };
    return buildArmMaterials(avatar, avatar.gender === 'female' ? 3 : 4, track);
  }

  private updateCloudPositions(): void {
    const px = this.localPos.x;
    const pz = this.localPos.z;
    for (let i = 0; i < 28; i++) {
      const gx = (i % 7) - 3;
      const gz = Math.floor(i / 7) - 1.5;
      const wx = gx * 24 + ((this.cloudOffset + i * 7) % 24) - 12 + px;
      const wz = gz * 26 + pz;
      _pos.set(Math.floor(wx / 2) * 2, 30 + (i % 3) * 2.5, Math.floor(wz / 2) * 2);
      _scale.set(0.9 + (i % 3) * 0.25, 1, 0.8 + (i % 2) * 0.45);
      _quat.identity();
      _matrix.compose(_pos, _quat, _scale);
      this.cloudInst.setMatrixAt(i, _matrix);
    }
    this.cloudInst.instanceMatrix.needsUpdate = true;
  }

  private buildSantaSleigh(): void {
    const redMat = new THREE.MeshStandardMaterial({ color: '#c81e2c', roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35, metalness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.78 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.7 });
    const brownMat = new THREE.MeshStandardMaterial({ color: '#784824', roughness: 0.8 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2b1b10', roughness: 0.8 });
    const glowNoseMat = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });
    const lanternMat = new THREE.MeshBasicMaterial({ color: '#fde047' });

    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      this.santaGroup.add(m);
      return m;
    };

    // Sleigh facing +Z
    addBox(1.8, 0.75, 2.5, 0, 0.55, 0, redMat);
    addBox(1.8, 0.55, 0.35, 0, 1.05, -1.1, redMat); // backrest
    addBox(1.8, 0.14, 0.14, 0, 0.96, 1.25, goldMat); // front rim
    // Gold sleigh runners
    addBox(0.16, 0.16, 3.2, -0.82, 0.08, 0.15, goldMat);
    addBox(0.16, 0.16, 3.2, 0.82, 0.08, 0.15, goldMat);
    // Gift sack in back
    addBox(1.15, 0.9, 1.05, 0, 1.25, -0.58, new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.8 }));
    addBox(0.22, 0.94, 1.08, 0, 1.25, -0.58, goldMat);

    // Santa Claus ("Qor bobo")
    addBox(0.86, 0.92, 0.56, 0, 1.26, 0.35, redMat); // torso
    addBox(0.88, 0.16, 0.58, 0, 1.02, 0.35, darkMat); // belt
    addBox(0.2, 0.18, 0.62, 0, 1.02, 0.35, goldMat); // buckle
    addBox(0.64, 0.64, 0.64, 0, 2.02, 0.35, skinMat); // head
    addBox(0.68, 0.34, 0.22, 0, 1.84, 0.66, whiteMat); // beard
    addBox(0.7, 0.18, 0.7, 0, 2.38, 0.35, whiteMat); // hat brim
    addBox(0.56, 0.38, 0.56, 0, 2.6, 0.3, redMat); // hat cone
    addBox(0.2, 0.2, 0.2, 0, 2.8, 0.04, whiteMat); // pom-pom

    // Warm lantern on front corner
    addBox(0.28, 0.32, 0.28, 0.82, 1.25, 1.22, lanternMat);

    // Harness reins
    addBox(0.08, 0.08, 4.4, -0.55, 0.86, 3.2, goldMat);
    addBox(0.08, 0.08, 4.4, 0.55, 0.86, 3.2, goldMat);

    // Two blocky reindeer pulling ahead
    for (const [rx, rz, isLead] of [[-0.58, 3.2, false], [0.58, 3.2, false], [0, 5.2, true]] as Array<[number, number, boolean]>) {
      addBox(0.56, 0.52, 1.12, rx, 0.82, rz, brownMat); // body
      addBox(0.14, 0.45, 0.14, rx - 0.18, 0.36, rz - 0.36, brownMat);
      addBox(0.14, 0.45, 0.14, rx + 0.18, 0.36, rz - 0.36, brownMat);
      addBox(0.14, 0.45, 0.14, rx - 0.18, 0.36, rz + 0.36, brownMat);
      addBox(0.14, 0.45, 0.14, rx + 0.18, 0.36, rz + 0.36, brownMat);
      addBox(0.42, 0.42, 0.58, rx, 1.32, rz + 0.48, brownMat); // head
      addBox(0.1, 0.42, 0.1, rx - 0.22, 1.68, rz + 0.42, darkMat); // left antler
      addBox(0.1, 0.42, 0.1, rx + 0.22, 1.68, rz + 0.42, darkMat); // right antler
      if (isLead) {
        addBox(0.18, 0.18, 0.18, rx, 1.32, rz + 0.82, glowNoseMat); // glowing Rudolph nose!
      }
    }
    this.santaGroup.scale.setScalar(1.15);
  }

  private buildHandSword(): void {
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.6 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.2, metalness: 0.45 });
    const guardMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.7 });
    const gripMat = new THREE.MeshStandardMaterial({ color: '#5c3c22', roughness: 0.85 });

    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.06), gripMat);
    hilt.position.set(0, 0.02, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.09), guardMat);
    guard.position.set(0, 0.14, 0);
    const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), guardMat);
    pommel.position.set(0, -0.11, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.045), bladeMat);
    blade.position.set(0, 0.52, 0);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.04), edgeMat);
    tip.position.set(0, 0.92, 0);

    this.handSwordGroup.add(hilt, guard, pommel, blade, tip);
    this.handSwordGroup.position.set(-0.08, 0.16, -0.16);
    this.handSwordGroup.rotation.set(-0.35, 0.22, 0.18);
  }

  public setSwordEquipped(equipped: boolean): void {
    this.swordEquipped = equipped;
    this.handSwordGroup.visible = equipped;
    this.handBlockMesh.visible = !equipped;
    this.callbacks.onSwordStateChange?.(equipped);
  }

  public toggleSword(): void {
    this.setSwordEquipped(!this.swordEquipped);
    if (this.swordEquipped) {
      this.callbacks.onSwordSlash?.();
    }
  }

  public slashSword(): void {
    if (this.awaitingRevive || this.eliminated) return;
    if (!this.swordEquipped) this.setSwordEquipped(true);
    this.swordSwing = 1.0;
    this.handSwing = 0.95;
    this.callbacks.onSwordSlash?.();

    _rayDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const fx = this.camera.position.x + _rayDir.x * 1.6;
    const fy = this.camera.position.y + _rayDir.y * 1.2;
    const fz = this.camera.position.z + _rayDir.z * 1.6;
    this.spawnShatterBurst(fx, fy, fz, '#7dd3fc', 7);

    // Check melee reach against remote players in the match
    for (const [id, actor] of this.remoteActors.entries()) {
      const dx = actor.targetPos.x - this.localPos.x;
      const dz = actor.targetPos.z - this.localPos.z;
      const dist = Math.hypot(dx, dz);
      const dy = Math.abs(actor.targetPos.y - this.localPos.y);
      if (dist <= 4.0 && dy <= 2.6) {
        this.spawnShatterBurst(actor.targetPos.x, actor.targetPos.y + 1.1, actor.targetPos.z, '#fde047', 12);
        this.callbacks.onSwordHit?.(id);
        break;
      }
    }
  }

  public applyMatchHit(damage: number): void {
    if (this.awaitingRevive || this.eliminated) return;
    this.hearts = Math.max(1, this.hearts - damage);
    this.callbacks.onHeartsChanged(this.hearts);
    this.spawnShatterBurst(this.localPos.x, this.localPos.y + 1.1, this.localPos.z, '#fb7185', 10);
  }

  public triggerChestDrop(tier: 'normal' | 'mega' = 'normal'): void {
    this.dropSantaGift(tier);
  }

  public setEquippedGift(itemId: string | null): void {
    this.equippedGiftId = itemId;
    if (itemId === 'santa_blade' || itemId === 'diamond_sword') {
      this.setSwordEquipped(true);
    }
  }

  public restoreHearts(amount = 10): void {
    this.hearts = Math.max(this.hearts, Math.min(10, amount));
    this.callbacks.onHeartsChanged(this.hearts);
    this.spawnShatterBurst(this.localPos.x, this.localPos.y + 1.0, this.localPos.z, '#facc15', 16);
    this.callbacks.onPlaySfx('place');
  }

  public throwSnowball(): void {
    if (this.awaitingRevive || this.eliminated) return;
    _rayDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    if (this.equippedGiftId === 'golden_apple' || this.equippedGiftId === 'legendary_chest') {
      this.restoreHearts(10);
      this.handSwing = 0.7;
      return;
    }

    if (this.equippedGiftId === 'firework' || this.equippedGiftId === 'salute_cannon') {
      const count = this.equippedGiftId === 'salute_cannon' ? 3 : 1;
      const palette = ['#fb7185', '#fde047', '#38bdf8', '#a78bfa', '#4ade80'];
      for (let i = 0; i < count; i++) {
        const angle = (i - (count - 1) / 2) * 0.2;
        const dir = _rayDir.clone().applyAxisAngle(_up, angle).normalize();
        const m = new THREE.Mesh(this.snowballGeo, this.fireworkBallMat);
        m.position.copy(this.camera.position).addScaledVector(dir, 0.9);
        const vel = dir.multiplyScalar(14);
        vel.y += 11 + i * 1.1;
        this.scene.add(m);
        this.fireworkRockets.push({
          mesh: m,
          vel,
          life: 0.95 + i * 0.14,
          color: palette[Math.floor(Math.random() * palette.length)],
          trailTimer: 0,
        });
      }
      this.callbacks.onPlayFirework?.();
      this.handSwing = 0.85;
      return;
    }

    if (this.equippedGiftId === 'snow_cannon' || this.equippedGiftId === 'ice_rifle') {
      // Triple-spread snow cannon volley!
      for (const offset of [-0.14, 0, 0.14]) {
        const dir = _rayDir.clone().applyAxisAngle(_up, offset).normalize();
        const mat = this.equippedGiftId === 'ice_rifle' ? this.frostBallMat : this.snowballMat;
        const m = new THREE.Mesh(this.snowballGeo, mat);
        m.scale.setScalar(1.18);
        m.position.copy(this.camera.position).addScaledVector(dir, 0.85);
        m.position.y -= 0.12;
        this.scene.add(m);
        const vel = dir.multiplyScalar(this.equippedGiftId === 'ice_rifle' ? 32 : 25);
        vel.y += 2.8;
        this.snowballs.push({ mesh: m, vel, life: 2.8, tint: this.equippedGiftId === 'ice_rifle' ? '#7dd3fc' : '#ffffff' });
      }
      this.handSwing = 1.0;
      this.callbacks.onPlaySfx('jump');
      return;
    }

    const isFrost = this.equippedGiftId === 'frost_bow';
    const isMagic = this.equippedGiftId === 'snow_wand';
    const isStar = this.equippedGiftId === 'north_star_wand';
    const mat = isStar ? this.starBallMat : isFrost ? this.frostBallMat : isMagic ? this.magicBallMat : this.snowballMat;
    const m = new THREE.Mesh(this.snowballGeo, mat);
    m.position.copy(this.camera.position).addScaledVector(_rayDir, 0.85);
    m.position.y -= 0.12;
    this.scene.add(m);

    const speed = isFrost ? 31 : isStar ? 27 : isMagic ? 24 : 22;
    const vel = _rayDir.clone().multiplyScalar(speed);
    vel.y += isFrost ? 1.8 : 3.6;
    this.snowballs.push({
      mesh: m,
      vel,
      life: 2.8,
      tint: isStar ? '#fde047' : isFrost ? '#7dd3fc' : isMagic ? '#e879f9' : '#ffffff',
    });
    this.handSwing = 0.85;
    this.callbacks.onPlaySfx('jump');
  }

  private createAnimalMesh(kind: AnimalKind): { group: THREE.Group; legs: THREE.Mesh[] } {
    const g = new THREE.Group();
    const legs: THREE.Mesh[] = [];
    const addPart = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.78 }),
      );
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    const addLeg = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => {
      const m = addPart(w, h, d, x, y, z, color);
      legs.push(m);
      return m;
    };

    if (kind === 'polar_bear') {
      addPart(1.1, 0.86, 1.55, 0, 0.92, 0, '#f1f5f9'); // body
      addPart(0.84, 0.72, 0.72, 0, 1.05, 1.05, '#f8fafc'); // head
      addPart(0.42, 0.28, 0.34, 0, 0.94, 1.5, '#e2e8f0'); // snout
      addPart(0.14, 0.14, 0.14, 0, 1.0, 1.67, '#0f172a'); // nose
      addPart(0.18, 0.18, 0.14, -0.28, 1.44, 0.95, '#e2e8f0'); // ear L
      addPart(0.18, 0.18, 0.14, 0.28, 1.44, 0.95, '#e2e8f0'); // ear R
      addPart(0.1, 0.1, 0.08, -0.22, 1.12, 1.4, '#0f172a'); // eye L
      addPart(0.1, 0.1, 0.08, 0.22, 1.12, 1.4, '#0f172a'); // eye R
      addLeg(0.28, 0.56, 0.28, -0.34, 0.28, 0.52, '#e2e8f0');
      addLeg(0.28, 0.56, 0.28, 0.34, 0.28, 0.52, '#e2e8f0');
      addLeg(0.28, 0.56, 0.28, -0.34, 0.28, -0.52, '#e2e8f0');
      addLeg(0.28, 0.56, 0.28, 0.34, 0.28, -0.52, '#e2e8f0');
    } else if (kind === 'penguin') {
      addPart(0.56, 0.82, 0.44, 0, 0.55, 0, '#1e293b'); // dark back/body
      addPart(0.42, 0.64, 0.12, 0, 0.52, 0.2, '#f8fafc'); // white belly
      addPart(0.46, 0.42, 0.42, 0, 1.14, 0.02, '#0f172a'); // head
      addPart(0.22, 0.12, 0.22, 0, 1.06, 0.3, '#f59e0b'); // beak
      addPart(0.08, 0.08, 0.06, -0.12, 1.18, 0.23, '#ffffff'); // eye L
      addPart(0.08, 0.08, 0.06, 0.12, 1.18, 0.23, '#ffffff'); // eye R
      addPart(0.1, 0.46, 0.28, -0.33, 0.56, 0, '#0f172a'); // wing L
      addPart(0.1, 0.46, 0.28, 0.33, 0.56, 0, '#0f172a'); // wing R
      addLeg(0.18, 0.14, 0.28, -0.14, 0.07, 0.08, '#f59e0b');
      addLeg(0.18, 0.14, 0.28, 0.14, 0.07, 0.08, '#f59e0b');
    } else if (kind === 'snow_fox') {
      addPart(0.58, 0.46, 0.96, 0, 0.54, 0, '#f8fafc'); // body
      addPart(0.54, 0.44, 0.5, 0, 0.62, 0.66, '#f1f5f9'); // head
      addPart(0.24, 0.18, 0.28, 0, 0.52, 0.98, '#e2e8f0'); // snout
      addPart(0.1, 0.1, 0.08, 0, 0.56, 1.12, '#0f172a'); // nose
      addPart(0.16, 0.24, 0.1, -0.18, 0.92, 0.64, '#cbd5e1'); // ear L
      addPart(0.16, 0.24, 0.1, 0.18, 0.92, 0.64, '#cbd5e1'); // ear R
      addPart(0.24, 0.24, 0.68, 0, 0.52, -0.78, '#e2e8f0'); // fluffy tail
      addPart(0.08, 0.08, 0.06, -0.14, 0.68, 0.92, '#0f172a');
      addPart(0.08, 0.08, 0.06, 0.14, 0.68, 0.92, '#0f172a');
      addLeg(0.16, 0.36, 0.16, -0.18, 0.18, 0.32, '#cbd5e1');
      addLeg(0.16, 0.36, 0.16, 0.18, 0.18, 0.32, '#cbd5e1');
      addLeg(0.16, 0.36, 0.16, -0.18, 0.18, -0.32, '#cbd5e1');
      addLeg(0.16, 0.36, 0.16, 0.18, 0.18, -0.32, '#cbd5e1');
    } else if (kind === 'rabbit') {
      addPart(0.4, 0.34, 0.56, 0, 0.3, 0, '#f8fafc');
      addPart(0.32, 0.32, 0.32, 0, 0.52, 0.28, '#ffffff');
      addPart(0.09, 0.32, 0.1, -0.1, 0.8, 0.24, '#f1f5f9'); // ear L
      addPart(0.09, 0.32, 0.1, 0.1, 0.8, 0.24, '#f1f5f9'); // ear R
      addPart(0.1, 0.1, 0.1, 0, 0.38, 0.45, '#fb7185'); // pink nose
      addPart(0.18, 0.18, 0.18, 0, 0.3, -0.32, '#e2e8f0'); // tail
      addLeg(0.12, 0.18, 0.2, -0.12, 0.09, 0.14, '#e2e8f0');
      addLeg(0.12, 0.18, 0.2, 0.12, 0.09, 0.14, '#e2e8f0');
      addLeg(0.12, 0.18, 0.28, -0.12, 0.09, -0.18, '#e2e8f0');
      addLeg(0.12, 0.18, 0.28, 0.12, 0.09, -0.18, '#e2e8f0');
    } else if (kind === 'sheep') {
      addPart(0.84, 0.72, 1.12, 0, 0.74, 0, '#f8fafc'); // wool body
      addPart(0.52, 0.48, 0.56, 0, 0.94, 0.7, '#d6b89c'); // face
      addPart(0.58, 0.18, 0.54, 0, 1.2, 0.66, '#f8fafc'); // wool tuft
      addPart(0.09, 0.09, 0.07, -0.15, 0.98, 0.99, '#0f172a');
      addPart(0.09, 0.09, 0.07, 0.15, 0.98, 0.99, '#0f172a');
      addLeg(0.2, 0.44, 0.2, -0.24, 0.22, 0.34, '#d6b89c');
      addLeg(0.2, 0.44, 0.2, 0.24, 0.22, 0.34, '#d6b89c');
      addLeg(0.2, 0.44, 0.2, -0.24, 0.22, -0.34, '#d6b89c');
      addLeg(0.2, 0.44, 0.2, 0.24, 0.22, -0.34, '#d6b89c');
    } else {
      // deer
      addPart(0.68, 0.62, 1.26, 0, 0.92, 0, '#9a6434');
      addPart(0.38, 0.5, 0.38, 0, 1.32, 0.56, '#854d27'); // neck
      addPart(0.42, 0.42, 0.62, 0, 1.62, 0.74, '#9a6434'); // head
      addPart(0.08, 0.48, 0.08, -0.2, 2.02, 0.66, '#3f2616'); // antler L
      addPart(0.08, 0.48, 0.08, 0.2, 2.02, 0.66, '#3f2616'); // antler R
      addPart(0.18, 0.08, 0.08, -0.28, 2.1, 0.66, '#3f2616');
      addPart(0.18, 0.08, 0.08, 0.28, 2.1, 0.66, '#3f2616');
      addPart(0.12, 0.12, 0.08, 0, 1.54, 1.06, '#0f172a');
      addLeg(0.16, 0.68, 0.16, -0.2, 0.34, 0.44, '#784824');
      addLeg(0.16, 0.68, 0.16, 0.2, 0.34, 0.44, '#784824');
      addLeg(0.16, 0.68, 0.16, -0.2, 0.34, -0.44, '#784824');
      addLeg(0.16, 0.68, 0.16, 0.2, 0.34, -0.44, '#784824');
    }
    return { group: g, legs };
  }

  private buildAnimals(): void {
    const roster: AnimalKind[] = [
      'polar_bear', 'polar_bear',
      'penguin', 'penguin', 'penguin',
      'snow_fox', 'snow_fox',
      'rabbit', 'rabbit', 'rabbit',
      'sheep', 'sheep',
      'deer', 'deer',
    ];
    for (let i = 0; i < roster.length; i++) {
      const kind = roster[i];
      const angle = (i / roster.length) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 7 + Math.random() * 16;
      const ax = this.localPos.x + Math.cos(angle) * dist;
      const az = this.localPos.z + Math.sin(angle) * dist;
      const ay = this.world.getSurfaceY(ax, az, (b) => BLOCK_CATALOG[b].solid);
      const { group, legs } = this.createAnimalMesh(kind);
      group.position.set(ax, ay, az);
      this.scene.add(group);
      this.animals.push({
        kind,
        group,
        legs,
        x: ax,
        y: ay,
        z: az,
        yaw: Math.random() * Math.PI * 2,
        targetX: ax + (Math.random() - 0.5) * 10,
        targetZ: az + (Math.random() - 0.5) * 10,
        waitTimer: Math.random() * 2.5,
        speed: kind === 'polar_bear' ? 1.4 : kind === 'rabbit' ? 2.4 : kind === 'penguin' ? 1.25 : 1.8,
        walkPhase: Math.random() * 10,
        hopOffset: Math.random() * 6,
      });
    }
  }

  private updateAnimals(dt: number): void {
    for (const a of this.animals) {
      // Softly re-anchor far-away animals near the player on the infinite world
      const dPlayer = Math.hypot(a.x - this.localPos.x, a.z - this.localPos.z);
      if (dPlayer > 46) {
        const ang = Math.random() * Math.PI * 2;
        a.x = this.localPos.x + Math.cos(ang) * 20;
        a.z = this.localPos.z + Math.sin(ang) * 20;
        a.y = this.world.getSurfaceY(a.x, a.z, (b) => BLOCK_CATALOG[b].solid);
        a.targetX = a.x + (Math.random() - 0.5) * 8;
        a.targetZ = a.z + (Math.random() - 0.5) * 8;
      }

      let moving = false;
      if (a.waitTimer > 0) {
        a.waitTimer -= dt;
      } else {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.8) {
          a.waitTimer = 1.6 + Math.random() * 3.0;
          const rAng = Math.random() * Math.PI * 2;
          const rDist = 4 + Math.random() * 14;
          a.targetX = this.localPos.x + Math.cos(rAng) * rDist;
          a.targetZ = this.localPos.z + Math.sin(rAng) * rDist;
        } else {
          moving = true;
          const step = Math.min(dist, a.speed * dt);
          a.x += (dx / dist) * step;
          a.z += (dz / dist) * step;
          const desiredYaw = Math.atan2(dx, dz);
          a.yaw = dampAngle(a.yaw, desiredYaw, 6, dt);
        }
      }

      const surfY = this.world.getSurfaceY(a.x, a.z, (b) => this.isBlockVisibleDuringPurge(b) && BLOCK_CATALOG[b].solid);
      a.y = THREE.MathUtils.damp(a.y, surfY, 8, dt);

      const hop = a.kind === 'rabbit' && moving ? Math.abs(Math.sin(a.walkPhase * 1.4 + a.hopOffset)) * 0.42 : 0;
      a.group.position.set(a.x, a.y + hop, a.z);
      a.group.rotation.y = a.yaw;

      if (moving) {
        a.walkPhase += dt * (a.kind === 'rabbit' ? 8 : 6.2);
      }
      const swing = moving ? Math.sin(a.walkPhase) * 0.45 : 0;
      a.legs.forEach((leg, idx) => {
        leg.rotation.x = idx % 2 === 0 ? swing : -swing;
      });
    }
  }

  private spawnFireworkShow(x: number, y: number, z: number, mega = false): void {
    const palette = ['#fb7185', '#fde047', '#38bdf8', '#a78bfa', '#4ade80', '#fb923c'];
    const count = mega ? 6 : 3;
    this.callbacks.onPlayFirework?.();
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.snowballGeo, this.fireworkBallMat);
      m.position.set(x + (Math.random() - 0.5) * 2.2, y + 0.8, z + (Math.random() - 0.5) * 2.2);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 3.8,
        13 + Math.random() * 5.5,
        (Math.random() - 0.5) * 3.8,
      );
      this.scene.add(m);
      this.fireworkRockets.push({
        mesh: m,
        vel,
        life: 0.72 + Math.random() * 0.45,
        color: palette[i % palette.length],
        trailTimer: 0,
      });
    }
  }

  private dropSantaGift(tier: 'normal' | 'mega' = 'normal'): void {
    const drops = tier === 'mega' ? 2 : 1;
    this.callbacks.onSantaLaugh?.();
    this.callbacks.onSantaDrop?.(tier);

    for (let d = 0; d < drops; d++) {
      // Keep maximum 6 chests in the world for crisp performance
      if (this.giftChests.length >= 6) {
        const oldest = this.giftChests.shift();
        if (oldest) this.disposeGiftChest(oldest);
      }

      const angle = Math.random() * Math.PI * 2;
      const dist = 5 + Math.random() * 11;
      const gx = this.localPos.x + Math.cos(angle) * dist;
      const gz = this.localPos.z + Math.sin(angle) * dist;
      const targetY = this.world.getSurfaceY(gx, gz, (b) => BLOCK_CATALOG[b].solid);
      const startY = Math.max(targetY + 13, 21);

      const group = new THREE.Group();
      const boxColor = tier === 'mega' ? '#7c3aed' : '#dc2626';
      const boxRed = new THREE.Mesh(
        new THREE.BoxGeometry(tier === 'mega' ? 1.32 : 1.1, tier === 'mega' ? 1.08 : 0.92, tier === 'mega' ? 1.32 : 1.1),
        new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.38, metalness: 0.2 }),
      );
      boxRed.position.y = tier === 'mega' ? 0.54 : 0.46;
      const ribbonX = new THREE.Mesh(
        new THREE.BoxGeometry(tier === 'mega' ? 1.38 : 1.16, tier === 'mega' ? 1.12 : 0.96, 0.24),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.55 }),
      );
      ribbonX.position.y = tier === 'mega' ? 0.54 : 0.46;
      const ribbonZ = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, tier === 'mega' ? 1.12 : 0.96, tier === 'mega' ? 1.38 : 1.16),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.55 }),
      );
      ribbonZ.position.y = tier === 'mega' ? 0.54 : 0.46;
      const bow = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.24, 0.5),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#ca8a04', emissiveIntensity: 0.65 }),
      );
      bow.position.y = tier === 'mega' ? 1.2 : 1.02;
      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 6.2, 0.18),
        new THREE.MeshBasicMaterial({ color: tier === 'mega' ? '#c084fc' : '#fde047', transparent: true, opacity: 0.5 }),
      );
      beacon.position.y = 3.2;
      group.add(boxRed, ribbonX, ribbonZ, bow, beacon);

      // Parachute canopy while falling
      const parachute = new THREE.Group();
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.38, 2.2),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.8 }),
      );
      canopy.position.y = 2.8;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(2.64, 0.4, 0.6),
        new THREE.MeshStandardMaterial({ color: tier === 'mega' ? '#a855f7' : '#ef4444', roughness: 0.75 }),
      );
      stripe.position.y = 2.8;
      for (const [cx, cz] of [[-1.0, -0.8], [1.0, -0.8], [-1.0, 0.8], [1.0, 0.8]] as Array<[number, number]>) {
        const rope = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 1.9, 0.05),
          new THREE.MeshBasicMaterial({ color: '#e2e8f0' }),
        );
        rope.position.set(cx * 0.65, 1.85, cz * 0.65);
        parachute.add(rope);
      }
      parachute.add(canopy, stripe);
      group.add(parachute);

      group.position.set(gx, startY, gz);
      this.scene.add(group);
      this.giftChests.push({
        group,
        parachute,
        beacon,
        x: gx,
        y: startY,
        z: gz,
        targetY,
        landed: false,
        age: 0,
        sparkleTimer: 0,
      });
    }

    this.spawnShatterBurst(this.santaGroup.position.x, this.santaGroup.position.y - 0.5, this.santaGroup.position.z, '#fde047', 12);
  }

  private disposeGiftChest(chest: GiftChestEntity): void {
    this.scene.remove(chest.group);
    chest.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  private updateFireworkRockets(dt: number): void {
    for (let i = this.fireworkRockets.length - 1; i >= 0; i--) {
      const r = this.fireworkRockets[i];
      r.life -= dt;
      r.vel.y -= 5.2 * dt;
      r.mesh.position.addScaledVector(r.vel, dt);
      r.trailTimer += dt;
      if (r.trailTimer > 0.045) {
        r.trailTimer = 0;
        const spark = new THREE.Mesh(this.particleGeo, new THREE.MeshBasicMaterial({ color: '#fde047' }));
        spark.position.copy(r.mesh.position);
        spark.scale.setScalar(0.55);
        this.particleGroup.add(spark);
        this.particles.push({ mesh: spark, vel: new THREE.Vector3(0, -1, 0), life: 0.3 });
      }
      if (r.life <= 0) {
        const px = r.mesh.position.x;
        const py = r.mesh.position.y;
        const pz = r.mesh.position.z;
        this.spawnShatterBurst(px, py, pz, r.color, 18);
        this.spawnShatterBurst(px, py, pz, '#fde047', 10);
        this.scene.remove(r.mesh);
        this.fireworkRockets.splice(i, 1);
      }
    }
  }

  private updateGiftChests(dt: number): void {
    for (let i = this.giftChests.length - 1; i >= 0; i--) {
      const c = this.giftChests[i];
      c.age += dt;
      if (!c.landed) {
        c.y -= dt * 3.1;
        c.group.rotation.y = Math.sin(c.age * 2.2) * 0.25;
        if (c.y <= c.targetY) {
          c.y = c.targetY;
          c.landed = true;
          c.parachute.visible = false;
          // Grand multi-rocket salyut firework show RIGHT where the chest lands!
          this.spawnFireworkShow(c.x, c.y + 0.6, c.z, c.beacon.scale.y > 1 || this.santaNextTier === 'normal');
        }
        c.group.position.set(c.x, c.y, c.z);
      } else {
        c.group.rotation.y += dt * 1.15;
        c.group.position.set(c.x, c.y + Math.sin(c.age * 3.5) * 0.14, c.z);
        c.beacon.visible = true;
        (c.beacon.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(c.age * 4) * 0.16;
      }

      c.sparkleTimer += dt;
      if (c.sparkleTimer > 0.6) {
        c.sparkleTimer = 0;
        const m = new THREE.Mesh(this.particleGeo, new THREE.MeshBasicMaterial({ color: Math.random() > 0.5 ? '#fde047' : '#fb7185' }));
        m.position.set(c.x + (Math.random() - 0.5) * 1.2, c.y + 0.8 + Math.random() * 0.6, c.z + (Math.random() - 0.5) * 1.2);
        this.particleGroup.add(m);
        this.particles.push({ mesh: m, vel: new THREE.Vector3(0, 1.8, 0), life: 0.55 });
      }

      // Collect chest on proximity!
      const dist = Math.hypot(this.localPos.x - c.x, this.localPos.z - c.z);
      if (dist <= 2.4 && Math.abs(this.localPos.y - c.y) <= 3.0) {
        const reward = GIFT_ITEMS[Math.floor(Math.random() * GIFT_ITEMS.length)];
        this.spawnFireworkShow(c.x, c.y + 0.9, c.z, false);
        this.disposeGiftChest(c);
        this.giftChests.splice(i, 1);
        this.callbacks.onGiftCollected?.(reward);
      }
    }
  }

  public setLocalPlayerId(id: string): void {
    this.localPlayerId = id;
  }

  public setUiLocked(locked: boolean): void {
    this.controlsLockedByUi = locked;
    if (locked) {
      this.keys.clear();
      this.isDraggingLook = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  public setSelectedBlock(block: BlockType): void {
    this.selectedBlock = block;
    this.handBlockMesh.material = getBlockMaterial(block, this.maxAnisotropy);
  }

  public setThirdPerson(enabled: boolean): void {
    this.thirdPerson = enabled;
    if (this.localRig) this.localRig.root.visible = enabled;
    this.handPivot.visible = !enabled;
  }

  public getThirdPerson(): boolean {
    return this.thirdPerson;
  }

  public setLocalAvatar(avatar: AvatarConfig): void {
    this.localAvatarConfig = avatar;
    if (this.localRig) {
      this.scene.remove(this.localRig.root);
      this.localRig.dispose();
    }
    this.localRig = buildAvatarRig(avatar, { showNameTag: false });
    this.localRig.root.visible = this.thirdPerson;
    this.scene.add(this.localRig.root);
    this.handArmMesh.material = this.buildLocalHandMats(avatar);
  }

  public applyBlockChanges(changes: Array<{ x: number; y: number; z: number; type: BlockType | null }>): void {
    if (changes.length === 0) return;
    const dirtyChunks = new Set<string>();
    for (const ch of changes) {
      this.world.setEdit(ch.x, ch.y, ch.z, ch.type);
      this.markBlockChunkDirty(ch.x, ch.z, dirtyChunks);
    }
    this.rebuildDirtyChunks(dirtyChunks);
  }

  public applySingleBlock(x: number, y: number, z: number, type: BlockType | null): void {
    const prev = this.world.getBlock(x, y, z);
    if (prev === (type ?? undefined)) return;
    if (type === null && prev) {
      this.spawnShatterBurst(x, y, z, BLOCK_CATALOG[prev]?.color || '#94a3b8');
    }
    this.world.setEdit(x, y, z, type);
    const dirty = new Set<string>();
    this.markBlockChunkDirty(x, z, dirty);
    this.rebuildDirtyChunks(dirty);
  }

  private markBlockChunkDirty(wx: number, wz: number, dirty: Set<string>): void {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    dirty.add(chunkKey(cx, cz));
    const lx = wx - cx * CHUNK_SIZE;
    const lz = wz - cz * CHUNK_SIZE;
    if (lx === 0) dirty.add(chunkKey(cx - 1, cz));
    if (lx === CHUNK_SIZE - 1) dirty.add(chunkKey(cx + 1, cz));
    if (lz === 0) dirty.add(chunkKey(cx, cz - 1));
    if (lz === CHUNK_SIZE - 1) dirty.add(chunkKey(cx, cz + 1));
  }

  private rebuildDirtyChunks(dirty: Set<string>): void {
    for (const k of dirty) {
      const entry = this.chunkMeshes.get(k);
      if (entry) {
        this.buildChunkMesh(entry.cx, entry.cz);
      }
    }
  }

  public setRoundState(round: RoundState): void {
    const prevPhase = this.activeRound?.phase;
    const prevLetter = prevPhase === 'gone' ? (this.activeRound?.letter ?? null) : null;
    this.activeRound = round;

    const purgeLetter = round.phase === 'gone' ? round.letter : null;

    if (prevPhase !== round.phase && (prevPhase === 'gone' || round.phase === 'gone' || prevLetter !== purgeLetter)) {
      // Rebuild active chunks so non-matching blocks genuinely vanish and expose underground ore walls!
      for (const entry of this.chunkMeshes.values()) {
        this.buildChunkMesh(entry.cx, entry.cz);
      }
    }

    if (prevPhase !== 'gone' && round.phase === 'gone') {
      this.spawnShatterBurst(this.localPos.x, this.localPos.y - 0.5, this.localPos.z, '#f8fafc', 16);
      this.onGround = false;
    }

    // Revive players the exact instant blocks return!
    if (prevPhase === 'gone' && round.phase !== 'gone' && this.awaitingRevive && !this.eliminated) {
      this.awaitingRevive = false;
      this.respawnAtSafeSpot(this.lastSafePos.x, this.lastSafePos.z);
      this.spawnShatterBurst(this.localPos.x, this.localPos.y + 0.8, this.localPos.z, '#4ade80', 18);
      this.callbacks.onRevived();
    }
  }

  private isBlockVisibleDuringPurge(type: BlockType): boolean {
    if (this.activeRound?.phase === 'gone' && this.activeRound.letter) {
      return doesBlockMatchLetter(type, this.activeRound.letter);
    }
    return true;
  }

  private isBlockCurrentlySolid(x: number, y: number, z: number): boolean {
    const type = this.world.getBlock(x, y, z);
    if (!type) return false;
    const meta = BLOCK_CATALOG[type];
    if (!meta || !meta.solid) return false;
    return this.isBlockVisibleDuringPurge(type);
  }

  private isBlockOpaqueForAo(x: number, y: number, z: number): boolean {
    const type = this.world.getBlock(x, y, z);
    if (!type) return false;
    const meta = BLOCK_CATALOG[type];
    if (!meta || meta.transparent || !meta.solid) return false;
    return this.isBlockVisibleDuringPurge(type);
  }

  private disposeChunkEntry(entry: ChunkMeshGroup): void {
    this.worldGroup.remove(entry.group);
    if (entry.opaque) entry.opaque.geometry.dispose();
    if (entry.cutout) entry.cutout.geometry.dispose();
    if (entry.water) entry.water.geometry.dispose();
  }

  private buildChunkMesh(cx: number, cz: number): void {
    const key = chunkKey(cx, cz);
    const existing = this.chunkMeshes.get(key);
    if (existing) {
      this.disposeChunkEntry(existing);
    }

    const activePurgeLetter = this.activeRound?.phase === 'gone' ? this.activeRound.letter : null;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    const opPos: number[] = [];
    const opNrm: number[] = [];
    const opUv: number[] = [];
    const opCol: number[] = [];
    const opIdx: number[] = [];

    const cuPos: number[] = [];
    const cuNrm: number[] = [];
    const cuUv: number[] = [];
    const cuCol: number[] = [];
    const cuIdx: number[] = [];

    const waPos: number[] = [];
    const waNrm: number[] = [];
    const waUv: number[] = [];
    const waCol: number[] = [];
    const waIdx: number[] = [];

    const pushCrossPlant = (wx: number, wy: number, wz: number, type: BlockType) => {
      const uv = this.atlas.faceUvs[type].side;
      const diag = 0.36;
      const planes: Array<[number, number, number, number]> = [
        [-diag, -diag, diag, diag],
        [-diag, diag, diag, -diag],
      ];
      for (const [x0, z0, x1, z1] of planes) {
        const base = cuPos.length / 3;
        cuPos.push(
          wx + x0, wy - 0.5, wz + z0,
          wx + x1, wy - 0.5, wz + z1,
          wx + x1, wy + 0.32, wz + z1,
          wx + x0, wy + 0.32, wz + z0,
        );
        for (let k = 0; k < 4; k++) {
          cuNrm.push(0, 1, 0);
          cuCol.push(0.95, 0.95, 0.95);
        }
        cuUv.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1);
        cuIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };

    const vertexAo = (wx: number, wy: number, wz: number, dir: [number, number, number], v: [number, number, number]): number => {
      const [nx, ny, nz] = dir;
      const px = wx + nx;
      const py = wy + ny;
      const pz = wz + nz;
      let s1 = 0;
      let s2 = 0;
      let c = 0;
      if (nx !== 0) {
        const sy = v[1] > 0 ? 1 : -1;
        const sz = v[2] > 0 ? 1 : -1;
        s1 = this.isBlockOpaqueForAo(px, py + sy, pz) ? 1 : 0;
        s2 = this.isBlockOpaqueForAo(px, py, pz + sz) ? 1 : 0;
        c = this.isBlockOpaqueForAo(px, py + sy, pz + sz) ? 1 : 0;
      } else if (ny !== 0) {
        const sx = v[0] > 0 ? 1 : -1;
        const sz = v[2] > 0 ? 1 : -1;
        s1 = this.isBlockOpaqueForAo(px + sx, py, pz) ? 1 : 0;
        s2 = this.isBlockOpaqueForAo(px, py, pz + sz) ? 1 : 0;
        c = this.isBlockOpaqueForAo(px + sx, py, pz + sz) ? 1 : 0;
      } else {
        const sx = v[0] > 0 ? 1 : -1;
        const sy = v[1] > 0 ? 1 : -1;
        s1 = this.isBlockOpaqueForAo(px + sx, py, pz) ? 1 : 0;
        s2 = this.isBlockOpaqueForAo(px, py + sy, pz) ? 1 : 0;
        c = this.isBlockOpaqueForAo(px + sx, py + sy, pz) ? 1 : 0;
      }
      const level = s1 && s2 ? 0 : 3 - (s1 + s2 + c);
      return AO_CURVE[level];
    };

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        for (let wy = 0; wy < WORLD_MAX_Y; wy++) {
          const type = this.world.getBlock(wx, wy, wz);
          if (!type) continue;
          if (!this.isBlockVisibleDuringPurge(type)) continue;

          if (type === 'rose' || type === 'dandelion') {
            pushCrossPlant(wx, wy, wz, type);
            continue;
          }

          const isWater = type === 'water';
          const isTransparent = Boolean(BLOCK_CATALOG[type]?.transparent);
          const posArr = isWater ? waPos : (isTransparent ? waPos : opPos);
          const nrmArr = isWater ? waNrm : (isTransparent ? waNrm : opNrm);
          const uvArr = isWater ? waUv : (isTransparent ? waUv : opUv);
          const colArr = isWater ? waCol : (isTransparent ? waCol : opCol);
          const idxArr = isWater ? waIdx : (isTransparent ? waIdx : opIdx);
          const uvsSet = this.atlas.faceUvs[type];

          for (const face of FACES) {
            const nbx = wx + face.dir[0];
            const nby = wy + face.dir[1];
            const nbz = wz + face.dir[2];
            const nb = this.world.getBlock(nbx, nby, nbz);
            const nbVisible = nb ? this.isBlockVisibleDuringPurge(nb) : false;

            if (nb && nbVisible) {
              const nbTrans = Boolean(BLOCK_CATALOG[nb]?.transparent);
              if (isWater || isTransparent) {
                if (nb === type) continue;
                if (!nbTrans) continue;
              } else {
                if (!nbTrans) continue;
              }
            }

            const rect = uvsSet[face.uvType];
            const base = posArr.length / 3;
            const aos: number[] = [];

            for (let vi = 0; vi < 4; vi++) {
              const v = face.verts[vi];
              const yOffset = isWater && face.dir[1] === 1 ? -0.1 : 0;
              posArr.push(wx + v[0], wy + v[1] + yOffset, wz + v[2]);
              nrmArr.push(face.dir[0], face.dir[1], face.dir[2]);

              const [uu, vv] = face.uvs[vi];
              uvArr.push(uu === 0 ? rect.u0 : rect.u1, vv === 0 ? rect.v0 : rect.v1);

              const ao = isWater || isTransparent ? 1.0 : vertexAo(wx, wy, wz, face.dir, v);
              aos.push(ao);
              const bright = face.shade * ao;
              colArr.push(bright, bright, bright);
            }

            // Flip quad diagonal to prevent anisotropic AO interpolation seams
            if (aos[0] + aos[2] > aos[1] + aos[3]) {
              idxArr.push(base, base + 1, base + 2, base, base + 2, base + 3);
            } else {
              idxArr.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            }
          }
        }
      }
    }

    const group = new THREE.Group();
    const entry: ChunkMeshGroup = { cx, cz, group, purgeLetter: activePurgeLetter };

    if (opIdx.length > 0) {
      const m = new THREE.Mesh(makeBufferGeo(opPos, opNrm, opUv, opCol, opIdx), this.atlas.opaqueMat);
      m.receiveShadow = !this.isSoftwareGl;
      m.castShadow = !this.isSoftwareGl;
      group.add(m);
      entry.opaque = m;
    }
    if (cuIdx.length > 0) {
      const m = new THREE.Mesh(makeBufferGeo(cuPos, cuNrm, cuUv, cuCol, cuIdx), this.atlas.cutoutMat);
      group.add(m);
      entry.cutout = m;
    }
    if (waIdx.length > 0) {
      const m = new THREE.Mesh(makeBufferGeo(waPos, waNrm, waUv, waCol, waIdx), this.atlas.waterMat);
      m.renderOrder = 2;
      group.add(m);
      entry.water = m;
    }

    this.worldGroup.add(group);
    this.chunkMeshes.set(key, entry);
  }

  /** Streams infinite chunks seamlessly around the player as they walk anywhere! */
  private streamChunksAroundPlayer(maxBuildsPerFrame = 4): void {
    const pcx = Math.floor(this.localPos.x / CHUNK_SIZE);
    const pcz = Math.floor(this.localPos.z / CHUNK_SIZE);

    // Unload distant chunks behind the player
    for (const [k, entry] of this.chunkMeshes.entries()) {
      if (Math.abs(entry.cx - pcx) > RENDER_RADIUS + 1 || Math.abs(entry.cz - pcz) > RENDER_RADIUS + 1) {
        this.disposeChunkEntry(entry);
        this.chunkMeshes.delete(k);
      }
    }

    // Build nearest missing chunks first so horizon appears organically
    const missing: Array<{ cx: number; cz: number; d: number }> = [];
    for (let dx = -RENDER_RADIUS; dx <= RENDER_RADIUS; dx++) {
      for (let dz = -RENDER_RADIUS; dz <= RENDER_RADIUS; dz++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        if (!this.chunkMeshes.has(chunkKey(cx, cz))) {
          missing.push({ cx, cz, d: dx * dx + dz * dz });
        }
      }
    }
    if (missing.length === 0) return;
    missing.sort((a, b) => a.d - b.d);

    const budget = Math.min(maxBuildsPerFrame, missing.length);
    for (let i = 0; i < budget; i++) {
      this.buildChunkMesh(missing[i].cx, missing[i].cz);
    }
  }

  public teleportToZone(zoneId: number, notifyChallenge = true): void {
    const lm = getBiomeLandmarkCoords(zoneId);
    const safeY = this.world.getSurfaceY(lm.x, lm.z, (b) => this.isBlockVisibleDuringPurge(b) && BLOCK_CATALOG[b].solid);
    this.localPos.set(lm.x, safeY, lm.z);
    this.lastSafePos.copy(this.localPos);
    this.localVel.set(0, 0, 0);
    this.onGround = true;
    this.awaitingRevive = false;
    this.fallStartY = safeY;
    this.streamChunksAroundPlayer(16);

    const prevZone = this.currentZoneId;
    this.currentZoneId = Math.max(0, Math.min(ZONES.length - 1, zoneId));
    this.callbacks.onZoneChanged(this.currentZoneId);
    if (notifyChallenge && prevZone !== this.currentZoneId) {
      this.callbacks.onChallengeMetric('zone');
    }
  }

  public syncRemotePlayers(players: PlayerState[]): void {
    const aliveIds = new Set<string>();
    for (const p of players) {
      if (p.id === this.localPlayerId) continue;
      aliveIds.add(p.id);
      const markEmoji = p.squadMark ? (SQUAD_MARKS.find((s) => s.id === p.squadMark)?.emoji ?? '') : '';
      const displayName = markEmoji ? `${markEmoji} ${p.avatar.name}` : p.avatar.name;
      const avatarKey = JSON.stringify(p.avatar) + (p.isAdmin ? ':admin' : '') + (p.isKing ? ':king' : '') + `:${p.squadMark || ''}`;
      let actor = this.remoteActors.get(p.id);
      if (!actor || actor.avatarKey !== avatarKey) {
        if (actor) {
          this.scene.remove(actor.rig.root);
          actor.rig.dispose();
        }
        const rig = buildAvatarRig(
          { ...p.avatar, name: displayName },
          { showNameTag: true, isAdmin: p.isAdmin, isKing: Boolean(p.isKing) },
        );
        rig.root.position.set(p.x, p.y, p.z);
        this.scene.add(rig.root);
        actor = {
          name: p.avatar.name,
          rig,
          avatarKey,
          isAdmin: p.isAdmin,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          currentYaw: p.yaw,
          targetPitch: p.pitch,
          walking: p.walking,
          mining: p.mining,
          emote: p.emote ?? null,
          emoteAt: p.emoteAt ?? 0,
          phase: 0,
          blend: 0,
        };
        this.remoteActors.set(p.id, actor);
      } else {
        actor.name = p.avatar.name;
        actor.targetPos.set(p.x, p.y, p.z);
        actor.targetYaw = p.yaw;
        actor.targetPitch = p.pitch;
        actor.walking = p.walking;
        actor.mining = p.mining;
        actor.emote = p.emote ?? null;
        actor.emoteAt = p.emoteAt ?? 0;
      }
    }

    for (const [id, actor] of this.remoteActors.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(actor.rig.root);
        actor.rig.dispose();
        this.remoteActors.delete(id);
      }
    }
  }

  private spawnShatterBurst(x: number, y: number, z: number, color: string, count = 9): void {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(
        x + (Math.random() - 0.5) * 0.65,
        y + (Math.random() - 0.5) * 0.65,
        z + (Math.random() - 0.5) * 0.65,
      );
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4.2,
          1.8 + Math.random() * 3.4,
          (Math.random() - 0.5) * 4.2,
        ),
        life: 0.45 + Math.random() * 0.3,
      });
    }
  }

  /** Ultra-fast voxel raymarch from camera center (works cleanly across infinite world!) */
  private raycastBlock(): { coords: [number, number, number]; normal: [number, number, number]; blockType: BlockType } | null {
    _rayOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(_rayDir).normalize();

    const maxDist = 8.5;
    const step = 0.04;
    let prevX = Math.floor(_rayOrigin.x + 0.5);
    let prevY = Math.floor(_rayOrigin.y + 0.5);
    let prevZ = Math.floor(_rayOrigin.z + 0.5);

    for (let d = 0.1; d <= maxDist; d += step) {
      const px = _rayOrigin.x + _rayDir.x * d;
      const py = _rayOrigin.y + _rayDir.y * d;
      const pz = _rayOrigin.z + _rayDir.z * d;
      const bx = Math.floor(px + 0.5);
      const by = Math.floor(py + 0.5);
      const bz = Math.floor(pz + 0.5);

      if (bx !== prevX || by !== prevY || bz !== prevZ) {
        const b = this.world.getBlock(bx, by, bz);
        if (b && b !== 'water' && this.isBlockVisibleDuringPurge(b)) {
          return {
            coords: [bx, by, bz],
            normal: [prevX - bx, prevY - by, prevZ - bz],
            blockType: b,
          };
        }
        prevX = bx;
        prevY = by;
        prevZ = bz;
      }
    }
    return null;
  }

  private breakTargetBlock(): void {
    if (this.awaitingRevive || this.eliminated) return;
    const res = this.raycastBlock();
    if (!res) return;
    const [bx, by, bz] = res.coords;
    if (res.blockType === 'bedrock') return;
    this.miningTimer = 0.24;
    this.handSwing = 1.0;
    this.applySingleBlock(bx, by, bz, null);
    this.callbacks.onBlockUpdate(bx, by, bz, null);
    this.callbacks.onChallengeMetric('break');
    this.callbacks.onPlaySfx('break');
  }

  private placeTargetBlock(): void {
    if (this.awaitingRevive || this.eliminated) return;
    const res = this.raycastBlock();
    if (!res) return;
    const [bx, by, bz] = res.coords;
    const [ox, oy, oz] = res.normal;
    if (ox === 0 && oy === 0 && oz === 0) return;
    const nx = bx + ox;
    const ny = by + oy;
    const nz = bz + oz;
    if (ny < 1 || ny >= WORLD_MAX_Y) return;

    const overlapsPlayer =
      nx + 0.5 > this.localPos.x - PLAYER_RADIUS &&
      nx - 0.5 < this.localPos.x + PLAYER_RADIUS &&
      nz + 0.5 > this.localPos.z - PLAYER_RADIUS &&
      nz - 0.5 < this.localPos.z + PLAYER_RADIUS &&
      ny + 0.5 > this.localPos.y &&
      ny - 0.5 < this.localPos.y + PLAYER_HEIGHT;
    if (overlapsPlayer) return;

    this.miningTimer = 0.22;
    this.handSwing = 1.0;
    this.applySingleBlock(nx, ny, nz, this.selectedBlock);
    this.callbacks.onBlockUpdate(nx, ny, nz, this.selectedBlock);
    this.callbacks.onChallengeMetric('place');
    this.callbacks.onPlaySfx('place');
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.controlsLockedByUi) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyE') this.placeTargetBlock();
    if (e.code === 'KeyQ') this.throwSnowball();
    if (e.code === 'KeyX') this.slashSword();
    if (e.code === 'KeyV') this.setThirdPerson(!this.thirdPerson);
    if (e.code === 'KeyF') this.requestPointerLock();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.controlsLockedByUi) return;
    if (e.target !== this.renderer.domElement) return;
    if (e.button === 0) {
      if (this.isPointerLocked) {
        if (this.swordEquipped) this.slashSword();
        else this.breakTargetBlock();
      } else {
        this.isDraggingLook = true;
        this.dragMoved = false;
        this.downMouseX = e.clientX;
        this.downMouseY = e.clientY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    } else if (e.button === 2) {
      this.placeTargetBlock();
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.controlsLockedByUi) return;
    if (this.isPointerLocked) {
      this.yaw -= e.movementX * 0.0023;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0021, -1.42, 1.42);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (Math.hypot(e.clientX - this.downMouseX, e.clientY - this.downMouseY) > 5) {
        this.dragMoved = true;
      }
      this.yaw -= dx * 0.0048;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0044, -1.42, 1.42);
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0 && this.isDraggingLook) {
      const wasClick = !this.dragMoved && !this.isPointerLocked && e.target === this.renderer.domElement;
      this.isDraggingLook = false;
      this.dragMoved = false;
      if (wasClick) {
        this.breakTargetBlock();
      }
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (e.target === this.renderer.domElement) e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.callbacks.onPointerLockChange(this.isPointerLocked);
  };

  public requestPointerLock(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Drag-look fallback works inside sandboxed iframes
    }
  }

  private onResize = (): void => {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private hasCollision(x: number, y: number, z: number): boolean {
    const minX = Math.floor(x - PLAYER_RADIUS + 0.5 + EPS);
    const maxX = Math.floor(x + PLAYER_RADIUS + 0.5 - EPS);
    const minY = Math.floor(y + 0.5 + EPS);
    const maxY = Math.floor(y + PLAYER_HEIGHT + 0.5 - EPS);
    const minZ = Math.floor(z - PLAYER_RADIUS + 0.5 + EPS);
    const maxZ = Math.floor(z + PLAYER_RADIUS + 0.5 - EPS);

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        for (let iz = minZ; iz <= maxZ; iz++) {
          if (this.isBlockCurrentlySolid(ix, iy, iz)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private findSupportFloorY(x: number, y: number, z: number): number | null {
    const checkY = Math.floor(y - 0.025 + 0.5);
    const minX = Math.floor(x - PLAYER_RADIUS + 0.5 + EPS);
    const maxX = Math.floor(x + PLAYER_RADIUS + 0.5 - EPS);
    const minZ = Math.floor(z - PLAYER_RADIUS + 0.5 + EPS);
    const maxZ = Math.floor(z + PLAYER_RADIUS + 0.5 - EPS);

    let bestTop: number | null = null;
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        if (this.isBlockCurrentlySolid(ix, checkY, iz)) {
          const top = checkY + 0.5;
          if (Math.abs(y - top) <= 0.08 && (bestTop === null || top > bestTop)) {
            bestTop = top;
          }
        }
      }
    }
    return bestTop;
  }

  private stepPhysicsFixed(dt: number): boolean {
    if (this.eliminated || this.awaitingRevive) return false;

    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
                    (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
                   (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    _dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.crossVectors(_dir, _up).normalize();

    const moveSpeed = sprint ? 7.6 : 4.95;
    let mx = _dir.x * forward + _right.x * strafe;
    let mz = _dir.z * forward + _right.z * strafe;
    const len = Math.hypot(mx, mz);
    const walking = len > 0.01;
    if (walking) {
      mx = (mx / len) * moveSpeed;
      mz = (mz / len) * moveSpeed;
    }

    // UNLIMITED INFINITE MOVEMENT — NO horizontal boundary clamping!
    const nextX = this.localPos.x + mx * dt;
    if (!this.hasCollision(nextX, this.localPos.y, this.localPos.z)) {
      this.localPos.x = nextX;
    } else if (this.onGround && walking && !this.hasCollision(nextX, this.localPos.y + 1.0, this.localPos.z)) {
      this.localPos.x = nextX;
      this.localPos.y += 1.0;
    }

    const nextZ = this.localPos.z + mz * dt;
    if (!this.hasCollision(this.localPos.x, this.localPos.y, nextZ)) {
      this.localPos.z = nextZ;
    } else if (this.onGround && walking && !this.hasCollision(this.localPos.x, this.localPos.y + 1.0, nextZ)) {
      this.localPos.z = nextZ;
      this.localPos.y += 1.0;
    }

    // Check water buoyancy
    const waterBlock = this.world.getBlock(
      Math.floor(this.localPos.x + 0.5),
      Math.floor(this.localPos.y + 0.9),
      Math.floor(this.localPos.z + 0.5),
    );
    const inWater = waterBlock === 'water' && this.isBlockVisibleDuringPurge('water');

    // Rock-steady ground support lock (zero jitter!)
    if (this.onGround && !inWater) {
      const supportTop = this.findSupportFloorY(this.localPos.x, this.localPos.y, this.localPos.z);
      if (supportTop !== null) {
        this.localPos.y = supportTop;
        this.localVel.y = 0;
        this.fallStartY = supportTop;
        this.lastSafePos.copy(this.localPos);
      } else {
        this.onGround = false;
      }
    }

    // Jump
    if (this.keys.has('Space') && (this.onGround || inWater)) {
      this.localVel.y = inWater ? 5.2 : 8.2;
      if (this.onGround) {
        this.callbacks.onChallengeMetric('jump');
        this.callbacks.onPlaySfx('jump');
      }
      this.onGround = false;
    }

    // Vertical gravity & exact landing
    if (!this.onGround || inWater) {
      this.localVel.y -= (inWater ? 8.5 : 22.5) * dt;
      if (inWater && this.localVel.y < -3.0) this.localVel.y = -3.0;
      const nextY = this.localPos.y + this.localVel.y * dt;

      if (this.localVel.y < 0 && this.hasCollision(this.localPos.x, nextY, this.localPos.z)) {
        const hitRow = Math.floor(nextY + 0.5 + EPS);
        const exactTop = hitRow + 0.5;
        // Landing on ANY solid block never causes fall damage or kills the player!
        this.localPos.y = exactTop;
        this.localVel.y = 0;
        this.onGround = true;
        this.fallStartY = exactTop;
        this.lastSafePos.copy(this.localPos);
      } else if (this.localVel.y > 0 && this.hasCollision(this.localPos.x, nextY, this.localPos.z)) {
        this.localVel.y = 0;
      } else {
        this.localPos.y = nextY;
        if (this.localPos.y > this.fallStartY) this.fallStartY = this.localPos.y;
      }
    }

    // Falling into void during Gone!
    this.fellCooldown = Math.max(0, this.fellCooldown - dt);
    if (this.localPos.y < -9 && this.fellCooldown === 0) {
      this.fellCooldown = 1.6;
      this.handlePlayerLostLife();
    }

    this.isWalking = walking;
    return walking;
  }

  private handlePlayerLostLife(): void {
    this.lives = Math.max(0, this.lives - 1);
    this.callbacks.onLivesChanged(this.lives);

    if (this.lives <= 0) {
      this.eliminated = true;
      this.awaitingRevive = false;
      this.localVel.set(0, 0, 0);
      this.keys.clear();
      this.callbacks.onFell(this.currentZoneId, 0, false);
      return;
    }

    // Wait for blocks to return before reviving if player fell during Gone!
    if (this.activeRound?.phase === 'gone') {
      this.awaitingRevive = true;
      this.localVel.set(0, 0, 0);
      this.keys.clear();
      this.callbacks.onFell(this.currentZoneId, this.lives, true);
      return;
    }

    // Rare fall outside Gone! -> respawn directly on safe solid ground
    this.callbacks.onFell(this.currentZoneId, this.lives, false);
    this.respawnAtSafeSpot(this.lastSafePos.x, this.lastSafePos.z);
  }

  private respawnAtSafeSpot(wx: number, wz: number): void {
    this.hearts = 10;
    this.callbacks.onHeartsChanged(10);
    const safeY = this.world.getSurfaceY(wx, wz);
    this.localPos.set(wx, safeY, wz);
    this.lastSafePos.copy(this.localPos);
    this.localVel.set(0, 0, 0);
    this.onGround = true;
    this.fallStartY = safeY;
    this.streamChunksAroundPlayer(12);
  }

  private updateFrame(dt: number): void {
    this.accumulator = Math.min(0.1, this.accumulator + dt);
    while (this.accumulator >= FIXED_DT) {
      this.stepPhysicsFixed(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }
    const walking = this.isWalking && !this.eliminated && !this.awaitingRevive;

    // Stream new chunks ahead as player walks infinitely
    this.streamChunksAroundPlayer(this.isSoftwareGl ? 3 : 5);

    // Drift clouds & keep square Sun anchored relative to player
    this.cloudOffset += dt * 0.65;
    this.updateCloudPositions();
    this.sunGroup.position.set(this.localPos.x + 58, 72, this.localPos.z - 62);
    this.sunGroup.lookAt(this.localPos.x, this.localPos.y + 1, this.localPos.z);

    // Update falling 3D winter snow anchored smoothly around player
    const snowPosAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const sArr = snowPosAttr.array as Float32Array;
    const flakeCount = this.snowOffsets.length / 3;
    const timeNow = performance.now() * 0.001;
    for (let i = 0; i < flakeCount; i++) {
      const idx = i * 3;
      this.snowOffsets[idx + 1] -= dt * (1.7 + (i % 5) * 0.25);
      this.snowOffsets[idx] += Math.sin(timeNow + i) * dt * 0.4;
      if (this.snowOffsets[idx + 1] < -2) {
        this.snowOffsets[idx + 1] = 22;
        this.snowOffsets[idx] = (Math.random() - 0.5) * 44;
        this.snowOffsets[idx + 2] = (Math.random() - 0.5) * 44;
      }
      sArr[idx] = this.localPos.x + this.snowOffsets[idx];
      sArr[idx + 1] = this.localPos.y + this.snowOffsets[idx + 1];
      sArr[idx + 2] = this.localPos.z + this.snowOffsets[idx + 2];
    }
    snowPosAttr.needsUpdate = true;

    // Soaring Santa Claus ("Qor bobo") sleigh gliding across the winter sky above the player!
    this.santaAngle += dt * 0.14;
    const sx = this.localPos.x + Math.sin(this.santaAngle) * 32;
    const sz = this.localPos.z + Math.cos(this.santaAngle * 0.7) * 26 - 12;
    const sy = 21 + Math.sin(this.santaAngle * 2.4) * 2.6;
    const nextSx = this.localPos.x + Math.sin(this.santaAngle + 0.05) * 32;
    const nextSz = this.localPos.z + Math.cos((this.santaAngle + 0.05) * 0.7) * 26 - 12;
    this.santaGroup.position.set(sx, sy, sz);
    this.santaGroup.lookAt(nextSx, sy, nextSz);
    this.santaTrailTimer += dt;
    if (this.santaTrailTimer > 0.14) {
      this.santaTrailTimer = 0;
      const m = new THREE.Mesh(this.particleGeo, new THREE.MeshBasicMaterial({ color: Math.random() > 0.4 ? '#fde047' : '#ffffff' }));
      m.position.set(sx + (Math.random() - 0.5) * 1.4, sy + 0.2, sz + (Math.random() - 0.5) * 1.4);
      m.scale.setScalar(0.85);
      this.particleGroup.add(m);
      this.particles.push({ mesh: m, vel: new THREE.Vector3(0, -0.8, 0), life: 0.7 });
    }
    this.santaDropTimer -= dt;
    const roundedSec = Math.max(0, Math.ceil(this.santaDropTimer));
    if (roundedSec !== this.lastChestTickSec) {
      this.lastChestTickSec = roundedSec;
      this.callbacks.onChestTimerTick?.(roundedSec, this.santaNextTier);
    }
    if (this.santaDropTimer <= 0) {
      const tier = this.santaNextTier;
      this.dropSantaGift(tier);
      // Alternating exact schedule: 5 minutes (300s) -> 10 minutes (600s) MEGA!
      if (tier === 'normal') {
        this.santaNextTier = 'mega';
        this.santaDropTimer = 600;
      } else {
        this.santaNextTier = 'normal';
        this.santaDropTimer = 300;
      }
    }

    // Track current biome organically everywhere in the infinite world
    const zNow = getZoneAtWorld(this.localPos.x, this.localPos.z);
    if (zNow !== this.currentZoneId) {
      this.currentZoneId = zNow;
      this.callbacks.onZoneChanged(zNow);
      this.callbacks.onChallengeMetric('zone');
    }

    // Check near-friend challenge metric AND proximity whisper/friend target ([M] key)
    let closest: { id: string; name: string; dist: number } | null = null;
    for (const [id, actor] of this.remoteActors.entries()) {
      const dist = actor.targetPos.distanceTo(this.localPos);
      if (dist < 4.5) {
        this.callbacks.onChallengeMetric('move_near_friend');
      }
      if (dist <= 6.8 && (!closest || dist < closest.dist)) {
        closest = { id, name: actor.name, dist };
      }
    }
    if (this.remoteActors.size === 0 && this.localPos.y > 16) {
      this.callbacks.onChallengeMetric('move_near_friend');
    }
    const nextNearestId = closest?.id ?? null;
    if (nextNearestId !== this.nearestPlayerId) {
      this.nearestPlayerId = nextNearestId;
      this.callbacks.onNearestPlayerChange?.(closest);
    }

    // Smooth blend factor prevents ANY frame-to-frame arm/hand/leg trembling!
    const targetWalkBlend = walking && this.onGround ? 1 : 0;
    this.walkBlend = THREE.MathUtils.damp(this.walkBlend, targetWalkBlend, 8.5, dt);
    this.walkPhase += dt * (2.0 + this.walkBlend * 5.2);

    // Animate local third-person avatar with butter-smooth damped swing + emotes!
    this.miningTimer = Math.max(0, this.miningTimer - dt);
    if (this.localRig) {
      this.localRig.root.visible = this.thirdPerson && !this.awaitingRevive;
      this.localRig.root.position.copy(this.localPos);
      this.localRig.root.rotation.set(0, this.yaw + Math.PI, 0);
      const legSwing = Math.sin(this.walkPhase) * 0.52 * this.walkBlend;
      const armSwing = Math.sin(this.walkPhase) * 0.42 * this.walkBlend;
      this.localRig.leftLeg.rotation.set(legSwing, 0, 0);
      this.localRig.rightLeg.rotation.set(-legSwing, 0, 0);
      this.localRig.leftArm.rotation.set(-armSwing, 0, 0);
      const mineSwing = this.miningTimer > 0 ? -Math.sin((1 - this.miningTimer / 0.24) * Math.PI) * 1.05 : 0;
      this.localRig.rightArm.rotation.set(
        THREE.MathUtils.damp(this.localRig.rightArm.rotation.x, mineSwing + armSwing, 16, dt),
        0,
        0,
      );
      if (this.localEmote && Date.now() < this.localEmoteUntil) {
        this.applyEmotePose(this.localRig, this.localEmote, (performance.now() - this.localEmoteStart) * 0.001, this.yaw + Math.PI);
      } else if (this.localEmote) {
        this.localEmote = null;
      }
    }

    // Rock-steady smooth first-person Minecraft right hand sway (ZERO trembling/shaking!)
    this.handPivot.visible = !this.thirdPerson && !this.awaitingRevive;
    if (this.walkBlend > 0.005) {
      this.handBobPhase += dt * 5.6;
    }
    this.handSwing = Math.max(0, this.handSwing - dt * 4.2);
    const swingArc = Math.sin(this.handSwing * Math.PI);
    const bobX = Math.sin(this.handBobPhase * 0.5) * 0.014 * this.walkBlend;
    const bobY = Math.sin(this.handBobPhase) * 0.016 * this.walkBlend;
    const targetHandX = 0.56 + bobX - swingArc * 0.14;
    const targetHandY = -0.44 + bobY + swingArc * 0.07;
    const targetHandZ = -0.78 - swingArc * 0.1;
    this.handPivot.position.x = THREE.MathUtils.damp(this.handPivot.position.x, targetHandX, 14, dt);
    this.handPivot.position.y = THREE.MathUtils.damp(this.handPivot.position.y, targetHandY, 14, dt);
    this.handPivot.position.z = THREE.MathUtils.damp(this.handPivot.position.z, targetHandZ, 14, dt);
    this.handPivot.rotation.x = THREE.MathUtils.damp(this.handPivot.rotation.x, 0.18 - swingArc * 0.65, 14, dt);
    this.handPivot.rotation.y = THREE.MathUtils.damp(this.handPivot.rotation.y, -0.42 + swingArc * 0.25, 14, dt);
    this.handPivot.rotation.z = THREE.MathUtils.damp(this.handPivot.rotation.z, 0.12, 14, dt);
    if (this.swordSwing > 0) {
      this.swordSwing = Math.max(0, this.swordSwing - dt * 4.5);
    }
    const swordArc = Math.sin(this.swordSwing * Math.PI);
    this.handSwordGroup.rotation.set(
      -0.35 - swordArc * 1.15,
      0.22 + swordArc * 0.55,
      0.18 - swordArc * 0.35,
    );

    // Camera: spectator sky view while waiting for blocks to return, else rock-steady 1st/3rd person!
    if (this.awaitingRevive) {
      const orbitT = performance.now() * 0.00035;
      const sx = this.lastSafePos.x + Math.sin(orbitT) * 16;
      const sz = this.lastSafePos.z + Math.cos(orbitT) * 16;
      this.camera.position.set(sx, 24, sz);
      this.camera.lookAt(this.lastSafePos.x, 4, this.lastSafePos.z);
    } else {
      const eyeY = this.localPos.y + PLAYER_EYE_HEIGHT;
      if (!this.thirdPerson) {
        this.camera.position.set(this.localPos.x, eyeY, this.localPos.z);
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = this.pitch;
      } else {
        const desiredDist = 4.6;
        _camTarget.set(this.localPos.x, eyeY + 0.15, this.localPos.z);
        const sx = Math.sin(this.yaw) * Math.cos(this.pitch);
        const sy = -Math.sin(this.pitch) * 0.7;
        const sz = Math.cos(this.yaw) * Math.cos(this.pitch);
        const lenBack = Math.hypot(sx, sy, sz) || 1;
        const dx = sx / lenBack;
        const dy = sy / lenBack;
        const dz = sz / lenBack;
        let safeDist = desiredDist;
        for (let step = 0.6; step <= desiredDist; step += 0.25) {
          const bx = Math.floor(_camTarget.x + dx * step + 0.5);
          const by = Math.floor(_camTarget.y + dy * step + 0.5);
          const bz = Math.floor(_camTarget.z + dz * step + 0.5);
          if (this.isBlockCurrentlySolid(bx, by, bz)) {
            safeDist = Math.max(1.2, step - 0.35);
            break;
          }
        }
        this.camera.position.set(
          _camTarget.x + dx * safeDist,
          Math.max(this.localPos.y + 0.8, _camTarget.y + dy * safeDist + 0.35),
          _camTarget.z + dz * safeDist,
        );
        this.camera.lookAt(this.localPos.x, eyeY - 0.05, this.localPos.z);
      }
    }

    // Shadow frustum follows player seamlessly
    this.sunLight.position.set(this.localPos.x + 34, 68, this.localPos.z + 28);
    this.sunLight.target.position.copy(this.localPos);

    // Smooth biome sky & fog color blending
    const zone = ZONES[this.currentZoneId] ?? ZONES[0];
    _targetColor.set(zone.skyColor);
    this.bgColor.lerp(_targetColor, Math.min(1, dt * 2.2));
    _targetColor.set(zone.fogColor);
    this.fog.color.lerp(_targetColor, Math.min(1, dt * 2.2));

    // Crisp black block highlight
    const target = !this.awaitingRevive ? this.raycastBlock() : null;
    if (target) {
      this.highlightMesh.visible = true;
      this.highlightMesh.position.set(target.coords[0], target.coords[1], target.coords[2]);
    } else {
      this.highlightMesh.visible = false;
    }

    // Throttled multiplayer sync (~14 Hz)
    const now = performance.now();
    if (now - this.lastMoveSent > 70) {
      this.lastMoveSent = now;
      this.callbacks.onMove({
        x: Number(this.localPos.x.toFixed(3)),
        y: Number(this.localPos.y.toFixed(3)),
        z: Number(this.localPos.z.toFixed(3)),
        yaw: Number(this.yaw.toFixed(3)),
        pitch: Number(this.pitch.toFixed(3)),
        zoneId: this.currentZoneId,
        walking,
        mining: this.miningTimer > 0,
        hearts: this.hearts,
      });
    }
  }

  public triggerEmote(emote: EmoteId | null): void {
    if (!emote) {
      this.localEmote = null;
      this.localEmoteUntil = 0;
      return;
    }
    const def = EMOTE_DEFS.find((d) => d.id === emote);
    this.localEmote = emote;
    this.localEmoteStart = performance.now();
    this.localEmoteUntil = Date.now() + (def?.durationMs ?? 3500);
  }

  private applyEmotePose(rig: AvatarRig, emote: EmoteId, t: number, baseYaw: number): void {
    switch (emote) {
      case 'wave':
        rig.rightArm.rotation.set(-2.55, 0, Math.sin(t * 10) * 0.38 - 0.15);
        rig.headGroup.rotation.z = Math.sin(t * 4) * 0.1;
        break;
      case 'dance':
        rig.leftArm.rotation.set(-1.35 + Math.sin(t * 9) * 0.65, 0, -0.35);
        rig.rightArm.rotation.set(-1.35 - Math.sin(t * 9) * 0.65, 0, 0.35);
        rig.leftLeg.rotation.x = Math.sin(t * 9) * 0.45;
        rig.rightLeg.rotation.x = -Math.sin(t * 9) * 0.45;
        rig.root.position.y += Math.abs(Math.sin(t * 9)) * 0.22;
        rig.root.rotation.y = baseYaw + Math.sin(t * 4.5) * 0.32;
        break;
      case 'cheer':
        rig.leftArm.rotation.set(-2.8, 0, -0.25);
        rig.rightArm.rotation.set(-2.8, 0, 0.25);
        rig.root.position.y += Math.abs(Math.sin(t * 7.5)) * 0.42;
        break;
      case 'clap':
        rig.leftArm.rotation.set(-1.45, -0.5 + Math.abs(Math.sin(t * 12)) * 0.45, 0);
        rig.rightArm.rotation.set(-1.45, 0.5 - Math.abs(Math.sin(t * 12)) * 0.45, 0);
        break;
      case 'bow':
        rig.root.rotation.x = 0.52;
        rig.headGroup.rotation.x = 0.35;
        rig.rightArm.rotation.set(-0.5, 0, 0.25);
        break;
      case 'sit':
        rig.root.position.y -= 0.42;
        rig.leftLeg.rotation.x = -1.45;
        rig.rightLeg.rotation.x = -1.45;
        rig.leftArm.rotation.x = -0.35;
        rig.rightArm.rotation.x = -0.35;
        break;
      case 'spin':
        rig.leftArm.rotation.set(0, 0, -1.25);
        rig.rightArm.rotation.set(0, 0, 1.25);
        rig.root.rotation.y = baseYaw + t * 8.5;
        break;
      case 'sleep':
        rig.root.rotation.x = -1.48;
        rig.root.position.y += 0.22;
        rig.leftArm.rotation.set(0, 0, -0.1);
        rig.rightArm.rotation.set(0, 0, 0.1);
        break;
    }
  }

  private updateRemoteActors(dt: number): void {
    const nowMs = Date.now();
    for (const actor of this.remoteActors.values()) {
      const r = actor.rig.root;
      r.position.x = THREE.MathUtils.damp(r.position.x, actor.targetPos.x, 14, dt);
      r.position.y = THREE.MathUtils.damp(r.position.y, actor.targetPos.y, 14, dt);
      r.position.z = THREE.MathUtils.damp(r.position.z, actor.targetPos.z, 14, dt);
      actor.currentYaw = dampAngle(actor.currentYaw, actor.targetYaw, 14, dt);
      r.rotation.set(0, actor.currentYaw + Math.PI, 0);
      actor.rig.headGroup.rotation.set(0, 0, 0);
      actor.blend = THREE.MathUtils.damp(actor.blend, actor.walking ? 1 : 0, 8.5, dt);
      actor.phase += dt * (2.0 + actor.blend * 5.2);
      const legSwing = Math.sin(actor.phase) * 0.52 * actor.blend;
      const armSwing = Math.sin(actor.phase) * 0.42 * actor.blend;
      actor.rig.leftLeg.rotation.set(legSwing, 0, 0);
      actor.rig.rightLeg.rotation.set(-legSwing, 0, 0);
      actor.rig.leftArm.rotation.set(-armSwing, 0, 0);
      const mineTarget = actor.mining ? -Math.sin(performance.now() * 0.018) * 1.0 : 0;
      actor.rig.rightArm.rotation.set(
        THREE.MathUtils.damp(actor.rig.rightArm.rotation.x, mineTarget + armSwing, 14, dt),
        0,
        0,
      );
      if (actor.emote) {
        const def = EMOTE_DEFS.find((d) => d.id === actor.emote);
        const ageMs = actor.emoteAt ? nowMs - actor.emoteAt : 0;
        if (ageMs < (def?.durationMs ?? 4000)) {
          this.applyEmotePose(actor.rig, actor.emote, ageMs * 0.001, actor.currentYaw + Math.PI);
        }
      }
    }
  }

  private updateSnowballs(dt: number): void {
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const sb = this.snowballs[i];
      sb.life -= dt;
      sb.vel.y -= 18 * dt;
      sb.mesh.position.addScaledVector(sb.vel, dt);

      const bx = Math.floor(sb.mesh.position.x + 0.5);
      const by = Math.floor(sb.mesh.position.y + 0.5);
      const bz = Math.floor(sb.mesh.position.z + 0.5);
      let hit = sb.life <= 0 || this.isBlockCurrentlySolid(bx, by, bz);
      let hitTargetId: string | null = null;

      if (!hit) {
        for (const [actorId, actor] of this.remoteActors.entries()) {
          const dx = sb.mesh.position.x - actor.targetPos.x;
          const dy = sb.mesh.position.y - (actor.targetPos.y + 1.0);
          const dz = sb.mesh.position.z - actor.targetPos.z;
          if (Math.hypot(dx, dz) < 0.72 && Math.abs(dy) < 1.05) {
            hit = true;
            hitTargetId = actorId;
            break;
          }
        }
      }

      if (hit) {
        if (hitTargetId) {
          this.callbacks.onSnowballHitPlayer?.(hitTargetId);
        }
        if (sb.isFirework) {
          this.spawnFireworkShow(sb.mesh.position.x, sb.mesh.position.y, sb.mesh.position.z, false);
        } else {
          this.spawnShatterBurst(sb.mesh.position.x, sb.mesh.position.y, sb.mesh.position.z, sb.tint || '#ffffff', 10);
        }
        this.callbacks.onPlaySfx('break');
        this.scene.remove(sb.mesh);
        this.snowballs.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.y += dt * 3;
      p.mesh.scale.setScalar(Math.max(0.05, p.life));
    }
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(cb, 80);
        }
      };
      this.rafId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.updateFrame(dt);
      this.updateRemoteActors(dt);
      this.updateAnimals(dt);
      this.updateGiftChests(dt);
      this.updateFireworkRockets(dt);
      this.updateSnowballs(dt);
      this.updateParticles(dt);
      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) afterDraw(tick);
      else this.rafId = requestAnimationFrame(tick);
    };
    tick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    for (const entry of this.chunkMeshes.values()) this.disposeChunkEntry(entry);
    this.chunkMeshes.clear();
    for (const actor of this.remoteActors.values()) actor.rig.dispose();
    this.remoteActors.clear();
    for (const sb of this.snowballs) this.scene.remove(sb.mesh);
    this.snowballs = [];
    for (const r of this.fireworkRockets) {
      this.scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.fireworkRockets = [];
    for (const c of this.giftChests) this.disposeGiftChest(c);
    this.giftChests = [];
    for (const a of this.animals) {
      this.scene.remove(a.group);
      a.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    this.animals = [];
    this.snowballGeo.dispose();
    this.snowballMat.dispose();
    this.frostBallMat.dispose();
    this.magicBallMat.dispose();
    this.fireworkBallMat.dispose();
    this.starBallMat.dispose();
    this.snowPoints.geometry.dispose();
    (this.snowPoints.material as THREE.Material).dispose();
    for (const d of this.handArmDisposables) d.dispose();
    this.localRig?.dispose();
    this.particleGeo.dispose();
    this.cloudInst.geometry.dispose();
    (this.cloudInst.material as THREE.Material).dispose();
    disposeBlockMaterials();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
