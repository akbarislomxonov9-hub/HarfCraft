export type BlockType =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'cobblestone'
  | 'coal_ore'
  | 'copper_ore'
  | 'lapis_ore'
  | 'gold_ore'
  | 'diamond_ore'
  | 'redstone_ore'
  | 'emerald_ore'
  | 'iron_ore'
  | 'oak_log'
  | 'birch_log'
  | 'spruce_log'
  | 'jungle_log'
  | 'leaves'
  | 'vine'
  | 'bee_nest'
  | 'water'
  | 'sand'
  | 'sandstone'
  | 'gravel'
  | 'snow'
  | 'snow_brick'
  | 'ice'
  | 'clay'
  | 'cactus'
  | 'obsidian'
  | 'basalt'
  | 'magma'
  | 'deepslate'
  | 'dripstone'
  | 'lichen'
  | 'brick'
  | 'planks'
  | 'glass'
  | 'melon'
  | 'amethyst'
  | 'prismarine'
  | 'bedrock'
  | 'rose'
  | 'dandelion';

export interface BlockMeta {
  id: BlockType;
  label: string;
  uzLabel: string;
  /** Words whose first letter lets this block survive the letter purge (matches the video rules!) */
  keywords: string[];
  color: string;
  solid: boolean;
  transparent?: boolean;
  emissive?: boolean;
}

export const BLOCK_CATALOG: Record<BlockType, BlockMeta> = {
  grass: { id: 'grass', label: 'Grass', uzLabel: "O't blok", keywords: ['G', 'O'], color: '#5fa845', solid: true },
  dirt: { id: 'dirt', label: 'Dirt', uzLabel: 'Tuproq', keywords: ['D', 'T'], color: '#8a5d3b', solid: true },
  stone: { id: 'stone', label: 'Stone', uzLabel: 'Tosh', keywords: ['S', 'T'], color: '#8c9298', solid: true },
  cobblestone: { id: 'cobblestone', label: 'Cobblestone', uzLabel: "Yovvoyi tosh", keywords: ['C', 'S'], color: '#787e85', solid: true },
  coal_ore: { id: 'coal_ore', label: 'Coal Ore', uzLabel: "Ko'mir rudasi", keywords: ['C', 'O', 'K'], color: '#52575e', solid: true },
  copper_ore: { id: 'copper_ore', label: 'Copper Ore', uzLabel: 'Mis rudasi', keywords: ['C', 'O', 'M'], color: '#c47b53', solid: true },
  lapis_ore: { id: 'lapis_ore', label: 'Lapis Ore', uzLabel: 'Lapis rudasi', keywords: ['L', 'O'], color: '#2b5cc7', solid: true },
  gold_ore: { id: 'gold_ore', label: 'Gold Ore', uzLabel: 'Oltin rudasi', keywords: ['G', 'O'], color: '#e5b832', solid: true },
  diamond_ore: { id: 'diamond_ore', label: 'Diamond Ore', uzLabel: 'Olmos rudasi', keywords: ['D', 'O'], color: '#45d4d8', solid: true },
  redstone_ore: { id: 'redstone_ore', label: 'Redstone Ore', uzLabel: 'Qizil tosh', keywords: ['R', 'O'], color: '#d13434', solid: true, emissive: true },
  emerald_ore: { id: 'emerald_ore', label: 'Emerald Ore', uzLabel: 'Zumrad rudasi', keywords: ['E', 'O'], color: '#2ecc71', solid: true },
  iron_ore: { id: 'iron_ore', label: 'Iron Ore', uzLabel: 'Temir rudasi', keywords: ['I', 'O'], color: '#c7a98d', solid: true },
  oak_log: { id: 'oak_log', label: 'Oak Log', uzLabel: 'Eman yogoch', keywords: ['O', 'L', 'W'], color: '#6b4d2e', solid: true },
  birch_log: { id: 'birch_log', label: 'Birch Log', uzLabel: 'Qayin yogoch', keywords: ['B', 'L', 'W'], color: '#ded9ce', solid: true },
  spruce_log: { id: 'spruce_log', label: 'Spruce Log', uzLabel: 'Archa yogoch', keywords: ['S', 'L', 'W'], color: '#4a321e', solid: true },
  jungle_log: { id: 'jungle_log', label: 'Jungle Log', uzLabel: 'Jungli yogoch', keywords: ['J', 'L', 'W'], color: '#5a4626', solid: true },
  leaves: { id: 'leaves', label: 'Leaves', uzLabel: 'Barglar', keywords: ['L', 'B'], color: '#3b8c32', solid: true },
  vine: { id: 'vine', label: 'Vine', uzLabel: 'Liana / Tok', keywords: ['V', 'L'], color: '#2f7a2c', solid: true },
  bee_nest: { id: 'bee_nest', label: 'Bee Nest', uzLabel: 'Asalari uyasi', keywords: ['B', 'A'], color: '#d8a63c', solid: true },
  water: { id: 'water', label: 'Water', uzLabel: 'Suv', keywords: ['W', 'S'], color: '#2d7cd6', solid: false, transparent: true },
  sand: { id: 'sand', label: 'Sand', uzLabel: 'Qum', keywords: ['S', 'Q'], color: '#e2cc8a', solid: true },
  sandstone: { id: 'sandstone', label: 'Sandstone', uzLabel: 'Qumtosh', keywords: ['S', 'Q'], color: '#d2b673', solid: true },
  gravel: { id: 'gravel', label: 'Gravel', uzLabel: "Shag'al", keywords: ['G', 'S'], color: '#8f8b86', solid: true },
  snow: { id: 'snow', label: 'Snow', uzLabel: 'Qor bloki', keywords: ['S', 'Q'], color: '#eff6ff', solid: true },
  snow_brick: { id: 'snow_brick', label: 'Snow Brick', uzLabel: 'Qor qasr g\'ishti', keywords: ['S', 'Q', 'B'], color: '#e2efff', solid: true },
  ice: { id: 'ice', label: 'Ice', uzLabel: 'Muz', keywords: ['I', 'M'], color: '#9ad5f5', solid: true, transparent: true },
  clay: { id: 'clay', label: 'Clay', uzLabel: 'Loy', keywords: ['C', 'L'], color: '#9aa4b5', solid: true },
  cactus: { id: 'cactus', label: 'Cactus', uzLabel: 'Kaktus', keywords: ['C', 'K'], color: '#458939', solid: true },
  obsidian: { id: 'obsidian', label: 'Obsidian', uzLabel: 'Obsidian', keywords: ['O'], color: '#221536', solid: true },
  basalt: { id: 'basalt', label: 'Basalt', uzLabel: 'Bazalt', keywords: ['B'], color: '#494952', solid: true },
  magma: { id: 'magma', label: 'Magma', uzLabel: 'Magma', keywords: ['M'], color: '#e65e1f', solid: true, emissive: true },
  deepslate: { id: 'deepslate', label: 'Deepslate', uzLabel: 'Chuqur slanets', keywords: ['D', 'C'], color: '#3b4048', solid: true },
  dripstone: { id: 'dripstone', label: 'Dripstone', uzLabel: 'Stalaktit', keywords: ['D', 'S'], color: '#8a6f59', solid: true },
  lichen: { id: 'lichen', label: 'Lichen', uzLabel: 'Nurli mox', keywords: ['L', 'G'], color: '#82c4ad', solid: true, emissive: true },
  brick: { id: 'brick', label: 'Brick', uzLabel: "G'isht", keywords: ['B', 'G'], color: '#a84f3f', solid: true },
  planks: { id: 'planks', label: 'Wood Planks', uzLabel: 'Taxta', keywords: ['W', 'P', 'T'], color: '#b88b52', solid: true },
  glass: { id: 'glass', label: 'Glass', uzLabel: 'Oyna', keywords: ['G', 'O'], color: '#b8ecfa', solid: true, transparent: true },
  melon: { id: 'melon', label: 'Melon', uzLabel: 'Tarvuz', keywords: ['M', 'T'], color: '#6ba836', solid: true },
  amethyst: { id: 'amethyst', label: 'Amethyst', uzLabel: 'Ametist', keywords: ['A'], color: '#a464e0', solid: true, emissive: true },
  prismarine: { id: 'prismarine', label: 'Prismarine', uzLabel: 'Prismarin', keywords: ['P'], color: '#4ea89f', solid: true },
  bedrock: { id: 'bedrock', label: 'Bedrock', uzLabel: 'Bedrok', keywords: ['B'], color: '#2b2d30', solid: true },
  rose: { id: 'rose', label: 'Rose', uzLabel: 'Atirgul', keywords: ['R', 'A'], color: '#d93848', solid: false, transparent: true },
  dandelion: { id: 'dandelion', label: 'Dandelion', uzLabel: 'Momaqaymoq', keywords: ['D', 'M'], color: '#f5d027', solid: false, transparent: true },
};

