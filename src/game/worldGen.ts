import type { BlockType } from '../shared/types';
import { ZONES } from '../shared/types';

export const CHUNK_SIZE = 16;
export const WORLD_MAX_Y = 36;

export function blockKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function parseBlockKey(key: string): [number, number, number] {
  const [x, y, z] = key.split(',');
  return [Number(x), Number(y), Number(z)];
}

/** Deterministic integer hash in [0, 1) for infinite world generation across all players */
function hash2(x: number, z: number, seed = 42): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Smooth 2D value noise in [0, 1] */
function valueNoise2D(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = fade(x - xi);
  const zf = fade(z - zi);

  const n00 = hash2(xi, zi, seed);
  const n10 = hash2(xi + 1, zi, seed);
  const n01 = hash2(xi, zi + 1, seed);
  const n11 = hash2(xi + 1, zi + 1, seed);

  const nx0 = n00 + (n10 - n00) * xf;
  const nx1 = n01 + (n11 - n01) * xf;
  return nx0 + (nx1 - nx0) * zf;
}

function fbm2D(x: number, z: number, seed: number, octaves = 3): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, z * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

/** Returns well-spaced landmark coordinates for each of the 10 named biomes in the infinite world */
export function getBiomeLandmarkCoords(zoneId: number): { x: number; z: number } {
  const safeId = Math.max(0, Math.min(ZONES.length - 1, zoneId));
  // Spaced naturally across the infinite world so players can walk seamlessly between them OR teleport
  const spots: Array<{ x: number; z: number }> = [
    { x: 0, z: 0 },       // 0 Yashil O'tloq (Origin Village Plains)
    { x: 88, z: -48 },    // 1 Qorli Tog'lar (Snowy Peaks)
    { x: -92, z: -40 },   // 2 Sahro Oasis (Desert Oasis)
    { x: 112, z: 68 },    // 3 Chuqur G'or (Dripstone Cave)
    { x: -72, z: 76 },    // 4 Asal va Qayin (Birch & Bee Grove)
    { x: -136, z: -116 }, // 5 Vulqon Vodiy (Volcanic Basalt)
    { x: 16, z: 120 },    // 6 Tropik Jungli (Jungle Vines)
    { x: 148, z: 14 },    // 7 Okean Sohili (Coral Ocean)
    { x: -144, z: 32 },   // 8 Kristall Kon (Crystal Mine)
    { x: 44, z: -124 },   // 9 Osmon Orollari (Sky Islands)
  ];
  return spots[safeId];
}

/** Smooth organic biome mapping anywhere in the infinite world (-∞ .. +∞) */
export function getZoneAtWorld(x: number, z: number): number {
  // Near any of the 10 signature landmark centers, guarantee that exact biome!
  let closestId = -1;
  let closestDist = 42;
  for (let i = 0; i < ZONES.length; i++) {
    const lm = getBiomeLandmarkCoords(i);
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < closestDist) {
      closestDist = d;
      closestId = i;
    }
  }
  if (closestId !== -1) return closestId;

  // Far out across the infinite world, blend seamlessly via temperature & moisture noise!
  const temp = fbm2D(x * 0.0085, z * 0.0085, 101, 2);
  const moist = fbm2D(x * 0.0085, z * 0.0085, 209, 2);
  const weird = fbm2D(x * 0.011, z * 0.011, 317, 2);

  if (weird > 0.77) return 9; // Sky Islands
  if (weird < 0.21) return temp > 0.52 ? 5 : 8; // Volcanic or Crystal Mine
  if (moist > 0.72) return temp > 0.45 ? 7 : 1; // Ocean or Snowy Peaks
  if (temp < 0.3) return 1; // Snowy Peaks
  if (temp > 0.72) return moist < 0.42 ? 2 : 6; // Desert or Jungle
  if (moist < 0.33) return 3; // Dripstone / Badlands
  if (moist > 0.54) return 4; // Birch & Bee Grove
  return 0; // Yashil O'tloq (Green Plains)
}

