import * as THREE from 'three';
import type { AvatarConfig } from '../shared/types';

export interface AvatarRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  nameSprite: THREE.Sprite | null;
  dispose: () => void;
}

function hashPx(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function adjustColor(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `rgb(${r},${g},${b})`;
}

function toTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makePxCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function fillNoisyRect(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  baseHex: string,
  spread: number,
  seed: number,
): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const d = (hashPx(x, y, seed) - 0.5) * 2 * spread;
      ctx.fillStyle = adjustColor(baseHex, d);
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

/**
 * Exact classic Minecraft 8x8 pixel-art HEAD faces (top, bottom, front, back, left, right)!
 * Zero bald sides, zero round cones — true iconic Steve/Alex look!
 */
function buildHeadMaterials(config: AvatarConfig, track: <T extends { dispose: () => void }>(x: T) => T): THREE.MeshStandardMaterial[] {
  const skin = config.skinTone;
  const hair = config.hairColor;
  const isFemale = config.gender === 'female';
  const matOpts = { roughness: 0.85, metalness: 0.0 };

  const makeMat = (c: HTMLCanvasElement) =>
    track(new THREE.MeshStandardMaterial({ map: track(toTex(c)), ...matOpts }));

  // 1) FRONT (8x8): classic Minecraft face layout!
  const [frontC, f] = makePxCanvas(8, 8);
  fillNoisyRect(f, 0, 0, 8, 8, skin, 6, 11);
  // Subtle forehead/jaw shading like authentic Minecraft skins
  f.fillStyle = adjustColor(skin, -10);
  f.fillRect(0, 7, 8, 1);
  f.fillRect(0, 3, 1, 4);
  f.fillRect(7, 3, 1, 4);

  // Hair bangs (exact Steve rows 0..1 with sideburn drops at cols 0 & 7)
  fillNoisyRect(f, 0, 0, 8, 2, hair, 12, 19);
  f.fillStyle = adjustColor(hair, -8);
  f.fillRect(0, 2, 1, 1);
  f.fillRect(7, 2, 1, 1);
  if (config.hairStyle === 'spiky') {
    f.fillRect(2, 2, 1, 1);
    f.fillRect(5, 2, 1, 1);
  } else if (config.hairStyle === 'long' || config.hairStyle === 'ponytail') {
    fillNoisyRect(f, 0, 2, 1, 6, hair, 10, 23);
    fillNoisyRect(f, 7, 2, 1, 6, hair, 10, 29);
    f.fillStyle = hair;
    f.fillRect(1, 2, 2, 1);
  } else if (config.hairStyle === 'curly') {
    f.fillStyle = adjustColor(hair, -10);
    f.fillRect(1, 2, 1, 1);
    f.fillRect(4, 2, 1, 1);
    f.fillRect(6, 2, 1, 1);
  }

  // Eyebrows (subtle 2px shade on row 3 above eyes)
  if (config.eyebrowStyle === 'thick') {
    f.fillStyle = adjustColor(hair, -14);
    f.fillRect(1, 3, 2, 1);
    f.fillRect(5, 3, 2, 1);
  } else if (config.eyebrowStyle === 'arched') {
    f.fillStyle = adjustColor(hair, -14);
    f.fillRect(1, 3, 2, 1);
    f.fillRect(5, 3, 2, 1);
    f.fillStyle = adjustColor(skin, -14);
    f.fillRect(3, 3, 2, 1);
  }

  // Iconic Minecraft 1x2 horizontal square eyes at ROW 4! (White outer, colored iris inner)
  // Left eye: (1,4) white, (2,4) eyeColor
  f.fillStyle = '#f8fafc';
  f.fillRect(1, 4, 1, 1);
  f.fillStyle = config.eyeColor;
  f.fillRect(2, 4, 1, 1);

  // Right eye: (5,4) eyeColor, (6,4) white (or wink line!)
  if (config.smileStyle === 'wink') {
    f.fillStyle = adjustColor(hair, -18);
    f.fillRect(5, 4, 2, 1);
  } else {
    f.fillStyle = config.eyeColor;
    f.fillRect(5, 4, 1, 1);
    f.fillStyle = '#f8fafc';
    f.fillRect(6, 4, 1, 1);
  }

  // Optional subtle upper lash line for female avatars (Alex style)
  if (isFemale) {
    f.fillStyle = adjustColor(hair, -28);
    f.fillRect(1, 3, 2, 1);
    f.fillRect(5, 3, 2, 1);
  }

  // Rosy cheek blush
  if (config.blush || isFemale) {
    f.fillStyle = config.blush ? 'rgba(244, 114, 140, 0.52)' : 'rgba(244, 114, 140, 0.28)';
    f.fillRect(1, 5, 1, 1);
    f.fillRect(6, 5, 1, 1);
  }

  // Classic Minecraft 2x1 nose at ROW 5 center
  f.fillStyle = adjustColor(skin, -26);
  f.fillRect(3, 5, 2, 1);

  // Classic Minecraft mouth / smile at ROW 6
  if (config.smileStyle === 'happy') {
    f.fillStyle = adjustColor(skin, -48);
    f.fillRect(2, 6, 4, 1);
    f.fillStyle = '#f8fafc';
    f.fillRect(3, 6, 2, 1);
  } else if (config.smileStyle === 'cool') {
    f.fillStyle = adjustColor(skin, -52);
    f.fillRect(3, 6, 3, 1);
  } else if (config.smileStyle === 'wink') {
    f.fillStyle = adjustColor(skin, -48);
    f.fillRect(2, 6, 4, 1);
  } else {
    f.fillStyle = adjustColor(skin, -44);
    f.fillRect(2, 6, 4, 1);
  }

  // 2) RIGHT SIDE (+X) & 3) LEFT SIDE (-X): Iconic stair-step Minecraft sideburn hair!
  const drawSide = (isRightFace: boolean) => {
    const [c, ctx] = makePxCanvas(8, 8);
    fillNoisyRect(ctx, 0, 0, 8, 8, skin, 6, isRightFace ? 31 : 37);
    // Top 3 rows fully hair
    fillNoisyRect(ctx, 0, 0, 8, 3, hair, 12, isRightFace ? 41 : 43);
    // Classic stair-step down towards the back of the head (ZERO bald sides!)
    for (let x = 0; x < 8; x++) {
      // On +X face, x=0 is back (-Z), x=7 is front (+Z)
      // On -X face, x=0 is front (+Z), x=7 is back (-Z)
      const fromBack = isRightFace ? x : 7 - x;
      if (config.hairStyle === 'long' || config.hairStyle === 'ponytail') {
        fillNoisyRect(ctx, x, 3, 1, fromBack < 5 ? 5 : 4, hair, 11, 53 + x);
      } else {
        const drop = fromBack === 0 ? 3 : (fromBack <= 2 ? 2 : (fromBack <= 4 ? 1 : 0));
        if (drop > 0) {
          fillNoisyRect(ctx, x, 3, 1, drop, hair, 11, 59 + x);
        }
      }
    }
    return c;
  };

  // 4) TOP (+Y): Full textured hair cap
  const [topC, tCtx] = makePxCanvas(8, 8);
  fillNoisyRect(tCtx, 0, 0, 8, 8, hair, 14, 67);

  // 5) BOTTOM (-Y): Shaded neck/chin skin underside
  const [botC, bCtx] = makePxCanvas(8, 8);
  fillNoisyRect(bCtx, 0, 0, 8, 8, adjustColor(skin, -22), 5, 71);

  // 6) BACK (-Z): Full textured hair down to nape!
  const [backC, bkCtx] = makePxCanvas(8, 8);
  fillNoisyRect(bkCtx, 0, 0, 8, 8, skin, 6, 73);
  const backHairRows = config.hairStyle === 'long' ? 8 : 6;
  fillNoisyRect(bkCtx, 0, 0, 8, backHairRows, hair, 13, 79);

  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
  return [
    makeMat(drawSide(true)),
    makeMat(drawSide(false)),
    makeMat(topC),
    makeMat(botC),
    makeMat(frontC),
    makeMat(backC),
  ];
}

/** Authentic 8x12 / 4x12 Minecraft torso faces with pixel fabric noise & collar cutout */
function buildTorsoMaterials(config: AvatarConfig, track: <T extends { dispose: () => void }>(x: T) => T): THREE.MeshStandardMaterial[] {
  const shirt = config.shirtColor;
  const skin = config.skinTone;
  const matOpts = { roughness: 0.9, metalness: 0.0 };
  const makeMat = (c: HTMLCanvasElement) =>
    track(new THREE.MeshStandardMaterial({ map: track(toTex(c)), ...matOpts }));

  // Front (8x12)
  const [frontC, f] = makePxCanvas(8, 12);
  fillNoisyRect(f, 0, 0, 8, 12, shirt, 9, 101);
  // Subtle waist hem shadow
  f.fillStyle = adjustColor(shirt, -18);
  f.fillRect(0, 11, 8, 1);

  if (config.shirtStyle === 'hoodie') {
    f.fillStyle = adjustColor(skin, -8);
    f.fillRect(3, 0, 2, 1);
    f.fillStyle = '#e2e8f0';
    f.fillRect(2, 1, 1, 4);
    f.fillRect(5, 1, 1, 4);
    f.fillStyle = adjustColor(shirt, -24);
    f.fillRect(1, 8, 6, 3);
  } else if (config.shirtStyle === 'jacket') {
    fillNoisyRect(f, 3, 0, 2, 12, '#f1f5f9', 6, 107);
    f.fillStyle = '#64748b';
    f.fillRect(2, 0, 1, 12);
    f.fillRect(5, 0, 1, 12);
  } else if (config.shirtStyle === 'flannel') {
    f.fillStyle = adjustColor(shirt, -30);
    f.fillRect(0, 3, 8, 1);
    f.fillRect(0, 8, 8, 1);
    f.fillRect(2, 0, 1, 12);
    f.fillRect(5, 0, 1, 12);
  } else if (config.shirtStyle === 'suit') {
    f.fillStyle = '#f8fafc';
    f.fillRect(2, 0, 4, 5);
    f.fillStyle = '#dc2626';
    f.fillRect(3, 1, 2, 6);
    f.fillStyle = '#facc15';
    f.fillRect(4, 8, 1, 1);
  } else if (config.shirtStyle === 'tank') {
    fillNoisyRect(f, 2, 0, 4, 2, skin, 6, 109);
    fillNoisyRect(f, 0, 0, 1, 4, skin, 6, 113);
    fillNoisyRect(f, 7, 0, 1, 4, skin, 6, 117);
  } else {
    // Classic Steve T-shirt V-neck collar cutout & asymmetrical bottom tuck!
    f.fillStyle = skin;
    f.fillRect(3, 0, 2, 1);
    f.fillStyle = adjustColor(shirt, -14);
    f.fillRect(2, 0, 1, 2);
    f.fillRect(5, 0, 1, 2);
    f.fillStyle = adjustColor(config.pantsColor, 0);
    f.fillRect(0, 11, 2, 1);
  }

  // Back (8x12)
  const [backC, bk] = makePxCanvas(8, 12);
  fillNoisyRect(bk, 0, 0, 8, 12, adjustColor(shirt, -6), 9, 127);
  bk.fillStyle = adjustColor(shirt, -18);
  bk.fillRect(0, 11, 8, 1);
  if (config.shirtStyle === 'hoodie') {
    fillNoisyRect(bk, 1, 0, 6, 3, adjustColor(shirt, -18), 8, 131);
  } else if (config.shirtStyle === 'flannel') {
    bk.fillStyle = adjustColor(shirt, -30);
    bk.fillRect(0, 3, 8, 1);
    bk.fillRect(0, 8, 8, 1);
    bk.fillRect(3, 0, 1, 12);
  }

  // Side (4x12)
  const [sideC, s] = makePxCanvas(4, 12);
  fillNoisyRect(s, 0, 0, 4, 12, adjustColor(shirt, -10), 8, 137);

  // Top / Bottom (8x4)
  const [topC, t] = makePxCanvas(8, 4);
  fillNoisyRect(t, 0, 0, 8, 4, shirt, 8, 139);
  const [botC, bt] = makePxCanvas(8, 4);
  fillNoisyRect(bt, 0, 0, 8, 4, adjustColor(shirt, -22), 6, 149);

  return [makeMat(sideC), makeMat(sideC), makeMat(topC), makeMat(botC), makeMat(frontC), makeMat(backC)];
}

/** Authentic 4x12 Minecraft arm faces (sleeve top + shaded skin forearm/hand bottom) */
export function buildArmMaterials(
  config: AvatarConfig,
  armWpx: number,
  track: <T extends { dispose: () => void }>(x: T) => T,
): THREE.MeshStandardMaterial[] {
  const sleeveRows = config.shirtStyle === 'tank' ? 0 : (config.shirtStyle === 'tshirt' ? 4 : 9);
  const makeSide = (seed: number) => {
    const [c, ctx] = makePxCanvas(armWpx, 12);
    if (sleeveRows > 0) {
      fillNoisyRect(ctx, 0, 0, armWpx, sleeveRows, config.shirtColor, 9, seed);
      ctx.fillStyle = adjustColor(config.shirtColor, -18);
      ctx.fillRect(0, sleeveRows - 1, armWpx, 1);
    }
    fillNoisyRect(ctx, 0, sleeveRows, armWpx, 12 - sleeveRows, config.skinTone, 6, seed + 5);
    // Subtle hand palm/knuckle shadow at bottom row
    ctx.fillStyle = adjustColor(config.skinTone, -14);
    ctx.fillRect(0, 11, armWpx, 1);
    return track(new THREE.MeshStandardMaterial({ map: track(toTex(c)), roughness: 0.88, metalness: 0.0 }));
  };

  const [topC, topCtx] = makePxCanvas(armWpx, 4);
  fillNoisyRect(topCtx, 0, 0, armWpx, 4, sleeveRows > 0 ? config.shirtColor : config.skinTone, 8, 173);
  const [botC, botCtx] = makePxCanvas(armWpx, 4);
  fillNoisyRect(botCtx, 0, 0, armWpx, 4, adjustColor(config.skinTone, -18), 5, 179);

  const sideMat = makeSide(163);
  const topMat = track(new THREE.MeshStandardMaterial({ map: track(toTex(topC)), roughness: 0.88, metalness: 0.0 }));
  const botMat = track(new THREE.MeshStandardMaterial({ map: track(toTex(botC)), roughness: 0.88, metalness: 0.0 }));
  return [sideMat, sideMat, topMat, botMat, sideMat, sideMat];
}

/** Authentic 4x12 Minecraft leg faces (denim/pants + crisp sneakers with rubber sole!) */
function buildLegMaterials(config: AvatarConfig, track: <T extends { dispose: () => void }>(x: T) => T): THREE.MeshStandardMaterial[] {
  const pants = config.pantsColor;
  const shoes = config.shoesColor;
  const makeFace = (isFront: boolean, seed: number) => {
    const [c, ctx] = makePxCanvas(4, 12);
    fillNoisyRect(ctx, 0, 0, 4, 10, pants, 10, seed);
    ctx.fillStyle = adjustColor(pants, -18);
    ctx.fillRect(0, 0, 4, 1);
    // Crisp Minecraft shoes (rows 10..11) with sole accent
    fillNoisyRect(ctx, 0, 10, 4, 2, shoes, 7, seed + 9);
    ctx.fillStyle = adjustColor(shoes, 28);
    ctx.fillRect(0, 11, 4, 1);
    if (isFront) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(1, 10, 2, 1);
    }
    return track(new THREE.MeshStandardMaterial({ map: track(toTex(c)), roughness: 0.9, metalness: 0.0 }));
  };

  const [topC, topCtx] = makePxCanvas(4, 4);
  fillNoisyRect(topCtx, 0, 0, 4, 4, pants, 6, 191);
  const [botC, botCtx] = makePxCanvas(4, 4);
  fillNoisyRect(botCtx, 0, 0, 4, 4, adjustColor(shoes, -22), 5, 193);

  const frontMat = makeFace(true, 181);
  const sideMat = makeFace(false, 187);
  const topMat = track(new THREE.MeshStandardMaterial({ map: track(toTex(topC)), roughness: 0.9, metalness: 0.0 }));
  const botMat = track(new THREE.MeshStandardMaterial({ map: track(toTex(botC)), roughness: 0.9, metalness: 0.0 }));
  return [sideMat, sideMat, topMat, botMat, frontMat, sideMat];
}