export const HOTBAR_BLOCKS: BlockType[] = [
  'snow_brick',
  'snow',
  'ice',
  'cobblestone',
  'planks',
  'grass',
  'brick',
  'vine',
  'glass',
];

export function doesBlockMatchLetter(block: BlockType, letter: string): boolean {
  const upper = letter.toUpperCase();
  const meta = BLOCK_CATALOG[block];
  if (!meta) return false;
  if (meta.keywords.includes(upper)) return true;
  return meta.label.toUpperCase().startsWith(upper);
}

export const ACTIVE_LETTERS = ['C', 'L', 'B', 'V', 'O', 'G', 'R', 'S', 'W', 'D'] as const;

export const LETTER_HINTS: Record<string, string> = {
  C: 'Cobblestone · Coal Ore · Copper Ore · Clay · Cactus',
  L: 'Leaves · Lapis Ore · Lichen · Log (Oak/Birch)',
  B: 'Bee Nest · Birch · Brick · Basalt · Bedrock',
  V: 'Vine (Liana)',
  O: 'Oak Log · Obsidian · Ore (barcha rudalar!)',
  G: 'Grass · Gravel · Gold Ore · Glass',
  R: 'Redstone Ore · Rose (Atirgul)',
  S: 'Stone · Sand · Snow · Spruce · Sandstone',
  W: 'Water · Wood Planks · Log',
  D: 'Dirt · Deepslate · Diamond Ore · Dripstone · Dandelion',
};