/** Natural Minecraft rolling height anywhere on the infinite plane */
function sampleGroundHeight(wx: number, wz: number, biomeId: number): number {
  const base = fbm2D(wx * 0.022, wz * 0.022, 17, 3);
  const detail = fbm2D(wx * 0.08, wz * 0.08, 73, 2);
  const ridge = Math.abs(fbm2D(wx * 0.015, wz * 0.015, 151, 2) - 0.5) * 2;

  let h = 6 + base * 6 + detail * 2;

  if (biomeId === 0) {
    // Cozy winter snow castle arena around (0, 0) transitioning into rolling snowy plains
    h = 6 + base * 3.5 + detail * 1.1;
    const d0 = Math.hypot(wx, wz);
    if (d0 < 18) {
      const t = Math.max(0, Math.min(1, (d0 - 11) / 7));
      h = 7 * (1 - t) + h * t;
    }
  } else if (biomeId === 1) {
    // Tall snowy mountains!
    h = 8 + base * 10 + ridge * 7 + detail * 2;
  } else if (biomeId === 2) {
    // Desert rolling dunes
    h = 6 + base * 4.5 + Math.sin(wx * 0.09 + wz * 0.04) * 1.4;
  } else if (biomeId === 3) {
    // Dramatic dripstone stony highland
    h = 7 + base * 4.5 + detail * 2.5;
  } else if (biomeId === 4) {
    // Gentle birch hills
    h = 6 + base * 5 + detail * 1.5;
  } else if (biomeId === 5) {
    // Volcanic caldera & ridges
    h = 7 + base * 7 + ridge * 5;
  } else if (biomeId === 6) {
    // Lush jungle terrain
    h = 6 + base * 6 + detail * 2.2;
  } else if (biomeId === 7) {
    // Ocean bed dropping gently below sea level y = 6
    const dSea = Math.hypot(wx - 148, wz - 14);
    if (dSea < 26) h = 3 + detail * 2;
    else h = 4 + base * 3.5;
  } else if (biomeId === 8) {
    // Crystal canyon
    h = 6 + base * 6 + detail * 2;
  } else if (biomeId === 9) {
    // Solid ground beneath floating Sky Islands
    h = 6 + base * 3.5 + detail * 1.2;
  }

  return Math.max(3, Math.min(25, Math.round(h)));
}

const SEA_LEVEL = 6;

export interface ChunkData {
  cx: number;
  cz: number;
  blocks: Uint8Array;
  palette: BlockType[];
  paletteIndex: Map<BlockType, number>;
}

const STRIDE_Y = WORLD_MAX_Y; // 36
const STRIDE_Z = CHUNK_SIZE; // 16

function localIdx(lx: number, y: number, lz: number): number {
  return (lx * STRIDE_Z + lz) * STRIDE_Y + y;
}

function setInChunk(chunk: ChunkData, lx: number, y: number, lz: number, type: BlockType): void {
  if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_MAX_Y) return;
  let id = chunk.paletteIndex.get(type);
  if (id === undefined) {
    id = chunk.palette.length;
    chunk.palette.push(type);
    chunk.paletteIndex.set(type, id);
  }
  chunk.blocks[localIdx(lx, y, lz)] = id;
}

function getInChunk(chunk: ChunkData, lx: number, y: number, lz: number): BlockType | undefined {
  if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_MAX_Y) return undefined;
  const id = chunk.blocks[localIdx(lx, y, lz)];
  if (id === 0) return undefined;
  return chunk.palette[id];
}

function placeStructureBlock(
  chunk: ChunkData,
  baseX: number,
  baseZ: number,
  wx: number,
  wy: number,
  wz: number,
  type: BlockType,
  overwrite = true,
): void {
  const lx = wx - baseX;
  const lz = wz - baseZ;
  if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || wy < 0 || wy >= WORLD_MAX_Y) return;
  if (!overwrite && chunk.blocks[localIdx(lx, wy, lz)] !== 0) return;
  setInChunk(chunk, lx, wy, lz, type);
}