function createNameTagSprite(name: string, isAdmin: boolean): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  const label = isAdmin ? `👑 ${name}` : name;
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  const tw = Math.min(236, ctx.measureText(label).width + 26);
  const x = (256 - tw) / 2;

  ctx.fillStyle = isAdmin ? 'rgba(120, 53, 15, 0.85)' : 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(x, 12, tw, 40, 8);
  ctx.fill();

  ctx.strokeStyle = isAdmin ? 'rgba(250, 204, 21, 0.9)' : 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = isAdmin ? '#fef08a' : '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.4, 1);
  return sprite;
}

/**
 * Authentic classic Minecraft Steve/Alex character rig!
 * Exact Minecraft 64x64 proportions (16px = 1 block, scaled 0.90 -> 1.80 blocks tall):
 * - Legs:  4 x 12 x 4 px  (0.225 x 0.675 x 0.225)
 * - Torso: 8 x 12 x 4 px  (0.450 x 0.675 x 0.225)
 * - Arms:  4 x 12 x 4 px  (Steve) or 3 x 12 x 4 px (Alex slim)
 * - Head:  8 x  8 x 8 px  (0.450 x 0.450 x 0.450)
 * Every single face uses crisp NearestFilter pixel-art CanvasTexture!
 */
export function buildAvatarRig(
  config: AvatarConfig,
  options: { showNameTag?: boolean; isAdmin?: boolean; isKing?: boolean } = {},
): AvatarRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const PX = 0.9 / 16; // 0.05625 blocks per Minecraft skin pixel
  const isFemale = config.gender === 'female';
  const armWpx = isFemale ? 3 : 4;

  const legW = 4 * PX;   // 0.225
  const legH = 12 * PX;  // 0.675
  const legD = 4 * PX;   // 0.225

  const torsoW = 8 * PX;  // 0.450
  const torsoH = 12 * PX; // 0.675
  const torsoD = 4 * PX;  // 0.225

  const armW = armWpx * PX; // 0.16875 (Alex) or 0.225 (Steve)
  const armH = 12 * PX;     // 0.675
  const armD = 4 * PX;      // 0.225

  const headSize = 8 * PX;  // 0.450 exact cube!

  // Legs (pivot at hip y = legH, feet pixel-flush at y = 0.00!)
  const legGeo = track(new THREE.BoxGeometry(legW, legH, legD));
  const legMats = buildLegMaterials(config, track);
  const makeLeg = (xOff: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, legH, 0);
    const mesh = new THREE.Mesh(legGeo, legMats);
    mesh.position.set(0, -legH / 2, 0);
    mesh.castShadow = true;
    pivot.add(mesh);
    return pivot;
  };
  const leftLeg = makeLeg(-legW / 2);
  const rightLeg = makeLeg(legW / 2);
  root.add(leftLeg, rightLeg);

  // Torso (exact flush on hips)
  const torsoGeo = track(new THREE.BoxGeometry(torsoW, torsoH, torsoD));
  const torsoMats = buildTorsoMaterials(config, track);
  const torso = new THREE.Mesh(torsoGeo, torsoMats);
  torso.position.set(0, legH + torsoH / 2, 0);
  torso.castShadow = true;
  root.add(torso);

  // Arms (shoulder pivot flush at torso top corner — zero gap!)
  const armGeo = track(new THREE.BoxGeometry(armW, armH, armD));
  const armMats = buildArmMaterials(config, armWpx, track);
  const makeArm = (xOff: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, legH + torsoH - 0.01, 0);
    const mesh = new THREE.Mesh(armGeo, armMats);
    mesh.position.set(0, -armH / 2 + 0.01, 0);
    mesh.castShadow = true;
    pivot.add(mesh);
    return pivot;
  };
  const leftArm = makeArm(-(torsoW / 2 + armW / 2));
  const rightArm = makeArm(torsoW / 2 + armW / 2);
  root.add(leftArm, rightArm);

  // Classic Minecraft Head Cube (flush on shoulders, NO neck cylinder!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, legH + torsoH + headSize / 2, 0);
  const headGeo = track(new THREE.BoxGeometry(headSize, headSize, headSize));
  const headMats = buildHeadMaterials(config, track);
  const headMesh = new THREE.Mesh(headGeo, headMats);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Optional crisp Minecraft 2nd outer hair/hat voxel accents (flush, never floating!)
  const hairMat = track(new THREE.MeshStandardMaterial({ color: config.hairColor, roughness: 0.9, metalness: 0.0 }));
  if (config.hairStyle === 'long') {
    const backLong = new THREE.Mesh(track(new THREE.BoxGeometry(headSize + 0.03, 0.34, 0.06)), hairMat);
    backLong.position.set(0, -headSize / 2 - 0.1, -headSize / 2 - 0.01);
    headGroup.add(backLong);
    const sideL = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, headSize + 0.14, 0.18)), hairMat);
    sideL.position.set(-headSize / 2 - 0.018, -0.07, 0.04);
    const sideR = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, headSize + 0.14, 0.18)), hairMat);
    sideR.position.set(headSize / 2 + 0.018, -0.07, 0.04);
    headGroup.add(sideL, sideR);
  } else if (config.hairStyle === 'curly') {
    const cGeo = track(new THREE.BoxGeometry(0.14, 0.09, 0.14));
    const offsets: Array<[number, number, number]> = [
      [-0.14, headSize / 2 + 0.025, 0.1], [0.02, headSize / 2 + 0.035, 0.12], [0.15, headSize / 2 + 0.025, 0.08],
      [-0.16, headSize / 2 + 0.015, -0.1], [0.14, headSize / 2 + 0.02, -0.09],
    ];
    for (const [px, py, pz] of offsets) {
      const m = new THREE.Mesh(cGeo, hairMat);
      m.position.set(px, py, pz);
      headGroup.add(m);
    }
  } else if (config.hairStyle === 'ponytail') {
    const tie = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.14, 0.08, 0.07)),
      track(new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.7 })),
    );
    tie.position.set(0, 0.06, -headSize / 2 - 0.03);
    const tail = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.34, 0.12)), hairMat);
    tail.position.set(0, -0.14, -headSize / 2 - 0.08);
    headGroup.add(tie, tail);
  } else if (config.hairStyle === 'spiky') {
    const sGeo = track(new THREE.BoxGeometry(0.09, 0.11, 0.09));
    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(sGeo, hairMat);
      spike.position.set(i * 0.12, headSize / 2 + 0.045, 0.04);
      headGroup.add(spike);
    }
  } else if (config.hairStyle === 'cap') {
    const capMat = track(new THREE.MeshStandardMaterial({ color: config.shirtColor, roughness: 0.85 }));
    const dome = new THREE.Mesh(track(new THREE.BoxGeometry(headSize + 0.05, 0.18, headSize + 0.05)), capMat);
    dome.position.set(0, headSize / 2 - 0.06, 0);
    const brim = new THREE.Mesh(track(new THREE.BoxGeometry(headSize + 0.02, 0.04, 0.22)), capMat);
    brim.position.set(0, headSize / 2 - 0.12, headSize / 2 + 0.09);
    headGroup.add(dome, brim);
  }

  // Glowing 3D Golden Crown for the chosen Match King (Qirol)!
  if (options.isKing) {
    const crownGroup = new THREE.Group();
    const goldMat = track(new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.45,
      metalness: 0.72,
      roughness: 0.25,
    }));
    const band = new THREE.Mesh(track(new THREE.BoxGeometry(headSize + 0.08, 0.09, headSize + 0.08)), goldMat);
    crownGroup.add(band);
    const pointGeo = track(new THREE.BoxGeometry(0.08, 0.14, 0.08));
    const offsets: Array<[number, number]> = [
      [-headSize / 2, -headSize / 2],
      [headSize / 2, -headSize / 2],
      [-headSize / 2, headSize / 2],
      [headSize / 2, headSize / 2],
      [0, headSize / 2 + 0.01],
    ];
    for (const [cx, cz] of offsets) {
      const pt = new THREE.Mesh(pointGeo, goldMat);
      pt.position.set(cx, 0.1, cz);
      crownGroup.add(pt);
    }
    const gemMat = track(new THREE.MeshBasicMaterial({ color: '#f43f5e' }));
    const gem = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.07, 0.04)), gemMat);
    gem.position.set(0, 0.01, headSize / 2 + 0.055);
    crownGroup.add(gem);
    crownGroup.position.set(0, headSize / 2 + 0.09, 0);
    headGroup.add(crownGroup);
  }

  root.add(headGroup);

  let nameSprite: THREE.Sprite | null = null;
  if (options.showNameTag) {
    const tagLabel = options.isKing ? `👑 ${config.name || 'Oyinchi'}` : (config.name || 'Oyinchi');
    nameSprite = createNameTagSprite(tagLabel, Boolean(options.isAdmin || options.isKing));
    nameSprite.position.set(0, options.isKing ? 2.48 : 2.24, 0);
    root.add(nameSprite);
  }

  return {
    root,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    nameSprite,
    dispose: () => {
      for (const d of disposables) d.dispose();
      if (nameSprite) {
        nameSprite.material.map?.dispose();
        nameSprite.material.dispose();
      }
    },
  };
}