export interface ZoneDef {
  id: number;
  name: string;
  subtitle: string;
  gridX: number;
  gridZ: number;
  centerX: number;
  centerZ: number;
  spawnY: number;
  skyColor: string;
  fogColor: string;
  accent: string;
  description: string;
}

export const ZONE_SIZE = 24;
export const ZONE_GAP = 0;
export const ZONE_STRIDE = ZONE_SIZE + ZONE_GAP; // 24 — seamless solid continent!

function makeZone(
  id: number,
  name: string,
  subtitle: string,
  gridX: number,
  gridZ: number,
  spawnY: number,
  skyColor: string,
  fogColor: string,
  accent: string,
  description: string,
): ZoneDef {
  return {
    id,
    name,
    subtitle,
    gridX,
    gridZ,
    centerX: gridX * ZONE_STRIDE + ZONE_SIZE / 2,
    centerZ: gridZ * ZONE_STRIDE + ZONE_SIZE / 2,
    spawnY,
    skyColor,
    fogColor,
    accent,
    description,
  };
}

export const ZONES: ZoneDef[] = [
  makeZone(0, "Qishki Qor Arena", 'Snow Castle Arena', 0, 0, 9, '#a5ccf0', '#cfe5fb', '#38bdf8', 'Qor qasr, uchar Qor bobo, qor yog\'ishi va qor to\'plari o\'yini!'),
  makeZone(1, "Qorli Tog'lar", 'Snowy Peaks', 1, 0, 12, '#a8cdf0', '#cfe2f7', '#38bdf8', 'Baland qorli cho\'qqilar, muz ko\'li va archa daraxtlari.'),
  makeZone(2, 'Sahro Oasis', 'Desert Oasis', 2, 0, 9, '#f7cf8b', '#fae2b8', '#f59e0b', 'Qumtosh ehromi, kaktuslar va salqin voha hovuzi.'),
  makeZone(3, "Chuqur G'or", 'Dripstone Cave', 3, 0, 8, '#1e2436', '#2a334a', '#60a5fa', 'Stalaktitlar, Lapis, Ko\'mir, Qizil tosh va nurli mox.'),
  makeZone(4, 'Asal va Qayin', 'Birch & Bee Grove', 4, 0, 9, '#8bc8ff', '#b8deff', '#facc15', 'Qayin daraxtlari, asalari uyalari (Bee Nest) va shag\'al.'),
  makeZone(5, 'Vulqon Vodiy', 'Volcanic Basalt', 0, 1, 10, '#4f2820', '#6b3629', '#fb923c', 'Bazalt, obsidian, magma oqimi va Redstone tomirlari.'),
  makeZone(6, 'Tropik Jungli', 'Jungle Vines', 1, 1, 11, '#58b3a0', '#8bd1c1', '#22c55e', 'Baland jungli daraxtlari, osilgan lianalar (Vine) va tarvuzlar.'),
  makeZone(7, 'Okean Sohili', 'Coral Ocean', 2, 1, 8, '#4ea6ed', '#8fc6f7', '#2dd4bf', 'Suv ko\'rfazi, prismarin qoyalari va yog\'och pristan.'),
  makeZone(8, 'Kristall Kon', 'Crystal Mine', 3, 1, 9, '#231c3d', '#34295c', '#c084fc', 'Olmos, zumrad, ametist kristallari va temir rudalari.'),
  makeZone(9, 'Osmon Orollari', 'Sky Islands', 4, 1, 14, '#70b9ff', '#b8e0ff', '#f472b6', 'Havodagi suzuvchi orollar, g\'isht minora, oyna va oltin.'),
];

export type GenderType = 'male' | 'female';
export type FaceShapeType = 'round' | 'oval' | 'square' | 'sharp';
export type EyebrowStyleType = 'soft' | 'thick' | 'arched';
export type HairStyleType = 'short' | 'long' | 'curly' | 'ponytail' | 'spiky' | 'cap';
export type ShirtStyleType = 'tshirt' | 'hoodie' | 'jacket' | 'flannel' | 'tank' | 'suit';
export type SmileStyleType = 'happy' | 'cool' | 'neutral' | 'wink';

export interface AvatarConfig {
  name: string;
  gender: GenderType;
  faceShape: FaceShapeType;
  skinTone: string;
  eyeColor: string;
  eyebrowStyle: EyebrowStyleType;
  hairStyle: HairStyleType;
  hairColor: string;
  shirtStyle: ShirtStyleType;
  shirtColor: string;
  pantsColor: string;
  shoesColor: string;
  smileStyle: SmileStyleType;
  blush: boolean;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  name: 'Oyinchi',
  gender: 'male',
  faceShape: 'oval',
  skinTone: '#f1c29b',
  eyeColor: '#3b82f6',
  eyebrowStyle: 'soft',
  hairStyle: 'short',
  hairColor: '#2d1e14',
  shirtStyle: 'hoodie',
  shirtColor: '#2563eb',
  pantsColor: '#1e293b',
  shoesColor: '#0f172a',
  smileStyle: 'happy',
  blush: false,
};

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  goal: number;
  durationSec: number;
  metric: 'jump' | 'break' | 'place' | 'sticker' | 'zone' | 'move_near_friend' | 'chat';
  reward: number;
}