function placeTree(
  chunk: ChunkData,
  baseX: number,
  baseZ: number,
  wx: number,
  baseY: number,
  wz: number,
  logType: BlockType,
  height: number,
  withVines = false,
  withBeeNest = false,
): void {
  for (let i = 1; i <= height; i++) {
    placeStructureBlock(chunk, baseX, baseZ, wx, baseY + i, wz, logType, true);
  }
  const topY = baseY + height;
  for (let dy = -2; dy <= 1; dy++) {
    const r = dy === 1 ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy === -2) continue;
        if (dx === 0 && dz === 0 && dy < 0) continue;
        placeStructureBlock(chunk, baseX, baseZ, wx + dx, topY + dy, wz + dz, 'leaves', false);
      }
    }
  }
  if (withVines) {
    const vineDirs = [
      [2, 0], [-2, 0], [0, 2], [0, -2],
    ];
    for (const [vx, vz] of vineDirs) {
      for (let vy = topY - 2; vy >= baseY + 1; vy--) {
        placeStructureBlock(chunk, baseX, baseZ, wx + vx, vy, wz + vz, 'vine', false);
      }
    }
  }
  if (withBeeNest) {
    placeStructureBlock(chunk, baseX, baseZ, wx + 1, topY - 2, wz, 'bee_nest', true);
  }
}

function placeSnowCastle(chunk: ChunkData, baseX: number, baseZ: number, cx0: number, by: number, cz0: number): void {
  // Clears interior air safely within this chunk
  const clearBlock = (wx: number, wy: number, wz: number) => {
    const lx = wx - baseX;
    const lz = wz - baseZ;
    if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE && wy >= 0 && wy < WORLD_MAX_Y) {
      chunk.blocks[localIdx(lx, wy, lz)] = 0;
    }
  };

  // Grand Snow Castle footprint: x in [cx0 - 8 .. cx0 + 8], z in [cz0 - 6 .. cz0 + 6]
  for (let dx = -8; dx <= 8; dx++) {
    for (let dz = -6; dz <= 6; dz++) {
      const wx = cx0 + dx;
      const wz = cz0 + dz;
      // Snow brick courtyard floor with sparkling ice cross path
      const isIcePath = Math.abs(dx) <= 1 || Math.abs(dz) <= 1;
      placeStructureBlock(chunk, baseX, baseZ, wx, by, wz, isIcePath ? 'ice' : 'snow_brick', true);

      const onOuterX = Math.abs(dx) === 8;
      const onOuterZ = Math.abs(dz) === 6;
      const isWall = onOuterX || onOuterZ;
      const isCorner = Math.abs(dx) >= 6 && Math.abs(dz) >= 4;
      const isGate = dz === 6 && Math.abs(dx) <= 2;

      if (isCorner) {
        // 4 tall ice & snow-brick castle watchtowers
        const towerWall = Math.abs(dx) === 6 || Math.abs(dx) === 8 || Math.abs(dz) === 4 || Math.abs(dz) === 6;
        if (towerWall) {
          for (let h = 1; h <= 7; h++) {
            const isWin = h === 4 && (Math.abs(dx) === 7 || Math.abs(dz) === 5);
            const mat: BlockType = isWin ? 'glass' : (h === 7 ? 'ice' : 'snow_brick');
            placeStructureBlock(chunk, baseX, baseZ, wx, by + h, wz, mat, true);
          }
          // Glowing corner crest lantern
          if ((Math.abs(dx) === 6 || Math.abs(dx) === 8) && (Math.abs(dz) === 4 || Math.abs(dz) === 6)) {
            placeStructureBlock(chunk, baseX, baseZ, wx, by + 8, wz, 'lichen', true);
          }
        } else {
          for (let h = 1; h <= 6; h++) clearBlock(wx, by + h, wz);
        }
        continue;
      }

      if (isWall) {
        if (isGate) {
          // Wide open front arch facing the snowball courtyard at (0, 0)
          for (let h = 1; h <= 4; h++) clearBlock(wx, by + h, wz);
          placeStructureBlock(chunk, baseX, baseZ, wx, by + 5, wz, 'ice', true);
          if (Math.abs(dx) === 2) {
            placeStructureBlock(chunk, baseX, baseZ, wx, by + 6, wz, 'lichen', true);
          }
          continue;
        }
        for (let h = 1; h <= 4; h++) {
          const isWin = h === 3 && ((onOuterX && Math.abs(dz) % 3 === 0) || (onOuterZ && Math.abs(dx) % 4 === 0));
          placeStructureBlock(chunk, baseX, baseZ, wx, by + h, wz, isWin ? 'glass' : 'snow_brick', true);
        }
        // Classic castellated snow battlements
        if ((dx + dz) % 2 === 0) {
          placeStructureBlock(chunk, baseX, baseZ, wx, by + 5, wz, 'snow_brick', true);
        }
      } else {
        // Keep interior airy and open for cozy gatherings & snowball fights
        for (let h = 1; h <= 6; h++) clearBlock(wx, by + h, wz);
      }
    }
  }

  // Sparkling central crystal fountain / snow pillar inside the castle
  for (let h = 1; h <= 2; h++) {
    placeStructureBlock(chunk, baseX, baseZ, cx0, by + h, cz0, 'ice', true);
  }
  placeStructureBlock(chunk, baseX, baseZ, cx0, by + 3, cz0, 'lichen', true);

  // Welcome glowing path lamps leading out to spawn courtyard at (0, 0)
  for (const lx of [-3, 3]) {
    placeStructureBlock(chunk, baseX, baseZ, cx0 + lx, by + 1, cz0 + 8, 'snow_brick', true);
    placeStructureBlock(chunk, baseX, baseZ, cx0 + lx, by + 2, cz0 + 8, 'lichen', true);
    placeStructureBlock(chunk, baseX, baseZ, cx0 + lx, by + 1, cz0 + 13, 'snow_brick', true);
    placeStructureBlock(chunk, baseX, baseZ, cx0 + lx, by + 2, cz0 + 13, 'lichen', true);
  }
}

