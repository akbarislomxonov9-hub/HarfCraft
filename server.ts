import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  ACTIVE_LETTERS,
  CHALLENGES,
  MATCH_MAX_PLAYERS,
  OPEN_SERVER_PRESETS,
  ZONES,
} from './src/shared/types.ts';
import type {
  AvatarConfig,
  BlockType,
  ChallengeDef,
  ChatMessage,
  ClientMessage,
  DuelMode,
  EmoteId,
  FriendInvite,
  GifBroadcast,
  GroupState,
  GroupVoiceMessage,
  JoinRequest,
  MusicState,
  OnlinePlayerBrief,
  PlayerState,
  RoundState,
  ServerMessage,
  ServerMode,
  ServerSnapshot,
  ServerSummary,
  SquadMarkId,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const UPLOAD_DIR = path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/gif': '.gif',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/webm': '.webm',
};

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  serverId: string | null;
  pendingServerId: string | null;
  groupId: string | null;
  lastName: string;
  lastAvatar: AvatarConfig | null;
}

const USERS_FILE = path.resolve(__dirname, 'users.json');

interface StoredUser {
  id: string;
  email: string;
  username: string;
  photoUrl?: string | null;
  salt: string;
  passwordHash: string;
  friends: string[];
  createdAt: number;
}

const sessionTokens = new Map<string, string>(); // token -> userId

function loadUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUsers(users: StoredUser[]): void {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch {
    // Non-fatal fallback
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 20);
}

function makeUsernameSuggestions(baseRaw: string, takenLower: Set<string>): string[] {
  const clean = (sanitizeUsername(baseRaw) || 'player').slice(0, 13);
  const year = new Date().getFullYear();
  const cands = [
    `${clean}_uz`,
    `${clean}_snow`,
    `${clean}${Math.floor(10 + Math.random() * 89)}`,
    `${clean}_craft`,
    `${clean}_${year}`,
    `${clean}_ice`,
  ];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const c of cands) {
    const low = c.toLowerCase();
    if (!seen.has(low) && !takenLower.has(low)) {
      seen.add(low);
      out.push(c);
    }
    if (out.length >= 4) break;
  }
  while (out.length < 4) {
    const extra = `${clean}${Math.floor(100 + Math.random() * 899)}`;
    if (!seen.has(extra.toLowerCase()) && !takenLower.has(extra.toLowerCase())) {
      seen.add(extra.toLowerCase());
      out.push(extra);
    }
  }
  return out;
}

function publicUser(u: StoredUser) {
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    photoUrl: typeof u.photoUrl === 'string' ? u.photoUrl : null,
    friends: Array.isArray(u.friends) ? [...u.friends] : [],
    createdAt: u.createdAt,
  };
}

function addMutualFriendship(nameA: string, nameB: string): void {
  const users = loadUsers();
  const a = users.find((u) => u.username.toLowerCase() === nameA.toLowerCase());
  const b = users.find((u) => u.username.toLowerCase() === nameB.toLowerCase());
  let changed = false;
  if (a && !a.friends.some((f) => f.toLowerCase() === nameB.toLowerCase())) {
    a.friends.push(nameB);
    changed = true;
  }
  if (b && !b.friends.some((f) => f.toLowerCase() === nameA.toLowerCase())) {
    b.friends.push(nameA);
    changed = true;
  }
  if (changed) saveUsers(users);
}

function removeMutualFriendship(nameA: string, nameB: string): void {
  const users = loadUsers();
  let changed = false;
  const a = users.find((u) => u.username.toLowerCase() === nameA.toLowerCase());
  if (a) {
    const next = a.friends.filter((f) => f.toLowerCase() !== nameB.toLowerCase());
    if (next.length !== a.friends.length) {
      a.friends = next;
      changed = true;
    }
  }
  const b = users.find((u) => u.username.toLowerCase() === nameB.toLowerCase());
  if (b) {
    const next = b.friends.filter((f) => f.toLowerCase() !== nameA.toLowerCase());
    if (next.length !== b.friends.length) {
      b.friends = next;
      changed = true;
    }
  }
  if (changed) saveUsers(users);
}