export const CHALLENGES: ChallengeDef[] = [
  { id: 'break_3', title: 'Tezkor Qazuvchi', description: '3 ta blok sindiring!', goal: 3, durationSec: 18, metric: 'break', reward: 150 },
  { id: 'place_4', title: 'Usta Quruvchi', description: '4 ta blok joylashtiring!', goal: 4, durationSec: 20, metric: 'place', reward: 150 },
  { id: 'jump_5', title: 'Sakrash Musobaqasi', description: '5 marta sakrang!', goal: 5, durationSec: 15, metric: 'jump', reward: 120 },
  { id: 'sticker_1', title: 'Do\'stga Stiker', description: 'Chatga 1 ta stiker yoki GIF yuboring!', goal: 1, durationSec: 16, metric: 'sticker', reward: 100 },
  { id: 'change_zone', title: 'Sayohat Sharti', description: 'Boshqa bir zonaga o\'ting (1–10)!', goal: 1, durationSec: 20, metric: 'zone', reward: 180 },
  { id: 'chat_1', title: 'Salom Aytish', description: 'Chatda do\'stlaringizga xabar yozing!', goal: 1, durationSec: 18, metric: 'chat', reward: 100 },
  { id: 'near_friend', title: 'Do\'st Yonida', description: 'Do\'stingiz bilan birga turing (yoki yangi balandlikka chiqing)!', goal: 1, durationSec: 16, metric: 'move_near_friend', reward: 200 },
];

export interface StickerDef {
  id: string;
  emoji: string;
  label: string;
  bg: string;
  soundId: SoundPresetId;
}

export type SoundPresetId = 'none' | 'pop' | 'victory' | 'boing' | 'airhorn' | 'applause' | 'laugh' | 'alarm' | 'whoosh';

export const STICKERS: StickerDef[] = [
  { id: 'gg', emoji: '🏆', label: 'GG!', bg: '#f59e0b', soundId: 'victory' },
  { id: 'fire', emoji: '🔥', label: 'Olóv!', bg: '#ef4444', soundId: 'airhorn' },
  { id: 'panic', emoji: '😱', label: 'Vay!', bg: '#8b5cf6', soundId: 'alarm' },
  { id: 'laugh', emoji: '😂', label: 'Xaxaxa', bg: '#06b6d4', soundId: 'laugh' },
  { id: 'clap', emoji: '👏', label: 'Ofarin!', bg: '#10b981', soundId: 'applause' },
  { id: 'heart', emoji: '💚', label: 'Zo\'r!', bg: '#22c55e', soundId: 'pop' },
  { id: 'boing', emoji: '🐸', label: 'Sakradik', bg: '#84cc16', soundId: 'boing' },
  { id: 'diamond', emoji: '💎', label: 'Olmos!', bg: '#3b82f6', soundId: 'whoosh' },
  { id: 'crown', emoji: '👑', label: 'Qirol!', bg: '#eab308', soundId: 'victory' },
  { id: 'party', emoji: '🎉', label: 'Bayram!', bg: '#ec4899', soundId: 'applause' },
  { id: 'wave', emoji: '👋', label: 'Salom!', bg: '#14b8a6', soundId: 'pop' },
  { id: 'skull', emoji: '💀', label: 'Tushdim', bg: '#64748b', soundId: 'boing' },
];

export interface PresetGifDef {
  id: string;
  title: string;
  emoji: string;
  accent: string;
  secondary: string;
  animation: 'bounce' | 'spin' | 'shake' | 'zoom';
  soundId: SoundPresetId;
}

export const PRESET_GIFS: PresetGifDef[] = [
  { id: 'clutch', title: 'CLUTCH! YES!', emoji: '💎', accent: '#22d3ee', secondary: '#0f172a', animation: 'zoom', soundId: 'victory' },
  { id: 'gone_panic', title: 'YORDAM! TUSHIB KETDIM!', emoji: '😱', accent: '#f97316', secondary: '#450a0a', animation: 'shake', soundId: 'alarm' },
  { id: 'party_time', title: 'BAYRAM! URA!', emoji: '🎉', accent: '#ec4899', secondary: '#3b0764', animation: 'bounce', soundId: 'applause' },
  { id: 'king_crown', title: 'YANGI QIROL!', emoji: '👑', accent: '#facc15', secondary: '#422006', animation: 'zoom', soundId: 'airhorn' },
  { id: 'haha', title: 'XAXAXA ZO\'R BO\'LDI', emoji: '😂', accent: '#38bdf8', secondary: '#082f49', animation: 'shake', soundId: 'laugh' },
  { id: 'rocket', title: 'TEZDA YUGUR!', emoji: '🚀', accent: '#4ade80', secondary: '#052e16', animation: 'spin', soundId: 'whoosh' },
];

export interface SoundPresetDef {
  id: SoundPresetId;
  label: string;
}

export const SOUND_PRESETS: SoundPresetDef[] = [
  { id: 'none', label: "Ovozsiz" },
  { id: 'victory', label: "G'alaba" },
  { id: 'airhorn', label: 'Signal / Horn' },
  { id: 'applause', label: 'Qarsaklar' },
  { id: 'laugh', label: 'Kulgi SFX' },
  { id: 'alarm', label: 'Xavf signali' },
  { id: 'boing', label: 'Sakrama' },
  { id: 'whoosh', label: 'Shamolday' },
  { id: 'pop', label: 'Pop ovoz' },
];