/** Manages infinite deterministic voxel chunks + multiplayer block edits overlay */
export class InfiniteWorld {
  private chunks = new Map<string, ChunkData>();
  private edits = new Map<string, BlockType | null>();
  private maxCachedChunks = 240;

  public clearEdits(): void {
    this.edits.clear();
  }

  public setEdit(x: number, y: number, z: number, type: BlockType | null): void {
    this.edits.set(blockKey(Math.round(x), Math.round(y), Math.round(z)), type);
  }

  public getEdit(x: number, y: number, z: number): BlockType | null | undefined {
    return this.edits.get(blockKey(x, y, z));
  }

  public getChunk(cx: number, cz: number): ChunkData {
    const key = chunkKey(cx, cz);
    const cached = this.chunks.get(key);
    if (cached) return cached;

    const chunk = this.generateChunk(cx, cz);
    this.chunks.set(key, chunk);

    // Light LRU eviction far behind the player to keep RAM low across endless travel
    if (this.chunks.size > this.maxCachedChunks) {
      const oldest = this.chunks.keys().next().value;
      if (oldest) this.chunks.delete(oldest);
    }
    return chunk;
  }

  public getBlock(wx: number, wy: number, wz: number): BlockType | undefined {
    if (wy < 0 || wy >= WORLD_MAX_Y) return undefined;
    const edited = this.edits.get(blockKey(wx, wy, wz));
    if (edited !== undefined) return edited === null ? undefined : edited;

    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const lx = wx - cx * CHUNK_SIZE;
    const lz = wz - cz * CHUNK_SIZE;
    return getInChunk(this.getChunk(cx, cz), lx, wy, lz);
  }