interface RoomState {
  id: string;
  name: string;
  hostName: string;
  maxPlayers: number;
  isLocked: boolean;
  chatLocked: boolean;
  autoAccept: boolean;
  startZoneId: number;
  mode: ServerMode;
  isMatch?: boolean;
  matchKind?: 'standard' | 'duel_1v1' | 'king_match';
  duelMode?: DuelMode;
  kingPlayerId?: string | null;
  duelScores?: Map<string, number>;
  createdAt: number;
  adminId: string;
  players: Map<string, PlayerState>;
  joinRequests: Map<string, JoinRequest>;
  chat: ChatMessage[];
  blockChanges: Map<string, BlockType | null>;
  round: RoundState;
  music: MusicState;
  challengeProgress: Map<string, number>;
  persistent: boolean;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, RoomState>();
const groups = new Map<string, GroupState>();
const pendingInvites = new Map<string, FriendInvite>();

function broadcastOnlinePlayers(): void {
  const users = loadUsers();
  const list: OnlinePlayerBrief[] = Array.from(clients.values()).map((c) => {
    const r = c.serverId ? rooms.get(c.serverId) : null;
    const uname = (c.lastName || '').toLowerCase();
    const matched = uname ? users.find((u) => u.username.toLowerCase() === uname) : undefined;
    return {
      id: c.id,
      name: c.lastName || 'Oyinchi',
      photoUrl: matched?.photoUrl ?? null,
      roomId: r ? r.id : null,
      roomName: r ? r.name : null,
    };
  });
  for (const c of clients.values()) {
    sendJson(c.ws, { type: 'lobby:players_online', payload: { players: list } });
  }
}

function makeGroupCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function broadcastGroupUpdate(group: GroupState): void {
  for (const m of group.members) {
    const c = clients.get(m.playerId);
    if (c) {
      sendJson(c.ws, { type: 'group:update', payload: { group } });
    }
    if (c?.serverId) {
      const room = rooms.get(c.serverId);
      const p = room?.players.get(m.playerId);
      if (room && p) {
        p.groupId = group.id;
        p.groupName = group.name;
        p.squadMark = m.mark;
        broadcastToRoom(room.id, { type: 'player:updated', payload: { player: p } });
      }
    }
  }
}

function removeClientFromGroup(client: ConnectedClient): void {
  if (!client.groupId) return;
  const g = groups.get(client.groupId);
  client.groupId = null;
  if (client.serverId) {
    const room = rooms.get(client.serverId);
    const p = room?.players.get(client.id);
    if (room && p) {
      p.groupId = undefined;
      p.groupName = undefined;
      p.squadMark = undefined;
      broadcastToRoom(room.id, { type: 'player:updated', payload: { player: p } });
    }
  }
  if (!g) return;
  g.members = g.members.filter((m) => m.playerId !== client.id);
  sendJson(client.ws, { type: 'group:update', payload: { group: null } });
  if (g.members.length === 0) {
    groups.delete(g.id);
    return;
  }
  if (g.leaderId === client.id) {
    g.leaderId = g.members[0].playerId;
    g.members.forEach((m, i) => {
      m.isLeader = i === 0;
    });
    if (g.members[0].mark !== 'leader') g.members[0].mark = 'leader';
  }
  broadcastGroupUpdate(g);
}

function makeId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function createInitialRound(mode: ServerMode = 'winter_freeplay'): RoundState {
  return {
    phase: 'idle',
    letter: null,
    secondsRemaining: 0,
    nextRoundInSec: mode === 'letter_game' ? 45 : 0,
    roundNumber: 0,
    challenge: null,
    challengeSecondsLeft: 0,
    challengeCompletedBy: [],
  };
}

function createInitialMusic(): MusicState {
  return {
    playing: false,
    trackId: 'peaceful',
    customUrl: null,
    customName: null,
    volume: 0.45,
    updatedAt: Date.now(),
  };
}

function summarizeRoom(room: RoomState): ServerSummary {
  return {
    id: room.id,
    name: room.name,
    hostName: room.hostName,
    playerCount: room.players.size,
    maxPlayers: room.maxPlayers,
    isLocked: room.isLocked,
    chatLocked: room.chatLocked,
    autoAccept: room.autoAccept,
    startZoneId: room.startZoneId,
    mode: room.mode,
    isMatch: Boolean(room.isMatch),
    matchKind: room.matchKind,
    duelMode: room.duelMode,
    kingPlayerId: room.kingPlayerId ?? null,
    roundPhase: room.round.phase,
    activeLetter: room.round.letter,
    pendingRequests: room.joinRequests.size,
    createdAt: room.createdAt,
  };
}

function getAllSummaries(): ServerSummary[] {
  return Array.from(rooms.values())
    .sort((a, b) => Number(b.persistent) - Number(a.persistent) || b.players.size - a.players.size || b.createdAt - a.createdAt)
    .map(summarizeRoom);
}

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastToRoom(roomId: string, msg: ServerMessage, excludeId?: string): void {
  for (const client of clients.values()) {
    if (client.serverId === roomId && client.id !== excludeId) {
      sendJson(client.ws, msg);
    }
  }
}

function broadcastServersList(): void {
  const payload: ServerMessage = {
    type: 'servers:list',
    payload: { servers: getAllSummaries() },
  };
  for (const client of clients.values()) {
    if (!client.serverId) {
      sendJson(client.ws, payload);
    }
  }
}

function pushSystemChat(room: RoomState, text: string): void {
  const msg: ChatMessage = {
    id: makeId('msg'),
    senderId: 'system',
    senderName: 'Server',
    senderColor: '#f59e0b',
    kind: 'system',
    text,
    timestamp: Date.now(),
  };
  room.chat.push(msg);
  if (room.chat.length > 80) room.chat.shift();
  broadcastToRoom(room.id, { type: 'chat:message', payload: { message: msg } });
}

function buildSnapshot(room: RoomState): ServerSnapshot {
  const blockChanges: Array<{ x: number; y: number; z: number; type: BlockType | null }> = [];
  for (const [key, type] of room.blockChanges.entries()) {
    const [xStr, yStr, zStr] = key.split(',');
    blockChanges.push({ x: Number(xStr), y: Number(yStr), z: Number(zStr), type });
  }
  return {
    server: summarizeRoom(room),
    players: Array.from(room.players.values()),
    adminId: room.adminId,
    round: room.round,
    music: room.music,
    chat: room.chat.slice(-50),
    blockChanges,
    joinRequests: Array.from(room.joinRequests.values()),
  };
}

function sendRoomMeta(room: RoomState): void {
  broadcastToRoom(room.id, {
    type: 'server:meta',
    payload: { server: summarizeRoom(room), adminId: room.adminId },
  });
  broadcastServersList();
}

const BIOME_LANDMARKS: Array<{ x: number; z: number }> = [
  { x: 0, z: 0 },
  { x: 88, z: -48 },
  { x: -92, z: -40 },
  { x: 112, z: 68 },
  { x: -72, z: 76 },
  { x: -136, z: -116 },
  { x: 16, z: 120 },
  { x: 148, z: 14 },
  { x: -144, z: 32 },
  { x: 44, z: -124 },
];

function createSpawnForZone(zoneId: number): { x: number; y: number; z: number } {
  const safeId = Math.max(0, Math.min(BIOME_LANDMARKS.length - 1, zoneId));
  const lm = BIOME_LANDMARKS[safeId];
  const zone = ZONES[safeId] ?? ZONES[0];
  return {
    x: lm.x + (Math.random() - 0.5) * 3,
    y: zone.spawnY + 4,
    z: lm.z + (Math.random() - 0.5) * 3,
  };
}

function pickRandomLetter(prev: string | null): string {
  const pool = ACTIVE_LETTERS.filter((l) => l !== prev);
  return pool[Math.floor(Math.random() * pool.length)];
}

function pickRandomChallenge(): ChallengeDef {
  return CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
}

function startLetterRound(room: RoomState, forcedLetter?: string): void {
  const candidate = forcedLetter && ACTIVE_LETTERS.includes(forcedLetter as (typeof ACTIVE_LETTERS)[number])
    ? forcedLetter
    : pickRandomLetter(room.round.letter);
  room.round = {
    ...room.round,
    phase: 'countdown',
    letter: candidate,
    secondsRemaining: 10,
    nextRoundInSec: 60,
    roundNumber: room.round.roundNumber + 1,
  };
  pushSystemChat(room, `Harf "${candidate}" tushdi! 10 soniyada mos blok ustiga chiqing!`);
  broadcastToRoom(room.id, { type: 'round:update', payload: { round: room.round } });
  sendRoomMeta(room);
}

function startChallenge(room: RoomState): void {
  const ch = pickRandomChallenge();
  room.challengeProgress.clear();
  room.round = {
    ...room.round,
    challenge: ch,
    challengeSecondsLeft: ch.durationSec,
    challengeCompletedBy: [],
  };
  pushSystemChat(room, `Shart: ${ch.title} — ${ch.description} (${ch.durationSec}s)`);
  broadcastToRoom(room.id, { type: 'round:update', payload: { round: room.round } });
}

function admitPlayerToRoom(client: ConnectedClient, room: RoomState, avatar: AvatarConfig): void {
  // Remove from any previous room first
  if (client.serverId && client.serverId !== room.id) {
    removePlayerFromRoom(client);
  }
  const spawn = createSpawnForZone(room.startZoneId);
  const safeName = sanitizeText(avatar.name, 20) || 'Oyinchi';
  const safeAvatar: AvatarConfig = { ...avatar, name: safeName };
  client.lastName = safeName;
  client.lastAvatar = safeAvatar;
  client.serverId = room.id;
  client.pendingServerId = null;

  // If room had no admin connected, promote the first entering player
  if (!room.adminId || !room.players.has(room.adminId)) {
    room.adminId = client.id;
    if (room.persistent) {
      room.hostName = safeName;
    }
  }

  const grp = client.groupId ? groups.get(client.groupId) : null;
  const grpMember = grp?.members.find((m) => m.playerId === client.id);

  const player: PlayerState = {
    id: client.id,
    name: safeName,
    avatar: safeAvatar,
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    yaw: 0,
    pitch: 0,
    zoneId: room.startZoneId,
    isAdmin: room.adminId === client.id,
    score: 0,
    hearts: 10,
    walking: false,
    mining: false,
    groupId: grp?.id,
    groupName: grp?.name,
    squadMark: grpMember?.mark,
    isKing: Boolean(room.kingPlayerId && room.kingPlayerId === client.id),
    emote: null,
  };
  room.players.set(client.id, player);

  sendJson(client.ws, {
    type: 'server:joined',
    payload: { snapshot: buildSnapshot(room) },
  });
  broadcastToRoom(room.id, { type: 'player:joined', payload: { player } }, client.id);
  pushSystemChat(room, `${safeName} serverga qo'shildi!`);
  sendRoomMeta(room);
  broadcastOnlinePlayers();
}

function removePlayerFromRoom(client: ConnectedClient, reason?: string): void {
  const roomId = client.serverId;
  if (!roomId) {
    if (client.pendingServerId) {
      const pendingRoom = rooms.get(client.pendingServerId);
      if (pendingRoom) {
        for (const [reqId, req] of pendingRoom.joinRequests.entries()) {
          if (req.playerId === client.id) {
            pendingRoom.joinRequests.delete(reqId);
            broadcastToRoom(pendingRoom.id, { type: 'request:removed', payload: { requestId: reqId } });
          }
        }
        sendRoomMeta(pendingRoom);
      }
      client.pendingServerId = null;
    }
    return;
  }

  const room = rooms.get(roomId);
  client.serverId = null;
  if (!room) return;

  const leaving = room.players.get(client.id);
  room.players.delete(client.id);
  broadcastToRoom(room.id, { type: 'player:left', payload: { playerId: client.id } });
  if (leaving) {
    pushSystemChat(room, reason ? `${leaving.name} ${reason}` : `${leaving.name} serverdan chiqdi.`);
  }

  // Transfer admin automatically if admin left
  if (room.adminId === client.id) {
    const nextPlayer = room.players.values().next().value as PlayerState | undefined;
    if (nextPlayer) {
      room.adminId = nextPlayer.id;
      nextPlayer.isAdmin = true;
      room.hostName = nextPlayer.name;
      broadcastToRoom(room.id, { type: 'player:updated', payload: { player: nextPlayer } });
      pushSystemChat(room, `${nextPlayer.name} endi server admini!`);
    } else {
      room.adminId = '';
    }
  }

  // Clean up empty non-persistent rooms
  if (room.players.size === 0 && !room.persistent) {
    rooms.delete(room.id);
    broadcastServersList();
    return;
  }

  sendRoomMeta(room);
  broadcastOnlinePlayers();
}

// Seed 10 always-open UNLIMITED public servers so everyone can jump in, play snowballs, build castles & open Santa gifts!
const seedBaseTime = Date.now();
OPEN_SERVER_PRESETS.forEach((preset, idx) => {
  const seededRoom: RoomState = {
    id: preset.id,
    name: preset.name,
    hostName: 'HarfCraft',
    maxPlayers: 9999,
    isLocked: false,
    chatLocked: false,
    autoAccept: true,
    startZoneId: preset.startZoneId,
    mode: preset.mode,
    createdAt: seedBaseTime - idx * 1000,
    adminId: '',
    players: new Map(),
    joinRequests: new Map(),
    chat: [
      {
        id: makeId('msg'),
        senderId: 'system',
        senderName: 'Server',
        senderColor: '#38bdf8',
        kind: 'system',
        text: preset.welcomeText,
        timestamp: Date.now(),
      },
    ],
    blockChanges: new Map(),
    round: createInitialRound(preset.mode),
    music: createInitialMusic(),
    challengeProgress: new Map(),
    persistent: true,
  };
  rooms.set(seededRoom.id, seededRoom);
});

// Authoritative 1-second tick loop for all active rooms (skipped for winter_freeplay — zero timers!)
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;
    if (room.mode === 'winter_freeplay') continue;
    let changed = false;

