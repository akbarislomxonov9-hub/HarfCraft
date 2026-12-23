import * as THREE from 'three';
import type { BlockType } from '../shared/types';
import { BLOCK_CATALOG } from '../shared/types';

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function makeCanvas(size = 16): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shade(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r + delta)},${clamp(g + delta)},${clamp(b + delta)})`;
}

function fillNoisy(ctx: CanvasRenderingContext2D, base: string, spread: number, seed: number): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = (hash2d(x, y, seed) - 0.5) * 2 * spread;
      ctx.fillStyle = shade(base, n);
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawOreSpecks(ctx: CanvasRenderingContext2D, base: string, oreColor: string, seed: number, glow = false): void {
  fillNoisy(ctx, base, 14, seed);
  // Crisp Minecraft-style ore clusters
  const spots: Array<[number, number, number, number]> = [
    [2, 3, 3, 2], [9, 2, 2, 3], [5, 7, 3, 2], [11, 8, 2, 2], [3, 12, 3, 2], [9, 12, 2, 2],
  ];
  for (let i = 0; i < spots.length; i++) {
    const [cx, cy, w, h] = spots[i];
    const ox = Math.min(13, Math.max(1, cx + (hash2d(i, 1, seed) > 0.5 ? 1 : 0)));
    const oy = Math.min(13, Math.max(1, cy));
    ctx.fillStyle = shade(oreColor, -34);
    ctx.fillRect(ox, oy, w, h);
    ctx.fillStyle = oreColor;
    ctx.fillRect(ox, oy, Math.max(1, w - 1), Math.max(1, h - 1));
    ctx.fillStyle = glow ? '#ffffff' : shade(oreColor, 46);
    ctx.fillRect(ox, oy, 1, 1);
  }
}

function drawGrassTop(seed: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16);
  fillNoisy(ctx, '#68b642', 18, seed);
  for (let i = 0; i < 24; i++) {
    const x = Math.floor(hash2d(i, 3, seed) * 16);
    const y = Math.floor(hash2d(i, 7, seed) * 16);
    ctx.fillStyle = i % 2 === 0 ? '#7fd152' : '#4f9931';
    ctx.fillRect(x, y, 1, 2);
  }
  return canvas;
}

function drawGrassSide(seed: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16);
  // Dirt body underneath
  fillNoisy(ctx, '#8b5e3c', 18, seed + 5);
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(hash2d(i, 2, seed) * 15);
    const y = 5 + Math.floor(hash2d(i, 5, seed) * 10);
    ctx.fillStyle = i % 3 === 0 ? '#a1734d' : '#694429';
    ctx.fillRect(x, y, 2, 1);
  }
  // Iconic jagged Minecraft green grass overhang!
  const fringe = [3, 4, 3, 5, 4, 3, 4, 5, 3, 3, 4, 5, 3, 4, 3, 4];
  for (let x = 0; x < 16; x++) {
    const h = fringe[x];
    // Dark shadow lip right under grass edge
    ctx.fillStyle = 'rgba(35, 22, 10, 0.35)';
    ctx.fillRect(x, h, 1, 1);
    for (let y = 0; y < h; y++) {
      const n = (hash2d(x, y, seed + 99) - 0.5) * 20;
      ctx.fillStyle = y === h - 1 ? shade('#58a336', n) : shade('#6ebd46', n);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

function drawLogTop(outer: string, inner: string, ring: string, seed: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16);
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, 16, 16);
  fillNoisy(ctx, outer, 10, seed);
  ctx.fillStyle = inner;
  ctx.fillRect(2, 2, 12, 12);
  ctx.strokeStyle = ring;
  ctx.lineWidth = 1;
  ctx.strokeRect(3.5, 3.5, 9, 9);
  ctx.strokeRect(5.5, 5.5, 5, 5);
  ctx.fillStyle = shade(ring, -18);
  ctx.fillRect(7, 7, 2, 2);
  return canvas;
}

function drawBlockCanvas(type: BlockType): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16);
  const seed = type.split('').reduce((a, c) => a + c.charCodeAt(0) * 17, 13);

  switch (type) {
    case 'grass':
      return drawGrassSide(seed);
    case 'dirt':
      fillNoisy(ctx, '#8b5e3c', 20, seed);
      for (let i = 0; i < 16; i++) {
        const x = Math.floor(hash2d(i, 2, seed) * 15);
        const y = Math.floor(hash2d(i, 5, seed) * 15);
        ctx.fillStyle = i % 4 === 0 ? '#b28257' : (i % 3 === 0 ? '#5c3b22' : '#734b2e');
        ctx.fillRect(x, y, i % 3 === 0 ? 2 : 1, 1);
      }
      // Subtle pebble speckles for realistic Minecraft soil depth
      ctx.fillStyle = '#9e978f';
      ctx.fillRect(3, 11, 1, 1);
      ctx.fillRect(12, 4, 1, 1);
      ctx.fillRect(8, 13, 1, 1);
      break;
    case 'stone':
      fillNoisy(ctx, '#858c94', 16, seed);
      for (let i = 0; i < 14; i++) {
        const x = Math.floor(hash2d(i, 4, seed) * 13);
        const y = Math.floor(hash2d(i, 9, seed) * 15);
        ctx.fillStyle = i % 3 === 0 ? '#686f78' : (i % 2 === 0 ? '#767d86' : '#a4abb3');
        ctx.fillRect(x, y, 2 + (i % 2), 1);
      }
      // Fine hairline crack shadows
      ctx.fillStyle = 'rgba(40,45,52,0.35)';
      ctx.fillRect(2, 6, 4, 1);
      ctx.fillRect(5, 7, 2, 1);
      ctx.fillRect(10, 12, 4, 1);
      break;
    case 'cobblestone': {
      fillNoisy(ctx, '#4b5157', 12, seed);
      const stones = [
        [0, 0, 7, 6], [8, 0, 8, 5], [0, 7, 5, 5], [6, 6, 6, 6], [13, 6, 3, 6],
        [0, 13, 8, 3], [9, 13, 7, 3],
      ];
      for (let i = 0; i < stones.length; i++) {
        const [x, y, w, h] = stones[i];
        const tone = (i % 3) * 15 - 12;
        ctx.fillStyle = shade('#868c94', tone);
        ctx.fillRect(x + 1, y + 1, Math.max(1, w - 1), Math.max(1, h - 1));
        ctx.fillStyle = shade('#b4bbc2', tone);
        ctx.fillRect(x + 1, y + 1, Math.max(1, w - 2), 1);
        ctx.fillRect(x + 1, y + 1, 1, Math.max(1, h - 2));
        ctx.fillStyle = shade('#5f656d', tone);
        ctx.fillRect(x + 1, y + h - 1, Math.max(1, w - 1), 1);
      }
      break;
    }
    case 'coal_ore':
      drawOreSpecks(ctx, '#82888f', '#24272b', seed);
      break;
    case 'copper_ore':
      drawOreSpecks(ctx, '#82888f', '#d67845', seed);
      break;
    case 'lapis_ore':
      drawOreSpecks(ctx, '#737980', '#2356d8', seed, true);
      break;
    case 'gold_ore':
      drawOreSpecks(ctx, '#82888f', '#f5c72c', seed, true);
      break;
    case 'diamond_ore':
      drawOreSpecks(ctx, '#737980', '#35e3e8', seed, true);
      break;
    case 'redstone_ore':
      drawOreSpecks(ctx, '#6e747d', '#eb2828', seed, true);
      break;
    case 'emerald_ore':
      drawOreSpecks(ctx, '#737980', '#28d96e', seed, true);
      break;
    case 'iron_ore':
      drawOreSpecks(ctx, '#82888f', '#dfb994', seed);
      break;
    case 'oak_log':
      for (let x = 0; x < 16; x++) {
        const band = x % 4 === 0 ? -18 : (x % 2 === 0 ? 7 : 0);
        for (let y = 0; y < 16; y++) {
          const n = (hash2d(x, y, seed) - 0.5) * 14;
          ctx.fillStyle = shade('#6d4c2c', band + n);
          ctx.fillRect(x, y, 1, 1);
        }
      }
      break;
    case 'birch_log':
      fillNoisy(ctx, '#e2ddd2', 10, seed);
      for (let i = 0; i < 9; i++) {
        const y = Math.floor(hash2d(i, 4, seed) * 15);
        const x = Math.floor(hash2d(i, 8, seed) * 12);
        ctx.fillStyle = i % 2 === 0 ? '#302f2b' : '#57544c';
        ctx.fillRect(x, y, 3 + (i % 3), 1);
      }
      break;
    case 'spruce_log':
      for (let x = 0; x < 16; x++) {
        for (let y = 0; y < 16; y++) {
          const n = (hash2d(x, y, seed) - 0.5) * 14;
          ctx.fillStyle = shade('#472f1c', (x % 3 === 0 ? -14 : 6) + n);
          ctx.fillRect(x, y, 1, 1);
        }
      }
      break;
    case 'jungle_log':
      for (let x = 0; x < 16; x++) {
        for (let y = 0; y < 16; y++) {
          const n = (hash2d(x, y, seed) - 0.5) * 16;
          ctx.fillStyle = shade('#5f4929', (y % 4 === 0 ? -12 : 4) + n);
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = '#4f8531';
      ctx.fillRect(2, 5, 2, 2);
      ctx.fillRect(10, 11, 3, 2);
      break;
    case 'leaves':
      fillNoisy(ctx, '#398b2f', 24, seed);
      for (let i = 0; i < 24; i++) {
        const x = Math.floor(hash2d(i, 1, seed) * 15);
        const y = Math.floor(hash2d(i, 6, seed) * 15);
        ctx.fillStyle = i % 3 === 0 ? '#5ab846' : (i % 5 === 0 ? '#23591b' : '#2f7326');
        ctx.fillRect(x, y, 2, 2);
      }
      break;
    case 'vine':
      fillNoisy(ctx, '#266b22', 18, seed);
      for (let x = 1; x < 15; x += 3) {
        ctx.fillStyle = '#3da837';
        ctx.fillRect(x, 0, 2, 14);
        ctx.fillStyle = '#1b4f18';
        ctx.fillRect(x + 1, 4, 1, 10);
      }
      break;
    case 'bee_nest':
      fillNoisy(ctx, '#e2ad32', 16, seed);
      ctx.fillStyle = '#9c6419';
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillStyle = '#472505';
      ctx.fillRect(6, 7, 4, 3);
      ctx.fillStyle = '#ffd65c';
      ctx.fillRect(2, 4, 2, 2);
      ctx.fillRect(12, 5, 2, 2);
      ctx.fillRect(3, 10, 2, 2);
      ctx.fillRect(11, 11, 2, 2);
      break;
    case 'water':
      fillNoisy(ctx, '#2a82e3', 16, seed);
      ctx.fillStyle = 'rgba(180, 232, 255, 0.38)';
      ctx.fillRect(1, 3, 6, 1);
      ctx.fillRect(8, 9, 7, 1);
      ctx.fillRect(2, 13, 5, 1);
      break;
    case 'sand':
      fillNoisy(ctx, '#e6d193', 12, seed);
      break;
    case 'sandstone':
      fillNoisy(ctx, '#d9be78', 12, seed);
      ctx.fillStyle = '#be9d53';
      ctx.fillRect(0, 4, 16, 1);
      ctx.fillRect(0, 10, 16, 1);
      ctx.fillRect(0, 14, 16, 1);
      ctx.fillStyle = '#ead59b';
      ctx.fillRect(0, 0, 16, 2);
      break;
    case 'gravel':
      fillNoisy(ctx, '#8b8781', 30, seed);
      break;
    case 'snow':
      fillNoisy(ctx, '#eef6ff', 8, seed);
      for (let i = 0; i < 18; i++) {
        const x = Math.floor(hash2d(i, 3, seed + 2) * 15);
        const y = Math.floor(hash2d(i, 8, seed + 2) * 15);
        ctx.fillStyle = i % 2 === 0 ? '#d2e6fc' : '#ffffff';
        ctx.fillRect(x, y, 2, 1);
      }
      break;
    case 'snow_brick': {
      // Crisp icy-white carved castle bricks with pale blue mortar & subtle specular bevels
      fillNoisy(ctx, '#bfd8f2', 8, seed);
      for (let row = 0; row < 4; row++) {
        const y = row * 4;
        const offset = row % 2 === 0 ? 0 : 4;
        for (let col = -1; col < 3; col++) {
          const bx = col * 8 + offset;
          ctx.fillStyle = shade('#f1f7ff', (hash2d(col + 3, row, seed) - 0.5) * 12);
          ctx.fillRect(bx + 1, y + 1, 7, 3);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bx + 1, y + 1, 6, 1);
          ctx.fillStyle = '#d3e5f8';
          ctx.fillRect(bx + 1, y + 3, 7, 1);
        }
      }
      break;
    }
    case 'ice':
      fillNoisy(ctx, '#81ccf6', 14, seed);
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.fillRect(1, 2, 5, 1);
      ctx.fillRect(2, 3, 4, 1);
      ctx.fillRect(9, 10, 5, 1);
      ctx.fillRect(10, 11, 3, 1);
      ctx.fillStyle = 'rgba(42,118,175,0.34)';
      ctx.fillRect(4, 7, 4, 1);
      ctx.fillRect(12, 4, 2, 1);
      break;
    case 'clay':
      fillNoisy(ctx, '#99a3b5', 12, seed);
      break;
    case 'cactus':
      fillNoisy(ctx, '#408f36', 14, seed);
      for (let x = 2; x < 16; x += 4) {
        ctx.fillStyle = '#2d6326';
        ctx.fillRect(x, 0, 1, 16);
      }
      ctx.fillStyle = '#e5f0d8';
      ctx.fillRect(3, 3, 1, 1);
      ctx.fillRect(11, 7, 1, 1);
      ctx.fillRect(7, 12, 1, 1);
      break;
    case 'obsidian':
      fillNoisy(ctx, '#1b112c', 16, seed);
      ctx.fillStyle = '#4f287a';
      ctx.fillRect(2, 3, 3, 2);
      ctx.fillRect(10, 9, 2, 3);
      ctx.fillStyle = '#7c43ba';
      ctx.fillRect(5, 11, 2, 1);
      break;
    case 'basalt':
      for (let x = 0; x < 16; x++) {
        for (let y = 0; y < 16; y++) {
          ctx.fillStyle = shade('#474750', (x % 3 === 0 ? -12 : 8) + (hash2d(x, y, seed) - 0.5) * 14);
          ctx.fillRect(x, y, 1, 1);
        }
      }
      break;
    case 'magma':
      fillNoisy(ctx, '#4d1b12', 18, seed);
      ctx.fillStyle = '#f26a1b';
      ctx.fillRect(2, 2, 5, 2);
      ctx.fillRect(8, 7, 6, 2);
      ctx.fillRect(1, 11, 4, 3);
      ctx.fillStyle = '#ffd938';
      ctx.fillRect(3, 2, 2, 1);
      ctx.fillRect(10, 7, 3, 1);
      ctx.fillRect(2, 12, 2, 1);
      break;
    case 'deepslate':
      fillNoisy(ctx, '#3b4048', 14, seed);
      ctx.fillStyle = '#262a30';
      ctx.fillRect(0, 3, 16, 1);
      ctx.fillRect(0, 9, 16, 1);
      ctx.fillRect(7, 3, 1, 6);
      ctx.fillRect(12, 9, 1, 7);
      break;
    case 'dripstone':
      fillNoisy(ctx, '#8b705a', 18, seed);
      ctx.fillStyle = '#ab8e75';
      ctx.fillRect(3, 0, 2, 16);
      ctx.fillRect(10, 0, 2, 16);
      break;
    case 'lichen':
      fillNoisy(ctx, '#496159', 14, seed);
      ctx.fillStyle = '#7cf0c7';
      ctx.fillRect(2, 2, 4, 3);
      ctx.fillRect(9, 6, 5, 3);
      ctx.fillRect(3, 11, 4, 3);
      ctx.fillStyle = '#c9ffef';
      ctx.fillRect(3, 3, 2, 1);
      ctx.fillRect(11, 7, 2, 1);
      break;
    case 'brick':
      fillNoisy(ctx, '#c7bfb5', 8, seed);
      for (let row = 0; row < 4; row++) {
        const y = row * 4;
        const offset = row % 2 === 0 ? 0 : 4;
        for (let col = -1; col < 3; col++) {
          const bx = col * 8 + offset;
          const tone = (hash2d(col + 3, row, seed) - 0.5) * 26;
          ctx.fillStyle = shade('#ab4e3d', tone);
          ctx.fillRect(bx + 1, y + 1, 7, 3);
          ctx.fillStyle = shade('#c96a57', tone);
          ctx.fillRect(bx + 1, y + 1, 6, 1);
          ctx.fillStyle = shade('#7e3225', tone);
          ctx.fillRect(bx + 1, y + 3, 7, 1);
        }
      }
      break;
    case 'planks':
      for (let y = 0; y < 16; y++) {
        const row = y % 4;
        const seam = row === 0;
        const hi = row === 1;
        for (let x = 0; x < 16; x++) {
          const n = (hash2d(x, y, seed) - 0.5) * 14;
          const joint = ((Math.floor(y / 4) * 5 + 3) % 16) === x;
          ctx.fillStyle = seam || joint ? '#6d4c2a' : (hi ? shade('#d6a868', n * 0.6) : shade('#bc8b4e', n));
          ctx.fillRect(x, y, 1, 1);
        }
      }
      break;
    case 'glass':
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(186, 238, 255, 0.30)';
      ctx.fillRect(0, 0, 16, 16);
      ctx.strokeStyle = '#e3f9ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(3, 3, 3, 1);
      ctx.fillRect(4, 4, 2, 1);
      ctx.fillRect(10, 11, 2, 2);
      break;
    case 'melon':
      for (let x = 0; x < 16; x++) {
        const stripe = x % 4 === 0 ? -24 : (x % 4 === 1 ? 14 : 0);
        for (let y = 0; y < 16; y++) {
          ctx.fillStyle = shade('#6fa838', stripe + (hash2d(x, y, seed) - 0.5) * 12);
          ctx.fillRect(x, y, 1, 1);
        }
      }
      break;
    case 'amethyst':
      fillNoisy(ctx, '#9252d6', 22, seed);
      ctx.fillStyle = '#cf9eff';
      ctx.fillRect(2, 2, 4, 4);
      ctx.fillRect(10, 8, 4, 4);
      ctx.fillStyle = '#5e2b99';
      ctx.fillRect(6, 10, 3, 4);
      break;
    case 'prismarine':
      fillNoisy(ctx, '#4ea69e', 20, seed);
      ctx.fillStyle = '#87e0d6';
      ctx.fillRect(3, 3, 3, 3);
      ctx.fillRect(9, 10, 4, 3);
      break;
    case 'bedrock':
      fillNoisy(ctx, '#2b2d30', 38, seed);
      break;
    case 'rose':
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = '#2d822a';
      ctx.fillRect(7, 7, 2, 9);
      ctx.fillRect(5, 10, 2, 2);
      ctx.fillRect(9, 11, 2, 2);
      ctx.fillStyle = '#e02d3e';
      ctx.fillRect(5, 2, 6, 5);
      ctx.fillStyle = '#ff6b78';
      ctx.fillRect(6, 3, 2, 2);
      break;
    case 'dandelion':
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = '#338a2e';
      ctx.fillRect(7, 8, 2, 8);
      ctx.fillRect(5, 12, 2, 2);
      ctx.fillStyle = '#f5d027';
      ctx.fillRect(5, 3, 6, 5);
      ctx.fillStyle = '#fff08a';
      ctx.fillRect(6, 4, 2, 2);
      break;
    default:
      fillNoisy(ctx, '#888888', 12, seed);
  }
  return canvas;
}

function makeMatFromCanvas(canvas: HTMLCanvasElement, type: BlockType, maxAnisotropy: number): THREE.MeshStandardMaterial {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;

  const meta = BLOCK_CATALOG[type];
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: meta.emissive ? 0.35 : (type === 'ice' || type === 'glass' || type === 'water' ? 0.14 : 0.9),
    metalness: type.endsWith('_ore') ? 0.16 : 0.01,
    transparent: Boolean(meta.transparent),
    opacity: type === 'water' ? 0.72 : (type === 'ice' ? 0.78 : (type === 'glass' ? 0.62 : 1)),
    emissive: meta.emissive ? new THREE.Color(meta.color) : new THREE.Color(0x000000),
    emissiveIntensity: meta.emissive ? 0.42 : 0,
    depthWrite: type !== 'water',
    side: type === 'rose' || type === 'dandelion' ? THREE.DoubleSide : THREE.FrontSide,
    alphaTest: type === 'rose' || type === 'dandelion' ? 0.3 : 0,
  });
}

// Supports authentic multi-face Minecraft blocks (BoxGeometry face order: +x, -x, +y, -y, +z, -z)
type CachedMaterial = THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[];
const materialCache = new Map<BlockType, CachedMaterial>();
const previewDataUrlCache = new Map<BlockType, string>();

export function getBlockMaterial(type: BlockType, maxAnisotropy = 4): CachedMaterial {
  const existing = materialCache.get(type);
  if (existing) return existing;

  const seed = type.split('').reduce((a, c) => a + c.charCodeAt(0) * 17, 13);
  let result: CachedMaterial;

  if (type === 'grass') {
    const side = makeMatFromCanvas(drawGrassSide(seed), type, maxAnisotropy);
    const top = makeMatFromCanvas(drawGrassTop(seed), type, maxAnisotropy);
    const bottom = makeMatFromCanvas(drawBlockCanvas('dirt'), type, maxAnisotropy);
    result = [side, side, top, bottom, side, side];
  } else if (type === 'oak_log') {
    const side = makeMatFromCanvas(drawBlockCanvas('oak_log'), type, maxAnisotropy);
    const end = makeMatFromCanvas(drawLogTop('#6d4c2c', '#b58d58', '#8c6639', seed), type, maxAnisotropy);
    result = [side, side, end, end, side, side];
  } else if (type === 'birch_log') {
    const side = makeMatFromCanvas(drawBlockCanvas('birch_log'), type, maxAnisotropy);
    const end = makeMatFromCanvas(drawLogTop('#e2ddd2', '#c8b288', '#a38d65', seed), type, maxAnisotropy);
    result = [side, side, end, end, side, side];
  } else if (type === 'spruce_log') {
    const side = makeMatFromCanvas(drawBlockCanvas('spruce_log'), type, maxAnisotropy);
    const end = makeMatFromCanvas(drawLogTop('#472f1c', '#8c663e', '#664829', seed), type, maxAnisotropy);
    result = [side, side, end, end, side, side];
  } else if (type === 'jungle_log') {
    const side = makeMatFromCanvas(drawBlockCanvas('jungle_log'), type, maxAnisotropy);
    const end = makeMatFromCanvas(drawLogTop('#5f4929', '#a67b4c', '#7c5933', seed), type, maxAnisotropy);
    result = [side, side, end, end, side, side];
  } else if (type === 'sandstone') {
    const side = makeMatFromCanvas(drawBlockCanvas('sandstone'), type, maxAnisotropy);
    const [topC, topCtx] = makeCanvas(16);
    fillNoisy(topCtx, '#e8d49c', 10, seed + 3);
    const top = makeMatFromCanvas(topC, type, maxAnisotropy);
    result = [side, side, top, top, side, side];
  } else if (type === 'bee_nest') {
    const side = makeMatFromCanvas(drawBlockCanvas('bee_nest'), type, maxAnisotropy);
    const [topC, topCtx] = makeCanvas(16);
    fillNoisy(topCtx, '#e6b847', 12, seed + 7);
    const top = makeMatFromCanvas(topC, type, maxAnisotropy);
    result = [side, side, top, top, side, side];
  } else {
    result = makeMatFromCanvas(drawBlockCanvas(type), type, maxAnisotropy);
  }

  materialCache.set(type, result);
  return result;
}

export function getBlockPreviewUrl(type: BlockType): string {
  const existing = previewDataUrlCache.get(type);
  if (existing) return existing;
  const canvas = drawBlockCanvas(type);
  const url = canvas.toDataURL();
  previewDataUrlCache.set(type, url);
  return url;
}

export interface AtlasUvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface BlockFaceUvs {
  top: AtlasUvRect;
  bottom: AtlasUvRect;
  side: AtlasUvRect;
}

export interface BlockAtlas {
  opaqueMat: THREE.MeshStandardMaterial;
  cutoutMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshStandardMaterial;
  faceUvs: Record<BlockType, BlockFaceUvs>;
  dispose: () => void;
}

let cachedAtlas: BlockAtlas | null = null;

/** Draws a 16x16 canvas into a 20x20 padded cell (2px border smear) so zero UV bleeding ever happens! */
function blitPaddedTile(
  atlasCtx: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  cellX: number,
  cellY: number,
  cellSize: number,
  pad: number,
): void {
  const dx = cellX * cellSize + pad;
  const dy = cellY * cellSize + pad;
  atlasCtx.drawImage(tile, dx, dy, 16, 16);
  // Smear 4 edges into gutter
  atlasCtx.drawImage(tile, 0, 0, 16, 1, dx, dy - pad, 16, pad);
  atlasCtx.drawImage(tile, 0, 15, 16, 1, dx, dy + 16, 16, pad);
  atlasCtx.drawImage(tile, 0, 0, 1, 16, dx - pad, dy, pad, 16);
  atlasCtx.drawImage(tile, 15, 0, 1, 16, dx + 16, dy, pad, 16);
  // Corners
  atlasCtx.drawImage(tile, 0, 0, 1, 1, dx - pad, dy - pad, pad, pad);
  atlasCtx.drawImage(tile, 15, 0, 1, 1, dx + 16, dy - pad, pad, pad);
  atlasCtx.drawImage(tile, 0, 15, 1, 1, dx - pad, dy + 16, pad, pad);
  atlasCtx.drawImage(tile, 15, 15, 1, 1, dx + 16, dy + 16, pad, pad);
}

export function getBlockAtlas(maxAnisotropy = 4): BlockAtlas {
  if (cachedAtlas) return cachedAtlas;

  const types = Object.keys(BLOCK_CATALOG) as BlockType[];
  const cellSize = 20;
  const pad = 2;
  const cols = 8;
  const entries: Array<{ canvas: HTMLCanvasElement }> = [];
  const register = (canvas: HTMLCanvasElement): number => {
    const idx = entries.length;
    entries.push({ canvas });
    return idx;
  };

  const rawIndices = {} as Record<BlockType, { top: number; bottom: number; side: number }>;
  for (const type of types) {
    const seed = type.split('').reduce((a, c) => a + c.charCodeAt(0) * 17, 13);
    if (type === 'grass') {
      const side = register(drawGrassSide(seed));
      const top = register(drawGrassTop(seed));
      const bottom = register(drawBlockCanvas('dirt'));
      rawIndices[type] = { top, bottom, side };
    } else if (type === 'oak_log') {
      const side = register(drawBlockCanvas('oak_log'));
      const end = register(drawLogTop('#6d4c2c', '#b58d58', '#8c6639', seed));
      rawIndices[type] = { top: end, bottom: end, side };
    } else if (type === 'birch_log') {
      const side = register(drawBlockCanvas('birch_log'));
      const end = register(drawLogTop('#e2ddd2', '#c8b288', '#a38d65', seed));
      rawIndices[type] = { top: end, bottom: end, side };
    } else if (type === 'spruce_log') {
      const side = register(drawBlockCanvas('spruce_log'));
      const end = register(drawLogTop('#472f1c', '#8c663e', '#664829', seed));
      rawIndices[type] = { top: end, bottom: end, side };
    } else if (type === 'jungle_log') {
      const side = register(drawBlockCanvas('jungle_log'));
      const end = register(drawLogTop('#5f4929', '#a67b4c', '#7c5933', seed));
      rawIndices[type] = { top: end, bottom: end, side };
    } else if (type === 'sandstone') {
      const side = register(drawBlockCanvas('sandstone'));
      const [topC, topCtx] = makeCanvas(16);
      fillNoisy(topCtx, '#e8d49c', 10, seed + 3);
      const top = register(topC);
      rawIndices[type] = { top, bottom: top, side };
    } else if (type === 'bee_nest') {
      const side = register(drawBlockCanvas('bee_nest'));
      const [topC, topCtx] = makeCanvas(16);
      fillNoisy(topCtx, '#e6b847', 12, seed + 7);
      const top = register(topC);
      rawIndices[type] = { top, bottom: top, side };
    } else {
      const idx = register(drawBlockCanvas(type));
      rawIndices[type] = { top: idx, bottom: idx, side: idx };
    }
  }

  const rows = Math.ceil(entries.length / cols);
  const atlasW = cols * cellSize;
  const atlasH = rows * cellSize;
  const canvas = document.createElement('canvas');
  canvas.width = atlasW;
  canvas.height = atlasH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < entries.length; i++) {
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    blitPaddedTile(ctx, entries[i].canvas, cx, cy, cellSize, pad);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;

  const rectFor = (idx: number): AtlasUvRect => {
    const cx = idx % cols;
    const cy = Math.floor(idx / cols);
    // CanvasTexture default flipY=true -> v=0 is bottom of canvas, v=1 is top
    const px0 = cx * cellSize + pad;
    const py0 = cy * cellSize + pad;
    return {
      u0: px0 / atlasW,
      u1: (px0 + 16) / atlasW,
      v1: 1 - py0 / atlasH,
      v0: 1 - (py0 + 16) / atlasH,
    };
  };

  const faceUvs = {} as Record<BlockType, BlockFaceUvs>;
  for (const type of types) {
    const idx = rawIndices[type];
    faceUvs[type] = {
      top: rectFor(idx.top),
      bottom: rectFor(idx.bottom),
      side: rectFor(idx.side),
    };
  }

  // Generate aligned grayscale height bump map so every brick, stone, and plank catches sunlight crisply!
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = atlasW;
  bumpCanvas.height = atlasH;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.drawImage(canvas, 0, 0);
  const bImg = bCtx.getImageData(0, 0, atlasW, atlasH);
  const bd = bImg.data;
  for (let i = 0; i < bd.length; i += 4) {
    const lum = Math.min(255, Math.max(0, Math.round(bd[i] * 0.299 + bd[i + 1] * 0.587 + bd[i + 2] * 0.114)));
    bd[i] = lum;
    bd[i + 1] = lum;
    bd[i + 2] = lum;
  }
  bCtx.putImageData(bImg, 0, 0);
  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.magFilter = THREE.NearestFilter;
  bumpTex.minFilter = THREE.NearestFilter;
  bumpTex.generateMipmaps = false;
  bumpTex.needsUpdate = true;

  const opaqueMat = new THREE.MeshStandardMaterial({
    map: tex,
    bumpMap: bumpTex,
    bumpScale: 0.042,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.03,
  });

  const cutoutMat = new THREE.MeshStandardMaterial({
    map: tex,
    vertexColors: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    map: tex,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    roughness: 0.14,
    metalness: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  cachedAtlas = {
    opaqueMat,
    cutoutMat,
    waterMat,
    faceUvs,
    dispose: () => {
      tex.dispose();
      bumpTex.dispose();
      opaqueMat.dispose();
      cutoutMat.dispose();
      waterMat.dispose();
      cachedAtlas = null;
    },
  };
  return cachedAtlas;
}

export function disposeBlockMaterials(): void {
  for (const entry of materialCache.values()) {
    const list = Array.isArray(entry) ? entry : [entry];
    const seen = new Set<THREE.Material>();
    for (const mat of list) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      mat.map?.dispose();
      mat.dispose();
    }
  }
  materialCache.clear();
  cachedAtlas?.dispose();
}