  /** Fast surface lookup straight from noise/chunk data so spawns & revives are always safe */
  public getSurfaceY(wx: number, wz: number, solidCheck?: (b: BlockType) => boolean): number {
    const ix = Math.round(wx);
    const iz = Math.round(wz);
    for (let y = WORLD_MAX_Y - 1; y >= 0; y--) {
      const b = this.getBlock(ix, y, iz);
      if (!b) continue;
      if (b === 'water' || b === 'rose' || b === 'dandelion' || b === 'vine') continue;
      if (!solidCheck || solidCheck(b)) {
        return y + 0.5;
      }
    }
    return sampleGroundHeight(ix, iz, getZoneAtWorld(ix, iz)) + 0.5;
  }

  private generateChunk(cx: number, cz: number): ChunkData {
    const palette: BlockType[] = ['grass']; // index 0 reserved as air!
    const paletteIndex = new Map<BlockType, number>();
    const chunk: ChunkData = {
      cx,
      cz,
      blocks: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_MAX_Y),
      palette,
      paletteIndex,
    };

    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    // 1) Solid continuous terrain columns with ZERO gaps/holes anywhere!
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const biomeId = getZoneAtWorld(wx, wz);
        const h = sampleGroundHeight(wx, wz, biomeId);
        const r = hash2(wx, wz, 55);

        let topBlock: BlockType = 'grass';
        let subBlock: BlockType = 'dirt';
        let coreBlock: BlockType = 'stone';

        switch (biomeId) {
          case 0: // Qishki Qor Arena (Snow Castle Winter Spawn!)
            topBlock = h < SEA_LEVEL ? 'ice' : (r > 0.92 ? 'snow_brick' : (r > 0.86 ? 'ice' : 'snow'));
            subBlock = 'snow_brick';
            coreBlock = 'stone';
            break;
          case 1: // Qorli Tog'lar
            topBlock = h <= SEA_LEVEL ? 'ice' : 'snow';
            subBlock = h > 11 ? 'stone' : 'dirt';
            coreBlock = 'stone';
            break;
          case 2: // Sahro Oasis
            topBlock = 'sand';
            subBlock = 'sandstone';
            coreBlock = 'stone';
            break;
          case 3: // Chuqur G'or highland
            topBlock = r > 0.9 ? 'lapis_ore' : (r > 0.84 ? 'lichen' : (r > 0.72 ? 'cobblestone' : 'deepslate'));
            subBlock = 'deepslate';
            coreBlock = 'deepslate';
            break;
          case 4: // Asal va Qayin
            topBlock = r > 0.9 ? 'gravel' : 'grass';
            subBlock = 'dirt';
            coreBlock = 'stone';
            break;
          case 5: // Vulqon Vodiy
            topBlock = h <= SEA_LEVEL + 1 && r > 0.45 ? 'magma' : (r > 0.72 ? 'obsidian' : (r > 0.62 ? 'redstone_ore' : 'basalt'));
            subBlock = 'basalt';
            coreBlock = 'basalt';
            break;
          case 6: // Tropik Jungli
            topBlock = r > 0.95 ? 'melon' : 'grass';
            subBlock = 'dirt';
            coreBlock = 'stone';
            break;
          case 7: // Okean Sohili
            topBlock = h < SEA_LEVEL ? (r > 0.7 ? 'prismarine' : 'sand') : 'sand';
            subBlock = 'sandstone';
            coreBlock = 'stone';
            break;
          case 8: // Kristall Kon
            if (r > 0.92) topBlock = 'diamond_ore';
            else if (r > 0.84) topBlock = 'amethyst';
            else if (r > 0.76) topBlock = 'emerald_ore';
            else if (r > 0.70) topBlock = 'gold_ore';
            else topBlock = 'deepslate';
            subBlock = 'deepslate';
            coreBlock = 'deepslate';
            break;
          case 9: // Osmon Orollari solid floor
            topBlock = r > 0.88 ? 'prismarine' : (r > 0.78 ? 'snow' : 'grass');
            subBlock = 'dirt';
            coreBlock = 'stone';
            break;
        }