    // Handle active letter round phases
    if (room.round.phase === 'countdown') {
      room.round.secondsRemaining -= 1;
      changed = true;
      if (room.round.secondsRemaining <= 0) {
        room.round.phase = 'gone';
        room.round.secondsRemaining = 10;
        pushSystemChat(room, `VAQT TUGADI! Faqat "${room.round.letter}" bloklari qoldi! 10 soniyadan keyin qaytadi.`);
        sendRoomMeta(room);
      }
    } else if (room.round.phase === 'gone') {
      room.round.secondsRemaining -= 1;
      changed = true;
      if (room.round.secondsRemaining <= 0) {
        room.round.phase = 'restored';
        room.round.secondsRemaining = 3;
        pushSystemChat(room, `Barcha bloklar qaytib keldi!`);
        sendRoomMeta(room);
      }
    } else if (room.round.phase === 'restored') {
      room.round.secondsRemaining -= 1;
      changed = true;
      if (room.round.secondsRemaining <= 0) {
        room.round.phase = 'idle';
        room.round.letter = null;
        room.round.nextRoundInSec = 60;
        sendRoomMeta(room);
      }
    } else {
      // Idle: tick toward next 60s letter purge
      room.round.nextRoundInSec -= 1;
      if (room.round.nextRoundInSec === 30 && !room.round.challenge) {
        startChallenge(room);
      }
      if (room.round.nextRoundInSec <= 0) {
        startLetterRound(room);
      } else {
        changed = true;
      }
    }

    // Challenge countdown
    if (room.round.challenge) {
      room.round.challengeSecondsLeft -= 1;
      changed = true;
      if (room.round.challengeSecondsLeft <= 0) {
        const title = room.round.challenge.title;
        const count = room.round.challengeCompletedBy.length;
        pushSystemChat(room, `Shart tugadi ("${title}"). Bajarganlar: ${count} ta.`);
        room.round.challenge = null;
        room.round.challengeSecondsLeft = 0;
        room.round.challengeCompletedBy = [];
        room.challengeProgress.clear();
      }
    }

    if (changed) {
      broadcastToRoom(room.id, { type: 'round:update', payload: { round: room.round } });
    }
  }
}, 1000);