export interface MusicTrackDef {
  id: string;
  label: string;
  bpm: number;
  mood: string;
}

export const PRESET_MUSIC_TRACKS: MusicTrackDef[] = [
  { id: 'peaceful', label: 'Sokin O\'tloq', bpm: 84, mood: 'Mayin pianino va sintezator' },
  { id: 'cave', label: 'G\'or Sadosi', bpm: 72, mood: 'Sirli kristall ohang' },
  { id: 'panic', label: 'Harf Poygasi', bpm: 132, mood: 'Tezkor energiya ritmi' },
  { id: 'sky', label: 'Osmon Parvozi', bpm: 96, mood: 'Yorug\' chiptune kuyi' },
  { id: 'festival', label: 'Do\'stlar Bazmi', bpm: 118, mood: 'Quvnoq raqs ritmi' },
];

export interface PlayerState {
  id: string;
  name: string;
  avatar: AvatarConfig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  zoneId: number;
  isAdmin: boolean;
  score: number;
  hearts: number;
  walking: boolean;
  mining: boolean;
  groupId?: string;
  groupName?: string;
  squadMark?: SquadMarkId;
  emote?: EmoteId | null;
  emoteAt?: number;
  isKing?: boolean;
}

export type EmoteId = 'wave' | 'dance' | 'cheer' | 'clap' | 'bow' | 'sit' | 'spin' | 'sleep';

export interface EmoteDef {
  id: EmoteId;
  emoji: string;
  label: string;
  durationMs: number;
}

export const EMOTE_DEFS: EmoteDef[] = [
  { id: 'wave', emoji: '👋', label: "Qo'l silkitish", durationMs: 3200 },
  { id: 'dance', emoji: '💃', label: 'Raqs', durationMs: 6500 },
  { id: 'cheer', emoji: '🎉', label: 'Olqish', durationMs: 3600 },
  { id: 'clap', emoji: '👏', label: 'Qarsak', durationMs: 3200 },
  { id: 'bow', emoji: '🙇', label: "Ta'zim", durationMs: 2800 },
  { id: 'sit', emoji: '🪑', label: "O'tirish", durationMs: 12000 },
  { id: 'spin', emoji: '🌀', label: 'Aylanish', durationMs: 2600 },
  { id: 'sleep', emoji: '😴', label: 'Yotish', durationMs: 12000 },
];

export type InviteKind = 'meet' | 'duel_1v1' | 'king_match';
export type DuelMode = 'snowball' | 'sword' | 'mixed';

export interface FriendInvite {
  id: string;
  fromPlayerId: string;
  fromName: string;
  toPlayerId: string;
  kind: InviteKind;
  duelMode?: DuelMode;
  roomId?: string;
  sentAt: number;
}

export interface OnlinePlayerBrief {
  id: string;
  name: string;
  photoUrl?: string | null;
  roomId: string | null;
  roomName: string | null;
}

export const MATCH_MAX_PLAYERS = 10;

export type SquadMarkId = 'leader' | 'shield' | 'sword' | 'sniper' | 'frost' | 'fire';

export interface SquadMarkDef {
  id: SquadMarkId;
  emoji: string;
  label: string;
  color: string;
}

export const SQUAD_MARKS: SquadMarkDef[] = [
  { id: 'leader', emoji: '⭐', label: 'Sardor', color: '#facc15' },
  { id: 'shield', emoji: '🛡️', label: 'Himoyachi', color: '#38bdf8' },
  { id: 'sword', emoji: '⚔️', label: 'Hujumchi', color: '#fb7185' },
  { id: 'sniper', emoji: '🎯', label: 'Mergan', color: '#a78bfa' },
  { id: 'frost', emoji: '❄️', label: 'Qor Ustasi', color: '#67e8f9' },
  { id: 'fire', emoji: '🔥', label: 'Olov', color: '#fb923c' },
];

export interface GroupMember {
  playerId: string;
  name: string;
  mark: SquadMarkId;
  isLeader: boolean;
}

export interface GroupState {
  id: string;
  code: string;
  name: string;
  leaderId: string;
  members: GroupMember[];
}

export interface GroupVoiceMessage {
  id: string;
  fromPlayerId: string;
  fromName: string;
  fromMark?: SquadMarkId;
  audioUrl?: string;
  soundId?: SoundPresetId;
  label?: string;
  timestamp: number;
}

export interface PlayerProgress {
  level: number;
  xp: number;
  streakDays: number;
  lastPlayDate: string; // YYYY-MM-DD
  dailyXpEarned: number;
  unlockedRewardIds: string[];
}

/** Hard daily-play leveling curve: Level 1->2 = 600 XP, 2->3 = 1,230 XP, 5->6 = ~4,950 XP */
export function xpForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return 600 + (safe - 1) * 450 + Math.floor(Math.pow(safe - 1, 1.65) * 180);
}