        // Fill solid bedrock -> ores -> stone -> sub -> top (ZERO holes!)
        setInChunk(chunk, lx, 0, lz, 'bedrock');
        for (let y = 1; y <= h; y++) {
          let b: BlockType;
          if (y === h) {
            b = topBlock;
          } else if (y >= h - 2) {
            b = subBlock;
          } else {
            const ore = hash2(wx * 3 + y, wz * 3 - y, 91);
            if (y <= 4 && ore > 0.93) b = 'diamond_ore';
            else if (y <= 6 && ore > 0.91) b = 'emerald_ore';
            else if (ore > 0.935) b = 'gold_ore';
            else if (ore > 0.895) b = 'iron_ore';
            else if (ore > 0.86) b = 'coal_ore';
            else if (ore > 0.835) b = 'copper_ore';
            else if (ore > 0.815) b = 'lapis_ore';
            else b = coreBlock;
          }
          setInChunk(chunk, lx, y, lz, b);
        }

        // Natural water / frozen winter ice filling lakes & ocean flush up to SEA_LEVEL!
        if (h < SEA_LEVEL && biomeId !== 5) {
          for (let y = h + 1; y <= SEA_LEVEL; y++) {
            setInChunk(chunk, lx, y, lz, biomeId === 0 || biomeId === 1 ? 'ice' : 'water');
          }
        }