function handleClientMessage(client: ConnectedClient, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    return;
  }

  switch (msg.type) {
    case 'lobby:subscribe': {
      sendJson(client.ws, { type: 'servers:list', payload: { servers: getAllSummaries() } });
      return;
    }

    case 'server:create': {
      const name = sanitizeText(msg.payload.name, 32);
      if (!name) {
        sendJson(client.ws, { type: 'server:error', payload: { message: 'Server nomini kiriting!' } });
        return;
      }
      const rawMax = Math.floor(Number(msg.payload.maxPlayers) || 8);
      const maxPlayers = rawMax >= 999 ? 9999 : Math.max(2, Math.min(50, rawMax));
      const startZoneId = Math.max(0, Math.min(ZONES.length - 1, Math.floor(Number(msg.payload.startZoneId) || 0)));
      const mode: ServerMode = msg.payload.mode === 'letter_game' ? 'letter_game' : 'winter_freeplay';
      const roomId = makeId('srv');
      const hostName = sanitizeText(msg.payload.avatar?.name, 20) || 'Admin';

      const room: RoomState = {
        id: roomId,
        name,
        hostName,
        maxPlayers,
        isLocked: Boolean(msg.payload.isLocked),
        chatLocked: false,
        autoAccept: Boolean(msg.payload.autoAccept),
        startZoneId,
        mode,
        createdAt: Date.now(),
        adminId: client.id,
        players: new Map(),
        joinRequests: new Map(),
        chat: [],
        blockChanges: new Map(),
        round: createInitialRound(mode),
        music: createInitialMusic(),
        challengeProgress: new Map(),
        persistent: false,
      };
      rooms.set(roomId, room);
      admitPlayerToRoom(client, room, msg.payload.avatar);
      pushSystemChat(room, `"${name}" serveri yaratildi! Admin: ${hostName}`);
      broadcastServersList();
      return;
    }

    case 'server:request_join': {
      const room = rooms.get(msg.payload.serverId);
      if (!room) {
        sendJson(client.ws, { type: 'server:error', payload: { message: 'Server topilmadi.' } });
        return;
      }
      if (room.isLocked) {
        sendJson(client.ws, {
          type: 'request:declined',
          payload: { serverId: room.id, serverName: room.name, reason: 'Server admin tomonidan yopilgan (bloklangan).' },
        });
        return;
      }
      if (room.players.size >= room.maxPlayers) {
        sendJson(client.ws, {
          type: 'request:declined',
          payload: { serverId: room.id, serverName: room.name, reason: `Server to'la (${room.players.size}/${room.maxPlayers}).` },
        });
        return;
      }

      const safeName = sanitizeText(msg.payload.avatar?.name, 20) || 'Oyinchi';
      const safeAvatar: AvatarConfig = { ...msg.payload.avatar, name: safeName };

      // Auto-accept or no active admin in a persistent room -> admit directly
      if (room.autoAccept || !room.adminId || !room.players.has(room.adminId)) {
        admitPlayerToRoom(client, room, safeAvatar);
        return;
      }

      // Remove any previous duplicate request from this player
      for (const [reqId, existing] of room.joinRequests.entries()) {
        if (existing.playerId === client.id) {
          room.joinRequests.delete(reqId);
        }
      }

      const req: JoinRequest = {
        id: makeId('req'),
        playerId: client.id,
        playerName: safeName,
        avatar: safeAvatar,
        requestedAt: Date.now(),
      };
      room.joinRequests.set(req.id, req);
      client.pendingServerId = room.id;

      sendJson(client.ws, {
        type: 'request:pending',
        payload: { serverId: room.id, serverName: room.name, requestId: req.id },
      });

      const adminClient = clients.get(room.adminId);
      if (adminClient) {
        sendJson(adminClient.ws, { type: 'request:received', payload: { request: req } });
      }
      pushSystemChat(room, `${safeName} serverga qo'shilish so'rovini yubordi.`);
      sendRoomMeta(room);
      return;
    }

    case 'server:cancel_request': {
      const room = rooms.get(msg.payload.serverId);
      if (!room) return;
      for (const [reqId, req] of room.joinRequests.entries()) {
        if (req.playerId === client.id) {
          room.joinRequests.delete(reqId);
          broadcastToRoom(room.id, { type: 'request:removed', payload: { requestId: reqId } });
        }
      }
      client.pendingServerId = null;
      sendRoomMeta(room);
      return;
    }

    case 'server:respond_request': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;

      const req = room.joinRequests.get(msg.payload.requestId);
      if (!req) return;
      room.joinRequests.delete(req.id);
      broadcastToRoom(room.id, { type: 'request:removed', payload: { requestId: req.id } });

      const target = clients.get(req.playerId);
      if (!target) {
        sendRoomMeta(room);
        return;
      }

      if (!msg.payload.accept) {
        target.pendingServerId = null;
        sendJson(target.ws, {
          type: 'request:declined',
          payload: { serverId: room.id, serverName: room.name, reason: 'Admin so\'rovni rad etdi.' },
        });
        pushSystemChat(room, `${req.playerName} so'rovi rad etildi.`);
        sendRoomMeta(room);
        return;
      }

      if (room.players.size >= room.maxPlayers) {
        target.pendingServerId = null;
        sendJson(target.ws, {
          type: 'request:declined',
          payload: { serverId: room.id, serverName: room.name, reason: `Server to'lib qoldi (${room.maxPlayers}).` },
        });
        sendRoomMeta(room);
        return;
      }

      admitPlayerToRoom(target, room, req.avatar);
      return;
    }

    case 'server:toggle_lock': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      room.isLocked = Boolean(msg.payload.isLocked);
      pushSystemChat(room, room.isLocked ? 'Server yopildi (bloklandi).' : 'Server ochildi!');
      sendRoomMeta(room);
      return;
    }

    case 'server:toggle_chat_lock': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      room.chatLocked = Boolean(msg.payload.chatLocked);
      pushSystemChat(room, room.chatLocked ? 'Admin matn yozishni yopdi (hech kim yoza olmaydi).' : 'Admin matn yozishni ochdi!');
      sendRoomMeta(room);
      return;
    }

    case 'server:toggle_auto_accept': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      room.autoAccept = Boolean(msg.payload.autoAccept);
      pushSystemChat(room, room.autoAccept ? "Avto-qabul yoqildi (o'yinchilar darhol kiradi)." : "So'rov rejimi yoqildi (admin Ha/Yo'q tasdiqlaydi).");
      sendRoomMeta(room);
      return;
    }

    case 'server:set_max_players': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      const rawMax = Math.floor(Number(msg.payload.maxPlayers) || 8);
      room.maxPlayers = rawMax >= 999 ? 9999 : Math.max(Math.max(2, room.players.size), Math.min(50, rawMax));
      pushSystemChat(room, `Maksimal o'yinchilar soni: ${room.maxPlayers >= 999 ? 'Cheksiz' : `${room.maxPlayers} ta`}.`);
      sendRoomMeta(room);
      return;
    }

    case 'server:transfer_admin': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      const target = room.players.get(msg.payload.targetPlayerId);
      const oldAdmin = room.players.get(client.id);
      if (!target || target.id === client.id) return;

      if (oldAdmin) {
        oldAdmin.isAdmin = false;
        broadcastToRoom(room.id, { type: 'player:updated', payload: { player: oldAdmin } });
      }
      target.isAdmin = true;
      room.adminId = target.id;
      room.hostName = target.name;
      broadcastToRoom(room.id, { type: 'player:updated', payload: { player: target } });

      // Forward pending join requests to the new admin
      const newAdminClient = clients.get(target.id);
      if (newAdminClient) {
        for (const req of room.joinRequests.values()) {
          sendJson(newAdminClient.ws, { type: 'request:received', payload: { request: req } });
        }
      }
      pushSystemChat(room, `Adminlik ${target.name} ga o'tkazildi!`);
      sendRoomMeta(room);
      return;
    }

    case 'server:kick_player': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      if (msg.payload.targetPlayerId === client.id) return;
      const targetClient = clients.get(msg.payload.targetPlayerId);
      if (!targetClient || targetClient.serverId !== room.id) return;
      removePlayerFromRoom(targetClient, 'serverdan chiqarildi.');
      sendJson(targetClient.ws, { type: 'server:kicked', payload: { reason: 'Admin sizni serverdan chiqardi.' } });
      return;
    }

    case 'server:leave': {
      removePlayerFromRoom(client);
      sendJson(client.ws, { type: 'servers:list', payload: { servers: getAllSummaries() } });
      return;
    }

    case 'server:trigger_letter': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      startLetterRound(room, msg.payload?.letter);
      return;
    }

    case 'server:trigger_challenge': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;
      startChallenge(room);
      return;
    }

    case 'santa:drop_chest': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room) return;
      const tier = msg.payload?.tier === 'mega' ? 'mega' : 'normal';
      broadcastToRoom(room.id, { type: 'santa:chest_drop', payload: { tier } });
      pushSystemChat(room, tier === 'mega' ? "🎆 Qor bobo: Ah-ha-ha-ha-ha! MEGA sovg'a sandiq tushdi!" : "🎅 Qor bobo: Ah-ha-ha-ha-ha! Sovg'a sandiq tushdi!");
      return;
    }

    case 'group:create': {
      removeClientFromGroup(client);
      const name = sanitizeText(msg.payload?.name, 22) || `${client.lastName} guruhi`;
      const code = makeGroupCode();
      const group: GroupState = {
        id: makeId('grp'),
        code,
        name,
        leaderId: client.id,
        members: [{ playerId: client.id, name: client.lastName || 'Oyinchi', mark: 'leader', isLeader: true }],
      };
      groups.set(group.id, group);
      client.groupId = group.id;
      broadcastGroupUpdate(group);
      return;
    }

    case 'group:join': {
      const code = sanitizeText(msg.payload?.groupCode, 10);
      if (!code) return;
      const targetGroup = Array.from(groups.values()).find((g) => g.code === code || g.name.toLowerCase() === code.toLowerCase());
      if (!targetGroup) {
        sendJson(client.ws, { type: 'server:error', payload: { message: `"${code}" kodli guruh topilmadi.` } });
        return;
      }
      if (targetGroup.members.length >= MATCH_MAX_PLAYERS) {
        sendJson(client.ws, { type: 'server:error', payload: { message: `Guruh to'la (maks ${MATCH_MAX_PLAYERS} ta o'yinchi).` } });
        return;
      }
      removeClientFromGroup(client);
      client.groupId = targetGroup.id;
      targetGroup.members.push({
        playerId: client.id,
        name: client.lastName || 'Oyinchi',
        mark: 'frost',
        isLeader: false,
      });
      broadcastGroupUpdate(targetGroup);
      return;
    }

    case 'group:leave': {
      removeClientFromGroup(client);
      return;
    }

    case 'group:set_mark': {
      if (!client.groupId) return;
      const grp = groups.get(client.groupId);
      if (!grp || grp.leaderId !== client.id) return;
      const member = grp.members.find((m) => m.playerId === msg.payload.targetPlayerId);
      if (!member) return;
      const validMarks: SquadMarkId[] = ['leader', 'shield', 'sword', 'sniper', 'frost', 'fire'];
      if (!validMarks.includes(msg.payload.mark)) return;
      member.mark = msg.payload.mark;
      broadcastGroupUpdate(grp);
      return;
    }

    case 'group:voice': {
      if (!client.groupId) return;
      const grp = groups.get(client.groupId);
      if (!grp) return;
      const member = grp.members.find((m) => m.playerId === client.id);
      const audioUrl = typeof msg.payload.audioUrl === 'string' && (msg.payload.audioUrl.startsWith('data:audio/') || msg.payload.audioUrl.startsWith('/uploads/'))
        ? msg.payload.audioUrl
        : undefined;
      const voiceMsg: GroupVoiceMessage = {
        id: makeId('vox'),
        fromPlayerId: client.id,
        fromName: client.lastName || member?.name || 'Oyinchi',
        fromMark: member?.mark,
        audioUrl,
        soundId: msg.payload.soundId,
        label: sanitizeText(msg.payload.label, 60) || undefined,
        timestamp: Date.now(),
      };
      // STRICT PRIVACY: Delivered ONLY to players in the exact same squad/group!
      for (const m of grp.members) {
        const mc = clients.get(m.playerId);
        if (mc) {
          sendJson(mc.ws, { type: 'group:voice_received', payload: { message: voiceMsg } });
        }
      }
      return;
    }

    case 'match:join_group': {
      const grp = client.groupId ? groups.get(client.groupId) : null;
      const safeAvatar: AvatarConfig = { ...msg.payload.avatar, name: sanitizeText(msg.payload.avatar?.name, 20) || 'Oyinchi' };
      client.lastName = safeAvatar.name;
      client.lastAvatar = safeAvatar;

      const squadSize = grp ? grp.members.length : 1;
      // Find an existing open match room that fits the whole squad (max 10 players total)
      let matchRoom = Array.from(rooms.values()).find(
        (r) => r.isMatch && !r.isLocked && r.players.size + squadSize <= MATCH_MAX_PLAYERS,
      );
      if (!matchRoom) {
        const roomId = makeId('match');
        const roomName = sanitizeText(msg.payload.serverName, 32) || (grp ? `Match: ${grp.name} (10)` : 'Qishki Match Arena (10)');
        matchRoom = {
          id: roomId,
          name: roomName,
          hostName: safeAvatar.name,
          maxPlayers: MATCH_MAX_PLAYERS,
          isLocked: false,
          chatLocked: false,
          autoAccept: true,
          startZoneId: Math.max(0, Math.min(ZONES.length - 1, Math.floor(Number(msg.payload.startZoneId) || 0))),
          mode: 'winter_freeplay',
          isMatch: true,
          createdAt: Date.now(),
          adminId: client.id,
          players: new Map(),
          joinRequests: new Map(),
          chat: [
            {
              id: makeId('msg'),
              senderId: 'system',
              senderName: 'Server',
              senderColor: '#38bdf8',
              kind: 'system',
              text: `10 talik Match boshlandi! Qor to'pi (Q) va Qilich (X) bilan jang qiling!`,
              timestamp: Date.now(),
            },
          ],
          blockChanges: new Map(),
          round: createInitialRound('winter_freeplay'),
          music: createInitialMusic(),
          challengeProgress: new Map(),
          persistent: false,
        };
        rooms.set(roomId, matchRoom);
      }

      if (grp) {
        for (const m of grp.members) {
          const mc = clients.get(m.playerId);
          if (!mc) continue;
          const memberAvatar = mc.id === client.id
            ? safeAvatar
            : (mc.lastAvatar || { ...safeAvatar, name: m.name });
          admitPlayerToRoom(mc, matchRoom, memberAvatar);
        }
        pushSystemChat(matchRoom, `"${grp.name}" guruhi matchga qo'shildi (${grp.members.length} ta o'yinchi)!`);
      } else {
        admitPlayerToRoom(client, matchRoom, safeAvatar);
      }
      broadcastServersList();
      return;
    }

    case 'match:create_custom': {
      const safeAvatar: AvatarConfig = { ...msg.payload.avatar, name: sanitizeText(msg.payload.avatar?.name, 20) || 'Oyinchi' };
      client.lastName = safeAvatar.name;
      client.lastAvatar = safeAvatar;
      const isDuel = msg.payload.kind === 'duel_1v1';
      const roomId = makeId(isDuel ? 'duel' : 'king');
      const duelMode: DuelMode = msg.payload.duelMode === 'sword' || msg.payload.duelMode === 'mixed' ? msg.payload.duelMode : 'snowball';
      const defaultName = isDuel
        ? `1v1 Jang: ${safeAvatar.name}`
        : `Qirol Match: ${safeAvatar.name}`;
      const room: RoomState = {
        id: roomId,
        name: sanitizeText(msg.payload.serverName, 32) || defaultName,
        hostName: safeAvatar.name,
        maxPlayers: isDuel ? 2 : MATCH_MAX_PLAYERS,
        isLocked: false,
        chatLocked: false,
        autoAccept: true,
        startZoneId: 0,
        mode: 'winter_freeplay',
        isMatch: true,
        matchKind: isDuel ? 'duel_1v1' : 'king_match',
        duelMode: isDuel ? duelMode : undefined,
        kingPlayerId: !isDuel ? (msg.payload.kingPlayerId || client.id) : null,
        duelScores: new Map(),
        createdAt: Date.now(),
        adminId: client.id,
        players: new Map(),
        joinRequests: new Map(),
        chat: [
          {
            id: makeId('msg'),
            senderId: 'system',
            senderName: 'Server',
            senderColor: isDuel ? '#fb7185' : '#facc15',
            kind: 'system',
            text: isDuel
              ? `1 ga 1 jang boshlandi! Rejim: ${duelMode === 'snowball' ? "Haqiqiy Qor to'pi" : duelMode === 'sword' ? 'Qilich' : 'Aralash'}. 5 ta zarbada g'alaba!`
              : `Maxsus Qirol Match boshlandi! Qirolni tanlang va toj uchun kurashing!`,
            timestamp: Date.now(),
          },
        ],
        blockChanges: new Map(),
        round: createInitialRound('winter_freeplay'),
        music: createInitialMusic(),
        challengeProgress: new Map(),
        persistent: false,
      };
      rooms.set(roomId, room);
      admitPlayerToRoom(client, room, safeAvatar);
      broadcastServersList();
      return;
    }

    case 'match:set_king': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const target = room?.players.get(msg.payload.targetPlayerId);
      if (!room || !target) return;
      room.kingPlayerId = target.id;
      room.matchKind = 'king_match';
      for (const p of room.players.values()) {
        p.isKing = p.id === target.id;
        broadcastToRoom(room.id, { type: 'player:updated', payload: { player: p } });
      }
      broadcastToRoom(room.id, { type: 'match:king_changed', payload: { kingPlayerId: target.id, kingName: target.name } });
      pushSystemChat(room, `👑 Endi ${target.name} — Match Qiroli!`);
      sendRoomMeta(room);
      return;
    }

    case 'match:sword_hit':
    case 'match:snowball_hit': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const attacker = room?.players.get(client.id);
      const target = room?.players.get(msg.payload.targetPlayerId);
      if (!room || !attacker || !target || target.id === attacker.id) return;
      const weapon = msg.type === 'match:sword_hit' ? 'sword' : 'snowball';
      const damage = weapon === 'sword' ? 2 : 1;
      const targetClient = clients.get(target.id);
      if (targetClient) {
        sendJson(targetClient.ws, { type: 'match:hit', payload: { fromName: attacker.name, damage, weapon } });
      }
      const bonus = target.isKing ? 25 : weapon === 'sword' ? 15 : 10;
      attacker.score += bonus;
      broadcastToRoom(room.id, { type: 'player:updated', payload: { player: attacker } });

      if (room.matchKind === 'duel_1v1') {
        if (!room.duelScores) room.duelScores = new Map();
        const nextScore = (room.duelScores.get(attacker.id) ?? 0) + 1;
        room.duelScores.set(attacker.id, nextScore);
        const scoresObj: Record<string, number> = {};
        for (const [pid, sc] of room.duelScores.entries()) {
          const pName = room.players.get(pid)?.name || pid;
          scoresObj[pName] = sc;
        }
        const won = nextScore >= 5;
        broadcastToRoom(room.id, {
          type: 'match:duel_score',
          payload: { scores: scoresObj, winnerName: won ? attacker.name : undefined, targetScore: 5 },
        });
        if (won) {
          pushSystemChat(room, `🏆 1v1 G'olib: ${attacker.name}! Yangi raund boshlandi.`);
          room.duelScores.clear();
        }
      }
      return;
    }

    case 'friend:invite': {
      const target = Array.from(clients.values()).find((c) => {
        if (msg.payload.targetPlayerId && c.id === msg.payload.targetPlayerId) return true;
        if (msg.payload.targetUsername && c.lastName.toLowerCase() === msg.payload.targetUsername.toLowerCase()) return true;
        return false;
      });
      if (!target || target.id === client.id) {
        sendJson(client.ws, { type: 'server:error', payload: { message: "Do'stingiz hozir onlayn emas." } });
        return;
      }
      const allUsers = loadUsers();
      const senderUser = allUsers.find((u) => u.username.toLowerCase() === (client.lastName || '').toLowerCase());
      const targetName = (target.lastName || msg.payload.targetUsername || '').toLowerCase();
      if (senderUser && targetName && !senderUser.friends.some((f) => f.toLowerCase() === targetName)) {
        sendJson(client.ws, { type: 'server:error', payload: { message: "Chaqirish uchun avval do'stlik taklifini qabul qilishi kerak!" } });
        return;
      }
      const inv: FriendInvite = {
        id: makeId('inv'),
        fromPlayerId: client.id,
        fromName: client.lastName || 'Oyinchi',
        toPlayerId: target.id,
        kind: msg.payload.kind,
        duelMode: msg.payload.duelMode,
        roomId: client.serverId ?? undefined,
        sentAt: Date.now(),
      };
      pendingInvites.set(inv.id, inv);
      sendJson(target.ws, { type: 'friend:invite_received', payload: { invite: inv } });
      return;
    }

    case 'friend:invite_respond': {
      const inv = pendingInvites.get(msg.payload.inviteId);
      pendingInvites.delete(msg.payload.inviteId);
      const inviter = clients.get(msg.payload.fromPlayerId);
      const safeAvatar: AvatarConfig = { ...msg.payload.avatar, name: sanitizeText(msg.payload.avatar?.name, 20) || client.lastName || 'Oyinchi' };
      client.lastName = safeAvatar.name;
      client.lastAvatar = safeAvatar;

      if (!msg.payload.accept) {
        if (inviter) sendJson(inviter.ws, { type: 'friend:invite_declined', payload: { byName: safeAvatar.name } });
        return;
      }
      if (!inviter) {
        sendJson(client.ws, { type: 'server:error', payload: { message: "Do'stingiz o'yindan chiqib ketgan." } });
        return;
      }
      const kind = inv?.kind || 'meet';
      const duelMode = inv?.duelMode || 'snowball';
      let targetRoom: RoomState | undefined;
      if (kind === 'meet' && inviter.serverId) {
        targetRoom = rooms.get(inviter.serverId);
      }
      if (!targetRoom) {
        const roomId = makeId(kind === 'duel_1v1' ? 'duel' : kind === 'king_match' ? 'king' : 'meet');
        targetRoom = {
          id: roomId,
          name: kind === 'duel_1v1'
            ? `1v1: ${inviter.lastName} vs ${safeAvatar.name}`
            : kind === 'king_match'
            ? `Qirol Match: ${inviter.lastName}`
            : `${inviter.lastName} va ${safeAvatar.name}`,
          hostName: inviter.lastName,
          maxPlayers: kind === 'duel_1v1' ? 2 : MATCH_MAX_PLAYERS,
          isLocked: false,
          chatLocked: false,
          autoAccept: true,
          startZoneId: 0,
          mode: 'winter_freeplay',
          isMatch: kind !== 'meet',
          matchKind: kind === 'duel_1v1' ? 'duel_1v1' : kind === 'king_match' ? 'king_match' : undefined,
          duelMode: kind === 'duel_1v1' ? duelMode : undefined,
          kingPlayerId: kind === 'king_match' ? inviter.id : null,
          duelScores: new Map(),
          createdAt: Date.now(),
          adminId: inviter.id,
          players: new Map(),
          joinRequests: new Map(),
          chat: [],
          blockChanges: new Map(),
          round: createInitialRound('winter_freeplay'),
          music: createInitialMusic(),
          challengeProgress: new Map(),
          persistent: false,
        };
        rooms.set(roomId, targetRoom);
      }
      const inviterAvatar = inviter.lastAvatar || { ...safeAvatar, name: inviter.lastName };
      if (inviter.serverId !== targetRoom.id) {
        admitPlayerToRoom(inviter, targetRoom, inviterAvatar);
      }
      admitPlayerToRoom(client, targetRoom, safeAvatar);
      sendJson(inviter.ws, {
        type: 'friend:invite_accepted',
        payload: { byId: client.id, byName: safeAvatar.name, roomId: targetRoom.id, kind, duelMode },
      });
      sendJson(client.ws, {
        type: 'friend:invite_accepted',
        payload: { byId: inviter.id, byName: inviter.lastName, roomId: targetRoom.id, kind, duelMode },
      });
      broadcastServersList();
      return;
    }

    case 'call:voice': {
      const audioUrl = typeof msg.payload.audioUrl === 'string' && (msg.payload.audioUrl.startsWith('data:audio/') || msg.payload.audioUrl.startsWith('/uploads/'))
        ? msg.payload.audioUrl
        : undefined;
      const message: GroupVoiceMessage = {
        id: makeId('cvox'),
        fromPlayerId: client.id,
        fromName: client.lastName || 'Oyinchi',
        audioUrl,
        soundId: msg.payload.soundId,
        label: sanitizeText(msg.payload.label, 60) || 'Ovozli xabar',
        timestamp: Date.now(),
      };
      if (msg.payload.peerId) {
        const peer = clients.get(msg.payload.peerId);
        sendJson(client.ws, { type: 'call:voice_received', payload: { message } });
        if (peer && peer.id !== client.id) sendJson(peer.ws, { type: 'call:voice_received', payload: { message } });
      } else if (client.serverId) {
        broadcastToRoom(client.serverId, { type: 'call:voice_received', payload: { message } });
      }
      return;
    }

    case 'call:chat': {
      const text = sanitizeText(msg.payload.text, 240);
      if (!text) return;
      const message: ChatMessage = {
        id: makeId('cmsg'),
        senderId: client.id,
        senderName: client.lastName || 'Oyinchi',
        senderColor: '#38bdf8',
        kind: 'text',
        text,
        timestamp: Date.now(),
      };
      if (msg.payload.peerId) {
        const peer = clients.get(msg.payload.peerId);
        sendJson(client.ws, { type: 'call:chat_received', payload: { message } });
        if (peer && peer.id !== client.id) sendJson(peer.ws, { type: 'call:chat_received', payload: { message } });
      } else if (client.serverId) {
        broadcastToRoom(client.serverId, { type: 'call:chat_received', payload: { message } });
      }
      return;
    }

    case 'player:emote': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const player = room?.players.get(client.id);
      if (!room || !player) return;
      const valid: EmoteId[] = ['wave', 'dance', 'cheer', 'clap', 'bow', 'sit', 'spin', 'sleep'];
      const emote = msg.payload.emote && valid.includes(msg.payload.emote) ? msg.payload.emote : null;
      player.emote = emote;
      player.emoteAt = emote ? Date.now() : undefined;
      broadcastToRoom(room.id, { type: 'player:updated', payload: { player } });
      return;
    }

    case 'player:move': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const player = room?.players.get(client.id);
      if (!room || !player) return;

      player.x = Number.isFinite(msg.payload.x) ? msg.payload.x : player.x;
      player.y = Number.isFinite(msg.payload.y) ? msg.payload.y : player.y;
      player.z = Number.isFinite(msg.payload.z) ? msg.payload.z : player.z;
      player.yaw = Number.isFinite(msg.payload.yaw) ? msg.payload.yaw : player.yaw;
      player.pitch = Number.isFinite(msg.payload.pitch) ? msg.payload.pitch : player.pitch;
      player.zoneId = Math.max(0, Math.min(ZONES.length - 1, Math.floor(msg.payload.zoneId || 0)));
      player.walking = Boolean(msg.payload.walking);
      player.mining = Boolean(msg.payload.mining);
      player.hearts = Math.max(0, Math.min(10, Math.floor(msg.payload.hearts ?? player.hearts)));

      broadcastToRoom(room.id, { type: 'player:updated', payload: { player } }, client.id);
      return;
    }

    case 'player:avatar': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const player = room?.players.get(client.id);
      if (!room || !player) return;
      const safeName = sanitizeText(msg.payload.avatar?.name, 20) || player.name;
      player.name = safeName;
      player.avatar = { ...msg.payload.avatar, name: safeName };
      client.lastName = safeName;
      client.lastAvatar = player.avatar;
      broadcastToRoom(room.id, { type: 'player:updated', payload: { player } });
      broadcastOnlinePlayers();
      return;
    }

    case 'player:fell': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const player = room?.players.get(client.id);
      if (!room || !player) return;
      const left = Math.max(0, Math.min(3, Math.floor(Number(msg.payload.livesLeft ?? 0))));
      if (left <= 0) {
        pushSystemChat(room, `${player.name}ning jonlari tugadi va o'yindan chiqdi!`);
      } else if (room.round.phase === 'gone') {
        pushSystemChat(room, `${player.name} pastga tushib ketdi! Bloklar qaytganida tiriladi (${left} ta jon qoldi).`);
      } else {
        pushSystemChat(room, `${player.name} pastga tushib ketdi! O'yindan chiqishiga ${left} ta jon qoldi.`);
      }
      return;
    }

    case 'block:update': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room) return;
      const { x, y, z, blockType } = msg.payload;
      if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return;
      if (y < -2 || y > 40) return;
      const key = `${x},${y},${z}`;
      room.blockChanges.set(key, blockType);
      // Cap total stored edits to keep memory tidy
      if (room.blockChanges.size > 5000) {
        const oldest = room.blockChanges.keys().next().value;
        if (oldest) room.blockChanges.delete(oldest);
      }
      broadcastToRoom(room.id, {
        type: 'block:updated',
        payload: { x, y, z, blockType },
      });
      return;
    }

    case 'challenge:progress': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const player = room?.players.get(client.id);
      const ch = room?.round.challenge;
      if (!room || !player || !ch || ch.metric !== msg.payload.metric) return;
      if (room.round.challengeCompletedBy.includes(client.id)) return;

      const delta = Math.max(1, Math.min(5, msg.payload.delta ?? 1));
      const next = (room.challengeProgress.get(client.id) ?? 0) + delta;
      room.challengeProgress.set(client.id, next);

      if (next >= ch.goal) {
        room.round.challengeCompletedBy.push(client.id);
        player.score += ch.reward;
        broadcastToRoom(room.id, { type: 'player:updated', payload: { player } });
        broadcastToRoom(room.id, { type: 'round:update', payload: { round: room.round } });
        pushSystemChat(room, `${player.name} "${ch.title}" shartini bajardi! +${ch.reward} ball.`);
      }
      return;
    }

    case 'chat:send': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const player = room?.players.get(client.id);
      if (!room || !player) return;

      // Authoritative chat lock check: when closed, nobody (non-admin) can write!
      if (room.chatLocked && room.adminId !== client.id) {
        sendJson(client.ws, {
          type: 'chat:message',
          payload: {
            message: {
              id: makeId('msg'),
              senderId: 'system',
              senderName: 'Server',
              senderColor: '#f43f5e',
              kind: 'system',
              text: "Chat admin tomonidan yopilgan — hozir yozib bo'lmaydi.",
              timestamp: Date.now(),
            },
          },
        });
        return;
      }

      const message: ChatMessage = {
        id: makeId('msg'),
        senderId: player.id,
        senderName: player.name,
        senderColor: player.avatar.shirtColor || '#38bdf8',
        kind: msg.payload.kind,
        text: sanitizeText(msg.payload.text, 240),
        stickerId: msg.payload.stickerId,
        gifPresetId: msg.payload.gifPresetId,
        gifUrl: msg.payload.gifUrl && (msg.payload.gifUrl.startsWith('/uploads/') || msg.payload.gifUrl.startsWith('data:')) ? msg.payload.gifUrl : undefined,
        soundId: msg.payload.soundId,
        soundUrl: msg.payload.soundUrl && (msg.payload.soundUrl.startsWith('/uploads/') || msg.payload.soundUrl.startsWith('data:')) ? msg.payload.soundUrl : undefined,
        timestamp: Date.now(),
      };

      room.chat.push(message);
      if (room.chat.length > 80) room.chat.shift();
      broadcastToRoom(room.id, { type: 'chat:message', payload: { message } });

      // Trigger dramatic center-screen GIF + sound broadcast!
      if (msg.payload.kind === 'gif') {
        const broadcast: GifBroadcast = {
          id: makeId('gif'),
          senderName: player.name,
          caption: message.text,
          presetId: message.gifPresetId,
          gifUrl: message.gifUrl,
          soundId: message.soundId,
          soundUrl: message.soundUrl,
          sentAt: Date.now(),
        };
        broadcastToRoom(room.id, { type: 'gif:broadcast', payload: { broadcast } });
      }
      return;
    }

    case 'chat:whisper': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      const sender = room?.players.get(client.id);
      const target = room?.players.get(msg.payload.targetPlayerId);
      if (!room || !sender || !target) return;
      const text = sanitizeText(msg.payload.text, 240);
      if (!text) return;
      const whisper = {
        id: makeId('whp'),
        fromPlayerId: sender.id,
        fromUsername: sender.name,
        toPlayerId: target.id,
        toUsername: target.name,
        text,
        timestamp: Date.now(),
      };
      // Strictly delivered ONLY to sender and target recipient!
      sendJson(client.ws, { type: 'chat:whisper_received', payload: { whisper } });
      const targetClient = clients.get(target.id);
      if (targetClient && targetClient.id !== client.id) {
        sendJson(targetClient.ws, { type: 'chat:whisper_received', payload: { whisper } });
      }
      return;
    }

    case 'friend:request': {
      const targetClient = Array.from(clients.values()).find((c) => {
        if (msg.payload.targetPlayerId && c.id === msg.payload.targetPlayerId) return true;
        if (msg.payload.targetUsername && c.lastName.toLowerCase() === msg.payload.targetUsername.toLowerCase()) return true;
        return false;
      });
      if (!targetClient || targetClient.id === client.id) {
        sendJson(client.ws, {
          type: 'server:error',
          payload: { message: "Bu o'yinchi hozir onlayn emas — onlayn bo'lganda so'rov yuboring!" },
        });
        return;
      }
      const request = {
        id: makeId('fr'),
        fromPlayerId: client.id,
        fromUsername: client.lastName || 'Oyinchi',
        toPlayerId: targetClient.id,
        sentAt: Date.now(),
      };
      sendJson(targetClient.ws, { type: 'friend:request_received', payload: { request } });
      return;
    }

    case 'friend:respond': {
      const reqClient = clients.get(msg.payload.fromPlayerId);
      const myName = client.lastName || 'Oyinchi';
      if (msg.payload.accept) {
        const otherName = reqClient?.lastName || 'Oyinchi';
        addMutualFriendship(myName, otherName);
        sendJson(client.ws, { type: 'friend:added', payload: { friendUsername: otherName } });
        if (reqClient) {
          sendJson(reqClient.ws, { type: 'friend:added', payload: { friendUsername: myName } });
        }
      } else if (reqClient) {
        sendJson(reqClient.ws, { type: 'friend:declined', payload: { fromUsername: myName } });
      }
      return;
    }

    case 'music:control': {
      if (!client.serverId) return;
      const room = rooms.get(client.serverId);
      if (!room || room.adminId !== client.id) return;

      if (typeof msg.payload.playing === 'boolean') room.music.playing = msg.payload.playing;
      if (typeof msg.payload.trackId === 'string') {
        room.music.trackId = msg.payload.trackId;
        if (msg.payload.customUrl === undefined) {
          room.music.customUrl = null;
          room.music.customName = null;
        }
      }
      if (msg.payload.customUrl !== undefined) {
        if (msg.payload.customUrl === null) {
          room.music.customUrl = null;
          room.music.customName = null;
        } else if (msg.payload.customUrl.startsWith('/uploads/')) {
          room.music.customUrl = msg.payload.customUrl;
          room.music.customName = sanitizeText(msg.payload.customName, 60) || 'Maxsus musiqa';
        }
      }
      if (typeof msg.payload.volume === 'number') {
        room.music.volume = Math.max(0, Math.min(1, msg.payload.volume));
      }
      room.music.updatedAt = Date.now();
      broadcastToRoom(room.id, { type: 'music:update', payload: { music: room.music } });
      return;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Serve uploaded GIFs and audio files safely
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '1h' }));

  // File upload endpoint for custom GIFs, sticker images, sound effects, and server music
  app.post('/api/upload', (req, res) => {
    try {
      const { filename, mimeType, dataBase64 } = req.body as {
        filename?: string;
        mimeType?: string;
        dataBase64?: string;
      };
      if (!mimeType || !dataBase64 || typeof dataBase64 !== 'string') {
        res.status(400).json({ error: 'Fayl ma\'lumotlari noto\'g\'ri.' });
        return;
      }
      const ext = ALLOWED_MIME_EXT[mimeType.toLowerCase()];
      if (!ext) {
        res.status(415).json({ error: 'Faqat GIF, rasm yoki audio fayllar (mp3/wav/ogg/m4a) qo\'llab-quvvatlanadi.' });
        return;
      }
      const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
      const buf = Buffer.from(cleanBase64, 'base64');
      if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Fayl hajmi 8MB dan oshmasligi kerak.' });
        return;
      }
      const storedName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, storedName), buf);
      res.json({
        url: `/uploads/${storedName}`,
        name: sanitizeText(filename, 60) || storedName,
        mimeType,
      });
    } catch {
      res.status(500).json({ error: 'Faylni saqlashda xatolik.' });
    }
  });

  // Authentication & Username Availability API (scrypt + random per-user salt + Bearer tokens)
  app.get('/api/auth/check-username', (req, res) => {
    const username = sanitizeUsername(req.query.username);
    if (username.length < 3) {
      res.json({ available: false, suggestions: [] });
      return;
    }
    const users = loadUsers();
    const taken = new Set(users.map((u) => u.username.toLowerCase()));
    const available = !taken.has(username.toLowerCase());
    res.json({
      available,
      suggestions: available ? [] : makeUsernameSuggestions(username, taken),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const username = sanitizeUsername(req.body?.username);
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const password = rawPassword.trim();

    if (!email.includes('@') || email.length < 5) {
      res.status(400).json({ error: "To'g'ri email manzil kiriting." });
      return;
    }
    if (username.length < 3) {
      res.status(400).json({ error: "Username kamida 3 ta belgidan iborat bo'lsin." });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: "Parol 6–128 ta belgi oralig'ida bo'lsin." });
      return;
    }

    const users = loadUsers();
    const takenUsernames = new Set(users.map((u) => u.username.toLowerCase()));
    if (takenUsernames.has(username.toLowerCase())) {
      res.status(409).json({
        code: 'USERNAME_TAKEN',
        error: "Bu username band! Boshqa qo'ying.",
        suggestions: makeUsernameSuggestions(username, takenUsernames),
      });
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({
        code: 'EMAIL_TAKEN',
        error: "Bu email allaqachon ro'yxatdan o'tgan. 'Akkauntim bor' bo'limidan kiring.",
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const user: StoredUser = {
      id: makeId('usr'),
      email,
      username,
      salt,
      passwordHash,
      friends: [],
      createdAt: Date.now(),
    };
    users.push(user);
    saveUsers(users);

    const token = crypto.randomBytes(24).toString('hex');
    sessionTokens.set(token, user.id);
    res.status(201).json({ token, user: publicUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawIdentifier = sanitizeText(req.body?.identifier, 120).toLowerCase();
    const identifier = rawIdentifier.replace(/^@+/, '');
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const trimmedPassword = password.trim();
    if (!identifier || !password) {
      res.status(400).json({ error: "Email/username va parolni kiriting." });
      return;
    }
    const users = loadUsers();
    const user = users.find((u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier);
    if (!user) {
      res.status(401).json({
        code: 'USER_NOT_FOUND',
        error: "Bu email yoki username bilan hisob topilmadi. Avval ro'yxatdan o'ting!",
      });
      return;
    }
    const passwordOk =
      verifyPassword(password, user.salt, user.passwordHash) ||
      (trimmedPassword.length > 0 && trimmedPassword !== password && verifyPassword(trimmedPassword, user.salt, user.passwordHash));
    if (!passwordOk) {
      res.status(401).json({
        code: 'WRONG_PASSWORD',
        error: "Parol noto'g'ri kiritildi. Ko'z belgisini bosib parolni tekshiring.",
      });
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    sessionTokens.set(token, user.id);
    res.json({ token, user: publicUser(user) });
  });

  app.post('/api/auth/friends', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const userId = sessionTokens.get(token);
    if (!userId) {
      res.status(401).json({ error: 'Ruxsat berilmadi.' });
      return;
    }
    const friendUsername = sanitizeUsername(req.body?.friendUsername);
    if (!friendUsername) {
      res.status(400).json({ error: "Do'st username noto'g'ri." });
      return;
    }
    const users = loadUsers();
    const me = users.find((u) => u.id === userId);
    if (!me) {
      res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
      return;
    }
    if (!me.friends.some((f) => f.toLowerCase() === friendUsername.toLowerCase())) {
      me.friends.push(friendUsername);
      saveUsers(users);
    }
    res.json({ ok: true, friends: me.friends });
  });

  app.post('/api/auth/friends/remove', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const userId = sessionTokens.get(token);
    if (!userId) {
      res.status(401).json({ error: 'Ruxsat berilmadi.' });
      return;
    }
    const friendUsername = sanitizeUsername(req.body?.friendUsername);
    if (!friendUsername) {
      res.status(400).json({ error: "Do'st username noto'g'ri." });
      return;
    }
    const users = loadUsers();
    const me = users.find((u) => u.id === userId);
    if (!me) {
      res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
      return;
    }
    removeMutualFriendship(me.username, friendUsername);
    const updated = loadUsers().find((u) => u.id === userId);
    res.json({ ok: true, friends: updated?.friends ?? [] });
  });

  app.post('/api/auth/profile', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const userId = sessionTokens.get(token);
    if (!userId) {
      res.status(401).json({ error: 'Ruxsat berilmadi.' });
      return;
    }
    const rawPhoto = req.body?.photoUrl;
    let photoUrl: string | null = null;
    if (typeof rawPhoto === 'string' && rawPhoto.length > 0) {
      if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(rawPhoto)) {
        res.status(400).json({ error: 'Faqat rasm (JPG, PNG, WEBP) yuklash mumkin.' });
        return;
      }
      if (rawPhoto.length > 350_000) {
        res.status(413).json({ error: 'Rasm juda katta.' });
        return;
      }
      photoUrl = rawPhoto;
    }
    const users = loadUsers();
    const me = users.find((u) => u.id === userId);
    if (!me) {
      res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
      return;
    }
    me.photoUrl = photoUrl;
    saveUsers(users);
    broadcastOnlinePlayers();
    res.json({ ok: true, user: publicUser(me) });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, servers: rooms.size, players: clients.size });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = makeId('p');
    const client: ConnectedClient = {
      id: clientId,
      ws,
      serverId: null,
      pendingServerId: null,
      groupId: null,
      lastName: 'Oyinchi',
      lastAvatar: null,
    };
    clients.set(clientId, client);

    sendJson(ws, {
      type: 'welcome',
      payload: { playerId: clientId, servers: getAllSummaries() },
    });
    broadcastOnlinePlayers();

    ws.on('message', (data) => {
      handleClientMessage(client, String(data));
    });

    ws.on('close', () => {
      removeClientFromGroup(client);
      removePlayerFromRoom(client);
      clients.delete(clientId);
      broadcastOnlinePlayers();
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HarfCraft server listening on http://localhost:${PORT}`);
  });
}

startServer();