export const SANTA_LEVEL_REWARDS: GiftItemDef[] = [
  { id: 'santa_blade', name: 'Qor Bobo Qilichi', kind: 'weapon', emoji: '🗡️', color: '#38bdf8', desc: 'Afsonaviy muz qilich (X)' },
  { id: 'salute_cannon', name: 'Salyut Zambaragi', kind: 'weapon', emoji: '🎆', color: '#fb7185', desc: 'Bayram salyutlarini otadi!' },
  { id: 'dragon_wings', name: 'Muz Ajdarho Qanoti', kind: 'gift', emoji: '🪽', color: '#7dd3fc', desc: 'Qor Bobo maxsus qanoti' },
  { id: 'diamond_shield', name: 'Olmos Qalqon', kind: 'gift', emoji: '🛡️', color: '#22d3ee', desc: '10 talik match himoyasi' },
  { id: 'gold_snow_crown', name: 'Oltin Qor Toji', kind: 'gift', emoji: '👑', color: '#facc15', desc: 'Daraja ko\'tarilgan qirol toji' },
  { id: 'north_star_wand', name: 'Shimoliy Yulduz', kind: 'weapon', emoji: '🌟', color: '#fde047', desc: 'Yorqin yulduz uchqunlari' },
  { id: 'ice_rifle', name: 'Muzli Miltiq', kind: 'weapon', emoji: '🧊', color: '#818cf8', desc: 'Tezkor qor zanjiri otadi' },
  { id: 'sleigh_boots', name: 'Chana Etiklari', kind: 'gift', emoji: '🥾', color: '#f97316', desc: 'Tezkor qor yugurishi' },
  { id: 'santa_hat', name: 'Qor Bobo Qalpog\'i', kind: 'gift', emoji: '🎅', color: '#ef4444', desc: 'Haqiqiy Qor Bobo belgisi' },
  { id: 'legendary_chest', name: 'Bayram Sandig\'i', kind: 'heal', emoji: '🎁', color: '#c084fc', desc: 'Jonlarni to\'liq tiklaydi' },
];

export interface JoinRequest {
  id: string;
  playerId: string;
  playerName: string;
  avatar: AvatarConfig;
  requestedAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  kind: 'text' | 'sticker' | 'gif' | 'system';
  text?: string;
  stickerId?: string;
  gifPresetId?: string;
  gifUrl?: string;
  soundId?: SoundPresetId;
  soundUrl?: string;
  timestamp: number;
}

export interface GifBroadcast {
  id: string;
  senderName: string;
  caption?: string;
  presetId?: string;
  gifUrl?: string;
  soundId?: SoundPresetId;
  soundUrl?: string;
  sentAt: number;
}

export type RoundPhase = 'idle' | 'countdown' | 'gone' | 'restored';

export interface RoundState {
  phase: RoundPhase;
  letter: string | null;
  secondsRemaining: number;
  nextRoundInSec: number;
  roundNumber: number;
  challenge: ChallengeDef | null;
  challengeSecondsLeft: number;
  challengeCompletedBy: string[];
}

export interface MusicState {
  playing: boolean;
  trackId: string;
  customUrl: string | null;
  customName: string | null;
  volume: number;
  updatedAt: number;
}

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  photoUrl?: string | null;
  friends: string[]; // list of friend usernames
  createdAt: number;
}

export interface FriendRequest {
  id: string;
  fromPlayerId: string;
  fromUsername: string;
  toPlayerId: string;
  sentAt: number;
}

export interface WhisperMessage {
  id: string;
  fromPlayerId: string;
  fromUsername: string;
  toPlayerId: string;
  toUsername: string;
  text: string;
  timestamp: number;
}

export type ServerMode = 'winter_freeplay' | 'letter_game';

export interface GiftItemDef {
  id: string;
  name: string;
  kind: 'weapon' | 'gift' | 'heal';
  emoji: string;
  color: string;
  desc: string;
}

export const GIFT_ITEMS: GiftItemDef[] = [
  { id: 'snow_cannon', name: 'Qor Zambaragi', kind: 'weapon', emoji: '❄️', color: '#38bdf8', desc: '3 ta qor to\'pini birdan otadi!' },
  { id: 'diamond_sword', name: 'Olmos Qilich', kind: 'weapon', emoji: '⚔️', color: '#22d3ee', desc: 'Afsonaviy sovg\'a qilich' },
  { id: 'frost_bow', name: 'Muz Yoyi', kind: 'weapon', emoji: '🏹', color: '#818cf8', desc: 'Tez uchuvchi muz o\'qi' },
  { id: 'snow_wand', name: 'Qor Sehr Tayog\'i', kind: 'weapon', emoji: '🪄', color: '#c084fc', desc: 'Yaltiroq qor uchqunlari' },
  { id: 'firework', name: 'Mushak Raketa', kind: 'gift', emoji: '🎆', color: '#fb7185', desc: 'Bayram mushagini otadi!' },
  { id: 'golden_apple', name: 'Oltin Olma', kind: 'heal', emoji: '🍎', color: '#facc15', desc: 'Jonlarni to\'liq tiklaydi' },
  { id: 'ice_shield', name: 'Muz Qalqoni', kind: 'gift', emoji: '🛡️', color: '#67e8f9', desc: 'Qor jangidan himoya' },
  { id: 'golden_crown', name: 'Oltin Toj', kind: 'gift', emoji: '👑', color: '#fbbf24', desc: 'Qor Boboning maxsus sovg\'asi' },
];