        // Surface flowers, cacti & dripstone (only on dry land)
        if (h >= SEA_LEVEL) {
          if ((biomeId === 0 || biomeId === 4) && r > 0.945) {
            setInChunk(chunk, lx, h + 1, lz, r > 0.972 ? 'rose' : 'dandelion');
          } else if (biomeId === 2 && r > 0.982) {
            setInChunk(chunk, lx, h + 1, lz, 'cactus');
            setInChunk(chunk, lx, h + 2, lz, 'cactus');
            setInChunk(chunk, lx, h + 3, lz, 'cactus');
          } else if (biomeId === 3 && r > 0.96) {
            setInChunk(chunk, lx, h + 1, lz, 'dripstone');
            if (r > 0.98) setInChunk(chunk, lx, h + 2, lz, 'dripstone');
          }
        }
      }
    }

    // 2) Trees & organic biome decorations (checking a 3-block border so canopies cross chunk edges seamlessly!)
    for (let wx = baseX - 3; wx < baseX + CHUNK_SIZE + 3; wx++) {
      for (let wz = baseZ - 3; wz < baseZ + CHUNK_SIZE + 3; wz++) {
        // Skip inside the snow castle & front snowball courtyard
        if (Math.hypot(wx, wz) < 11 || (wx >= -11 && wx <= 11 && wz >= -20 && wz <= 2)) continue;
        const treeRoll = hash2(wx, wz, 333);
        if (treeRoll < 0.984) continue;
        const biomeId = getZoneAtWorld(wx, wz);
        const h = sampleGroundHeight(wx, wz, biomeId);
        if (h < SEA_LEVEL) continue;

        if (biomeId === 0) {
          placeTree(chunk, baseX, baseZ, wx, h, wz, 'spruce_log', 5 + Math.floor(hash2(wx, wz, 11) * 3));
        } else if (biomeId === 1) {
          placeTree(chunk, baseX, baseZ, wx, h, wz, 'spruce_log', 5 + Math.floor(hash2(wx, wz, 12) * 3));
        } else if (biomeId === 4) {
          placeTree(chunk, baseX, baseZ, wx, h, wz, 'birch_log', 5 + Math.floor(hash2(wx, wz, 13) * 2), false, treeRoll > 0.992);
        } else if (biomeId === 6) {
          placeTree(chunk, baseX, baseZ, wx, h, wz, 'jungle_log', 7 + Math.floor(hash2(wx, wz, 14) * 4), true);
        } else if (biomeId === 9 && treeRoll > 0.992) {
          placeTree(chunk, baseX, baseZ, wx, h, wz, 'oak_log', 4);
        }
      }
    }

    // 3) Signature Landmarks at the iconic biome coordinates
    // Grand Snow Castle ("Qor qasr") overlooking the snowball courtyard at (0, 0)
    const castleX = 0;
    const castleZ = -11;
    if (baseX <= castleX + 10 && baseX + CHUNK_SIZE >= castleX - 10 && baseZ <= castleZ + 15 && baseZ + CHUNK_SIZE >= castleZ - 8) {
      const cy = 7;
      placeSnowCastle(chunk, baseX, baseZ, castleX, cy, castleZ);
    }

    // Desert Sandstone Pyramid near Sahro Oasis (-92, -40)
    const pX = -96;
    const pZ = -44;
    if (baseX <= pX + 10 && baseX + CHUNK_SIZE >= pX - 2 && baseZ <= pZ + 10 && baseZ + CHUNK_SIZE >= pZ - 2) {
      const py = sampleGroundHeight(pX + 4, pZ + 4, 2);
      for (let lvl = 0; lvl < 5; lvl++) {
        for (let dx = lvl; dx <= 8 - lvl; dx++) {
          for (let dz = lvl; dz <= 8 - lvl; dz++) {
            placeStructureBlock(chunk, baseX, baseZ, pX + dx, py + lvl, pZ + dz, 'sandstone', true);
          }
        }
      }
      placeStructureBlock(chunk, baseX, baseZ, pX + 4, py + 5, pZ + 4, 'gold_ore', true);
    }

    // Floating Sky Islands hovering above Osmon Orollari (44, -124)
    const sX = 44;
    const sZ = -124;
    if (baseX <= sX + 16 && baseX + CHUNK_SIZE >= sX - 16 && baseZ <= sZ + 16 && baseZ + CHUNK_SIZE >= sZ - 16) {
      const sy = sampleGroundHeight(sX, sZ, 9);
      const islands: Array<[number, number, number, number, BlockType]> = [
        [0, sy + 8, 0, 5, 'grass'],
        [-9, sy + 11, -7, 4, 'brick'],
        [10, sy + 12, -6, 4, 'glass'],
        [-8, sy + 14, 9, 4, 'gold_ore'],
        [9, sy + 15, 8, 4, 'planks'],
      ];
      for (const [dx0, iy, dz0, rad, topB] of islands) {
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dz = -rad; dz <= rad; dz++) {
            if (Math.hypot(dx, dz) <= rad) {
              placeStructureBlock(chunk, baseX, baseZ, sX + dx0 + dx, iy, sZ + dz0 + dz, topB, true);
              if (Math.hypot(dx, dz) <= rad - 1) {
                placeStructureBlock(chunk, baseX, baseZ, sX + dx0 + dx, iy - 1, sZ + dz0 + dz, 'cobblestone', true);
              }
            }
          }
        }
      }
      // Climbable brick + vine tower straight from the ground to the central island!
      for (let y = sy; y <= sy + 16; y++) {
        placeStructureBlock(chunk, baseX, baseZ, sX, y, sZ, 'brick', true);
        placeStructureBlock(chunk, baseX, baseZ, sX + 1, y, sZ, 'vine', true);
      }
    }

    // Crystal Spires near Kristall Kon (-144, 32)
    const cX = -144;
    const cZ = 32;
    if (baseX <= cX + 12 && baseX + CHUNK_SIZE >= cX - 12 && baseZ <= cZ + 12 && baseZ + CHUNK_SIZE >= cZ - 12) {
      const cy = sampleGroundHeight(cX, cZ, 8);
      const pillars: Array<[number, number, BlockType, number]> = [
        [-6, -6, 'amethyst', 8],
        [6, -5, 'diamond_ore', 7],
        [-5, 7, 'emerald_ore', 6],
        [7, 6, 'lapis_ore', 9],
      ];
      for (const [px, pz, mat, ph] of pillars) {
        for (let y = cy; y <= cy + ph; y++) {
          placeStructureBlock(chunk, baseX, baseZ, cX + px, y, cZ + pz, mat, true);
        }
      }
    }

    return chunk;
  }
}