export interface PresetServerDef {
  id: string;
  name: string;
  startZoneId: number;
  mode: ServerMode;
  welcomeText: string;
}

export const OPEN_SERVER_PRESETS: PresetServerDef[] = [
  { id: 'srv_public_main', name: 'Umumiy Qishki Server', startZoneId: 0, mode: 'winter_freeplay', welcomeText: "Vaqt yo'q — erkin qor jangi, qor qasr va Qor bobo sovg'alari!" },
  { id: 'srv_snow_battle', name: "Qor To'pi Jang Arenasi", startZoneId: 0, mode: 'winter_freeplay', welcomeText: "Do'stlar bilan cheksiz qor to'pi oting va sovg'a sandiqlarini tering!" },
  { id: 'srv_ice_castle', name: 'Muz Qasr Quruvchilari', startZoneId: 1, mode: 'winter_freeplay', welcomeText: "Qorli tog'larda birga ulkan qasrlar quring! Vaqt cheklovi yo'q." },
  { id: 'srv_santa_village', name: 'Qor Bobo Qishlog\'i', startZoneId: 0, mode: 'winter_freeplay', welcomeText: "Qor bobo har doim sovg'a sandiqlari tashlab o'tadi — barchasini yig'ing!" },
  { id: 'srv_desert_open', name: 'Sahro Oasis (Ochiq)', startZoneId: 2, mode: 'winter_freeplay', welcomeText: "Issiq sahroda qishki sovg'alar va erkin qurilish!" },
  { id: 'srv_cave_open', name: "Chuqur G'or Ekspeditsiya", startZoneId: 3, mode: 'winter_freeplay', welcomeText: "Olmos va ametist qazish uchun do'stlar bilan ochiq server!" },
  { id: 'srv_birch_open', name: 'Asal va Qayin Bog\'i', startZoneId: 4, mode: 'winter_freeplay', welcomeText: "Sokin bog'da hayvonlar bilan sayr va do'stlashish." },
  { id: 'srv_jungle_open', name: 'Tropik Jungli (Ochiq)', startZoneId: 6, mode: 'winter_freeplay', welcomeText: "Lianalar va daraxtlar orasida erkin sarguzasht!" },
  { id: 'srv_crystal_open', name: 'Kristall Kon (Ochiq)', startZoneId: 8, mode: 'winter_freeplay', welcomeText: "Cheksiz boylik va sovg'a sandiqlari dunyosi." },
  { id: 'srv_harf_arena', name: 'Harf Poygasi (Klassik)', startZoneId: 0, mode: 'letter_game', welcomeText: "Har 60 soniyada harf tushadi — mos blok ustida qoling!" },
];

export interface ServerSummary {
  id: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  isLocked: boolean;
  chatLocked?: boolean;
  autoAccept: boolean;
  startZoneId: number;
  mode?: ServerMode;
  isMatch?: boolean;
  matchKind?: 'standard' | 'duel_1v1' | 'king_match';
  duelMode?: DuelMode;
  kingPlayerId?: string | null;
  roundPhase: RoundPhase;
  activeLetter: string | null;
  pendingRequests: number;
  createdAt: number;
}

export interface ServerSnapshot {
  server: ServerSummary;
  players: PlayerState[];
  adminId: string;
  round: RoundState;
  music: MusicState;
  chat: ChatMessage[];
  blockChanges: Array<{ x: number; y: number; z: number; type: BlockType | null }>;
  joinRequests: JoinRequest[];
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | { type: 'lobby:subscribe' }
  | {
      type: 'server:create';
      payload: {
        name: string;
        maxPlayers: number;
        isLocked: boolean;
        autoAccept: boolean;
        startZoneId: number;
        mode?: ServerMode;
        avatar: AvatarConfig;
      };
    }
  | {
      type: 'server:request_join';
      payload: {
        serverId: string;
        avatar: AvatarConfig;
      };
    }
  | { type: 'server:cancel_request'; payload: { serverId: string } }
  | { type: 'server:respond_request'; payload: { requestId: string; accept: boolean } }
  | { type: 'server:toggle_lock'; payload: { isLocked: boolean } }
  | { type: 'server:toggle_chat_lock'; payload: { chatLocked: boolean } }
  | { type: 'server:toggle_auto_accept'; payload: { autoAccept: boolean } }
  | { type: 'server:set_max_players'; payload: { maxPlayers: number } }
  | { type: 'server:transfer_admin'; payload: { targetPlayerId: string } }
  | { type: 'server:kick_player'; payload: { targetPlayerId: string } }
  | { type: 'server:leave' }
  | { type: 'chat:whisper'; payload: { targetPlayerId: string; text: string } }
  | { type: 'friend:request'; payload: { targetPlayerId?: string; targetUsername?: string } }
  | { type: 'friend:respond'; payload: { requestId: string; fromPlayerId: string; accept: boolean } }
  | { type: 'server:trigger_letter'; payload?: { letter?: string } }
  | { type: 'server:trigger_challenge' }
  | { type: 'santa:drop_chest'; payload?: { tier?: 'normal' | 'mega' } }
  | { type: 'group:create'; payload: { name: string } }
  | { type: 'group:join'; payload: { groupCode: string } }
  | { type: 'group:leave' }
  | { type: 'group:set_mark'; payload: { targetPlayerId: string; mark: SquadMarkId } }
  | { type: 'group:voice'; payload: { audioUrl?: string; soundId?: SoundPresetId; label?: string } }
  | { type: 'match:join_group'; payload: { serverName?: string; startZoneId?: number; avatar: AvatarConfig } }
  | { type: 'match:create_custom'; payload: { kind: 'duel_1v1' | 'king_match'; duelMode?: DuelMode; kingPlayerId?: string; serverName?: string; avatar: AvatarConfig } }
  | { type: 'match:set_king'; payload: { targetPlayerId: string } }
  | { type: 'match:sword_hit'; payload: { targetPlayerId: string } }
  | { type: 'match:snowball_hit'; payload: { targetPlayerId: string } }
  | { type: 'friend:invite'; payload: { targetPlayerId?: string; targetUsername?: string; kind: InviteKind; duelMode?: DuelMode } }
  | { type: 'friend:invite_respond'; payload: { inviteId: string; fromPlayerId: string; accept: boolean; avatar: AvatarConfig } }
  | { type: 'call:voice'; payload: { peerId?: string; audioUrl?: string; soundId?: SoundPresetId; label?: string } }
  | { type: 'call:chat'; payload: { peerId?: string; text: string } }
  | { type: 'player:emote'; payload: { emote: EmoteId | null } }
  | {
      type: 'player:move';
      payload: { x: number; y: number; z: number; yaw: number; pitch: number; zoneId: number; walking: boolean; mining: boolean; hearts: number };
    }
  | { type: 'player:avatar'; payload: { avatar: AvatarConfig } }
  | { type: 'player:fell'; payload: { zoneId: number; livesLeft: number } }
  | { type: 'block:update'; payload: { x: number; y: number; z: number; blockType: BlockType | null } }
  | { type: 'challenge:progress'; payload: { metric: ChallengeDef['metric']; delta?: number } }
  | {
      type: 'chat:send';
      payload: {
        kind: 'text' | 'sticker' | 'gif';
        text?: string;
        stickerId?: string;
        gifPresetId?: string;
        gifUrl?: string;
        soundId?: SoundPresetId;
        soundUrl?: string;
      };
    }
  | {
      type: 'music:control';
      payload: {
        playing?: boolean;
        trackId?: string;
        customUrl?: string | null;
        customName?: string | null;
        volume?: number;
      };
    };

// Server -> Client WebSocket messages
export type ServerMessage =
  | { type: 'welcome'; payload: { playerId: string; servers: ServerSummary[] } }
  | { type: 'servers:list'; payload: { servers: ServerSummary[] } }
  | { type: 'request:pending'; payload: { serverId: string; serverName: string; requestId: string } }
  | { type: 'request:declined'; payload: { serverId: string; serverName: string; reason?: string } }
  | { type: 'request:received'; payload: { request: JoinRequest } }
  | { type: 'request:removed'; payload: { requestId: string } }
  | { type: 'server:joined'; payload: { snapshot: ServerSnapshot } }
  | { type: 'server:meta'; payload: { server: ServerSummary; adminId: string } }
  | { type: 'server:kicked'; payload: { reason: string } }
  | { type: 'server:error'; payload: { message: string } }
  | { type: 'player:joined'; payload: { player: PlayerState } }
  | { type: 'player:left'; payload: { playerId: string } }
  | { type: 'player:updated'; payload: { player: PlayerState } }
  | { type: 'block:updated'; payload: { x: number; y: number; z: number; blockType: BlockType | null } }
  | { type: 'round:update'; payload: { round: RoundState } }
  | { type: 'chat:message'; payload: { message: ChatMessage } }
  | { type: 'chat:whisper_received'; payload: { whisper: WhisperMessage } }
  | { type: 'friend:request_received'; payload: { request: FriendRequest } }
  | { type: 'friend:added'; payload: { friendUsername: string } }
  | { type: 'friend:declined'; payload: { fromUsername: string } }
  | { type: 'gif:broadcast'; payload: { broadcast: GifBroadcast } }
  | { type: 'music:update'; payload: { music: MusicState } }
  | { type: 'group:update'; payload: { group: GroupState | null } }
  | { type: 'group:voice_received'; payload: { message: GroupVoiceMessage } }
  | { type: 'santa:chest_drop'; payload: { tier: 'normal' | 'mega' } }
  | { type: 'match:hit'; payload: { fromName: string; damage: number; weapon?: 'sword' | 'snowball' } }
  | { type: 'match:king_changed'; payload: { kingPlayerId: string; kingName: string } }
  | { type: 'match:duel_score'; payload: { scores: Record<string, number>; winnerName?: string; targetScore: number } }
  | { type: 'friend:invite_received'; payload: { invite: FriendInvite } }
  | { type: 'friend:invite_accepted'; payload: { byId: string; byName: string; roomId: string; kind: InviteKind; duelMode?: DuelMode } }
  | { type: 'friend:invite_declined'; payload: { byName: string } }
  | { type: 'call:voice_received'; payload: { message: GroupVoiceMessage } }
  | { type: 'call:chat_received'; payload: { message: ChatMessage } }
  | { type: 'lobby:players_online'; payload: { players: OnlinePlayerBrief[] } };
