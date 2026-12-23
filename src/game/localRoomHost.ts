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
  PlayerState,
  PresetServerDef,
  RoundState,
  ServerMessage,
  ServerMode,
  ServerSnapshot,
  ServerSummary,
  SquadMarkId,
} from '../shared/types';
import { ACTIVE_LETTERS, CHALLENGES, MATCH_MAX_PLAYERS, OPEN_SERVER_PRESETS, ZONES } from '../shared/types';

const STORAGE_KEY = 'harfcraft_local_rooms_v1';
const CHANNEL_NAME = 'harfcraft_local_sync_v1';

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

interface StoredRoom {
  id: string;
  name: string;
  hostName: string;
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
  duelScores?: Record<string, number>;
  createdAt: number;
  adminId: string;
  players: PlayerState[];
  joinRequests: JoinRequest[];
  chat: ChatMessage[];
  blockChanges: Array<{ x: number; y: number; z: number; type: BlockType | null }>;
  round: RoundState;
  music: MusicState;
  persistent?: boolean;
}

function makeId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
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

function createPresetRoom(preset: PresetServerDef, offsetMs = 0): StoredRoom {
  return {
    id: preset.id,
    name: preset.name,
    hostName: 'HarfCraft',
    maxPlayers: 9999,
    isLocked: false,
    chatLocked: false,
    autoAccept: true,
    startZoneId: preset.startZoneId,
    mode: preset.mode,
    createdAt: Date.now() - offsetMs,
    adminId: '',
    players: [],
    joinRequests: [],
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
    blockChanges: [],
    round: createInitialRound(preset.mode),
    music: createInitialMusic(),
    persistent: true,
  };
}

function createAllPresetRooms(): StoredRoom[] {
  return OPEN_SERVER_PRESETS.map((p, i) => createPresetRoom(p, i * 1000));
}

function summarize(room: StoredRoom): ServerSummary {
  return {
    id: room.id,
    name: room.name,
    hostName: room.hostName,
    playerCount: room.players.length,
    maxPlayers: room.maxPlayers,
    isLocked: room.isLocked,
    chatLocked: Boolean(room.chatLocked),
    autoAccept: room.autoAccept,
    startZoneId: room.startZoneId,
    mode: room.mode ?? 'winter_freeplay',
    isMatch: Boolean(room.isMatch),
    matchKind: room.matchKind,
    duelMode: room.duelMode,
    kingPlayerId: room.kingPlayerId ?? null,
    roundPhase: room.round.phase,
    activeLetter: room.round.letter,
    pendingRequests: room.joinRequests.length,
    createdAt: room.createdAt,
  };
}

function pickRandomLetter(prev: string | null): string {
  const pool = ACTIVE_LETTERS.filter((l) => l !== prev);
  return pool[Math.floor(Math.random() * pool.length)];
}

function pickRandomChallenge(): ChallengeDef {
  return CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
}

/**
 * Fallback real-time room host used automatically when WebSockets are unavailable
 * (e.g., on Vercel static hosting!).
 * Supports creating servers, locking, max players, Ha/Yo'q join requests across tabs,
 * live chat, stickers, GIF+sound, music, admin transfer, block sync, 60s letter purge & challenges.
 */
export class LocalRoomHost {
  public readonly playerId = makeId('lp');
  private onMessage: (msg: ServerMessage) => void;
  private channel: BroadcastChannel | null = null;
  private activeRoomId: string | null = null;
  private pendingServerId: string | null = null;
  private tickTimer = 0;
  private challengeProgress = new Map<string, number>();
  private currentGroup: GroupState | null = null;
  private lastName = 'Oyinchi';

  constructor(onMessage: (msg: ServerMessage) => void) {
    this.onMessage = onMessage;
    this.ensureDefaultRoom();

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (e) => {
          const data = e.data as { targetRoomId?: string; targetPlayerId?: string; msg?: ServerMessage };
          if (!data?.msg) return;
          if (data.targetPlayerId && data.targetPlayerId !== this.playerId) return;
          if (data.targetRoomId && data.targetRoomId !== this.activeRoomId) return;
          this.onMessage(data.msg);
        };
      } catch {
        this.channel = null;
      }
    }

    this.onMessage({
      type: 'welcome',
      payload: { playerId: this.playerId, servers: this.getSummaries() },
    });

    this.tickTimer = window.setInterval(() => this.tickActiveRoom(), 1000);
  }

  public dispose(): void {
    window.clearInterval(this.tickTimer);
    if (this.activeRoomId) {
      this.leaveCurrentRoom();
    }
    this.channel?.close();
    this.channel = null;
  }

  private loadRooms(): StoredRoom[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const def = createAllPresetRooms();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(def));
        return def;
      }
      const parsed = JSON.parse(raw) as StoredRoom[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        const def = createAllPresetRooms();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(def));
        return def;
      }
      return parsed;
    } catch {
      return createAllPresetRooms();
    }
  }

  private saveRooms(rooms: StoredRoom[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
    } catch {
      // Ignore storage quota errors
    }
  }

  private ensureDefaultRoom(): void {
    const rooms = this.loadRooms();
    let changed = false;
    OPEN_SERVER_PRESETS.forEach((preset, idx) => {
      const existing = rooms.find((r) => r.id === preset.id);
      if (!existing) {
        rooms.push(createPresetRoom(preset, idx * 1000));
        changed = true;
      } else if (!existing.mode) {
        existing.mode = preset.mode;
        existing.persistent = true;
        if (preset.mode === 'winter_freeplay') {
          existing.round = createInitialRound('winter_freeplay');
        }
        changed = true;
      }
    });
    if (changed) {
      this.saveRooms(rooms);
    }
  }

  private getSummaries(): ServerSummary[] {
    return this.loadRooms()
      .sort((a, b) => Number(Boolean(b.persistent)) - Number(Boolean(a.persistent)) || b.players.length - a.players.length || b.createdAt - a.createdAt)
      .map(summarize);
  }

  private emitRoom(roomId: string, msg: ServerMessage): void {
    if (this.activeRoomId === roomId) {
      this.onMessage(msg);
    }
    this.channel?.postMessage({ targetRoomId: roomId, msg });
  }

  private emitPlayer(playerId: string, msg: ServerMessage): void {
    if (playerId === this.playerId) {
      this.onMessage(msg);
    } else {
      this.channel?.postMessage({ targetPlayerId: playerId, msg });
    }
  }

  private broadcastServersList(): void {
    const msg: ServerMessage = { type: 'servers:list', payload: { servers: this.getSummaries() } };
    this.onMessage(msg);
    this.channel?.postMessage({ msg });
  }

  private pushSystemChat(room: StoredRoom, text: string): void {
    const message: ChatMessage = {
      id: makeId('msg'),
      senderId: 'system',
      senderName: 'Server',
      senderColor: '#f59e0b',
      kind: 'system',
      text,
      timestamp: Date.now(),
    };
    room.chat.push(message);
    if (room.chat.length > 80) room.chat.shift();
    this.emitRoom(room.id, { type: 'chat:message', payload: { message } });
  }

  private buildSnapshot(room: StoredRoom): ServerSnapshot {
    return {
      server: summarize(room),
      players: room.players,
      adminId: room.adminId,
      round: room.round,
      music: room.music,
      chat: room.chat.slice(-50),
      blockChanges: room.blockChanges.slice(-1000),
      joinRequests: room.joinRequests,
    };
  }

  private admit(room: StoredRoom, playerId: string, avatar: AvatarConfig): void {
    const safeId = Math.max(0, Math.min(BIOME_LANDMARKS.length - 1, room.startZoneId));
    const lm = BIOME_LANDMARKS[safeId];
    const zone = ZONES[safeId] ?? ZONES[0];
    const safeName = (avatar.name || 'Oyinchi').trim().slice(0, 20) || 'Oyinchi';
    const safeAvatar: AvatarConfig = { ...avatar, name: safeName };

    if (!room.adminId || !room.players.some((p) => p.id === room.adminId)) {
      room.adminId = playerId;
      if (room.persistent) room.hostName = safeName;
    }

    const player: PlayerState = {
      id: playerId,
      name: safeName,
      avatar: safeAvatar,
      x: lm.x + (Math.random() - 0.5) * 3,
      y: zone.spawnY + 4,
      z: lm.z + (Math.random() - 0.5) * 3,
      yaw: 0,
      pitch: 0,
      zoneId: room.startZoneId,
      isAdmin: room.adminId === playerId,
      score: 0,
      hearts: 10,
      walking: false,
      mining: false,
    };
    room.players = room.players.filter((p) => p.id !== playerId);
    room.players.push(player);

    if (playerId === this.playerId) {
      this.activeRoomId = room.id;
      this.pendingServerId = null;
    }

    this.emitPlayer(playerId, { type: 'server:joined', payload: { snapshot: this.buildSnapshot(room) } });
    this.emitRoom(room.id, { type: 'player:joined', payload: { player } });
    this.pushSystemChat(room, `${safeName} serverga qo'shildi!`);
    this.emitRoom(room.id, { type: 'server:meta', payload: { server: summarize(room), adminId: room.adminId } });
  }

  private leaveCurrentRoom(): void {
    const roomId = this.activeRoomId;
    this.activeRoomId = null;
    if (!roomId) return;

    const rooms = this.loadRooms();
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;

    const leaving = room.players.find((p) => p.id === this.playerId);
    room.players = room.players.filter((p) => p.id !== this.playerId);
    this.emitRoom(roomId, { type: 'player:left', payload: { playerId: this.playerId } });
    if (leaving) {
      this.pushSystemChat(room, `${leaving.name} serverdan chiqdi.`);
    }

    if (room.adminId === this.playerId) {
      if (room.players.length > 0) {
        room.adminId = room.players[0].id;
        room.players[0].isAdmin = true;
        room.hostName = room.players[0].name;
      } else {
        room.adminId = '';
      }
    }

    this.saveRooms(rooms);
    this.broadcastServersList();
  }

  private tickActiveRoom(): void {
    if (!this.activeRoomId) return;
    const rooms = this.loadRooms();
    const room = rooms.find((r) => r.id === this.activeRoomId);
    if (!room || room.adminId !== this.playerId) return;
    if ((room.mode ?? 'winter_freeplay') === 'winter_freeplay') return;

    if (room.round.phase === 'countdown') {
      room.round.secondsRemaining -= 1;
      if (room.round.secondsRemaining <= 0) {
        room.round.phase = 'gone';
        room.round.secondsRemaining = 10;
        this.pushSystemChat(room, `VAQT TUGADI! Faqat "${room.round.letter}" bloklari qoldi! 10 soniyadan keyin qaytadi.`);
      }
    } else if (room.round.phase === 'gone') {
      room.round.secondsRemaining -= 1;
      if (room.round.secondsRemaining <= 0) {
        room.round.phase = 'restored';
        room.round.secondsRemaining = 3;
        this.pushSystemChat(room, 'Barcha bloklar qaytib keldi!');
      }
    } else if (room.round.phase === 'restored') {
      room.round.secondsRemaining -= 1;
      if (room.round.secondsRemaining <= 0) {
        room.round.phase = 'idle';
        room.round.letter = null;
        room.round.nextRoundInSec = 60;
      }
    } else {
      room.round.nextRoundInSec -= 1;
      if (room.round.nextRoundInSec === 30 && !room.round.challenge) {
        this.startChallenge(room);
      }
      if (room.round.nextRoundInSec <= 0) {
        this.startLetterRound(room);
      }
    }

    if (room.round.challenge) {
      room.round.challengeSecondsLeft -= 1;
      if (room.round.challengeSecondsLeft <= 0) {
        const title = room.round.challenge.title;
        const count = room.round.challengeCompletedBy.length;
        this.pushSystemChat(room, `Shart tugadi ("${title}"). Bajarganlar: ${count} ta.`);
        room.round.challenge = null;
        room.round.challengeSecondsLeft = 0;
        room.round.challengeCompletedBy = [];
        this.challengeProgress.clear();
      }
    }

    this.saveRooms(rooms);
    this.emitRoom(room.id, { type: 'round:update', payload: { round: room.round } });
  }

  private startLetterRound(room: StoredRoom, forcedLetter?: string): void {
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
    this.pushSystemChat(room, `Harf "${candidate}" tushdi! 10 soniyada mos blok ustiga chiqing!`);
  }

  private startChallenge(room: StoredRoom): void {
    const ch = pickRandomChallenge();
    this.challengeProgress.clear();
    room.round = {
      ...room.round,
      challenge: ch,
      challengeSecondsLeft: ch.durationSec,
      challengeCompletedBy: [],
    };
    this.pushSystemChat(room, `Shart: ${ch.title} — ${ch.description} (${ch.durationSec}s)`);
  }

  public send(msg: ClientMessage): void {
    const rooms = this.loadRooms();

    switch (msg.type) {
      case 'lobby:subscribe':
        this.onMessage({ type: 'servers:list', payload: { servers: this.getSummaries() } });
        return;

      case 'server:create': {
        const name = (msg.payload.name || '').trim().slice(0, 32);
        if (!name) {
          this.onMessage({ type: 'server:error', payload: { message: 'Server nomini kiriting!' } });
          return;
        }
        const hostName = (msg.payload.avatar?.name || 'Admin').trim().slice(0, 20) || 'Admin';
        const rawMax = Math.floor(Number(msg.payload.maxPlayers) || 8);
        const mode: ServerMode = msg.payload.mode === 'letter_game' ? 'letter_game' : 'winter_freeplay';
        const room: StoredRoom = {
          id: makeId('srv'),
          name,
          hostName,
          maxPlayers: rawMax >= 999 ? 9999 : Math.max(2, Math.min(50, rawMax)),
          isLocked: Boolean(msg.payload.isLocked),
          chatLocked: false,
          autoAccept: Boolean(msg.payload.autoAccept),
          startZoneId: Math.max(0, Math.min(ZONES.length - 1, Math.floor(Number(msg.payload.startZoneId) || 0))),
          mode,
          createdAt: Date.now(),
          adminId: this.playerId,
          players: [],
          joinRequests: [],
          chat: [],
          blockChanges: [],
          round: createInitialRound(mode),
          music: createInitialMusic(),
          persistent: false,
        };
        rooms.push(room);
        this.admit(room, this.playerId, msg.payload.avatar);
        this.pushSystemChat(room, `"${name}" serveri yaratildi! Admin: ${hostName}`);
        this.saveRooms(rooms);
        this.broadcastServersList();
        return;
      }

      case 'server:request_join': {
        const room = rooms.find((r) => r.id === msg.payload.serverId);
        if (!room) {
          this.onMessage({ type: 'server:error', payload: { message: 'Server topilmadi.' } });
          return;
        }
        if (room.isLocked) {
          this.onMessage({
            type: 'request:declined',
            payload: { serverId: room.id, serverName: room.name, reason: 'Server admin tomonidan yopilgan (bloklangan).' },
          });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          this.onMessage({
            type: 'request:declined',
            payload: { serverId: room.id, serverName: room.name, reason: `Server to'la (${room.players.length}/${room.maxPlayers}).` },
          });
          return;
        }
        if (room.autoAccept || !room.adminId || !room.players.some((p) => p.id === room.adminId)) {
          this.admit(room, this.playerId, msg.payload.avatar);
          this.saveRooms(rooms);
          this.broadcastServersList();
          return;
        }
        const safeName = (msg.payload.avatar?.name || 'Oyinchi').trim().slice(0, 20) || 'Oyinchi';
        const req: JoinRequest = {
          id: makeId('req'),
          playerId: this.playerId,
          playerName: safeName,
          avatar: { ...msg.payload.avatar, name: safeName },
          requestedAt: Date.now(),
        };
        room.joinRequests = room.joinRequests.filter((r) => r.playerId !== this.playerId);
        room.joinRequests.push(req);
        this.pendingServerId = room.id;
        this.saveRooms(rooms);
        this.onMessage({ type: 'request:pending', payload: { serverId: room.id, serverName: room.name, requestId: req.id } });
        this.emitPlayer(room.adminId, { type: 'request:received', payload: { request: req } });
        this.broadcastServersList();
        return;
      }

      case 'server:cancel_request': {
        const room = rooms.find((r) => r.id === msg.payload.serverId);
        if (!room) return;
        const removed = room.joinRequests.filter((r) => r.playerId === this.playerId);
        room.joinRequests = room.joinRequests.filter((r) => r.playerId !== this.playerId);
        this.pendingServerId = null;
        this.saveRooms(rooms);
        for (const r of removed) {
          this.emitRoom(room.id, { type: 'request:removed', payload: { requestId: r.id } });
        }
        this.broadcastServersList();
        return;
      }

      case 'server:respond_request': {
        if (!this.activeRoomId) return;
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        const req = room.joinRequests.find((r) => r.id === msg.payload.requestId);
        if (!req) return;
        room.joinRequests = room.joinRequests.filter((r) => r.id !== req.id);
        this.emitRoom(room.id, { type: 'request:removed', payload: { requestId: req.id } });
        if (!msg.payload.accept) {
          this.emitPlayer(req.playerId, {
            type: 'request:declined',
            payload: { serverId: room.id, serverName: room.name, reason: "Admin so'rovni rad etdi." },
          });
          this.pushSystemChat(room, `${req.playerName} so'rovi rad etildi.`);
        } else {
          this.admit(room, req.playerId, req.avatar);
        }
        this.saveRooms(rooms);
        this.broadcastServersList();
        return;
      }

      case 'server:toggle_lock': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        room.isLocked = Boolean(msg.payload.isLocked);
        this.pushSystemChat(room, room.isLocked ? 'Server yopildi (bloklandi).' : 'Server ochildi!');
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'server:meta', payload: { server: summarize(room), adminId: room.adminId } });
        this.broadcastServersList();
        return;
      }

      case 'server:toggle_chat_lock': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        room.chatLocked = Boolean(msg.payload.chatLocked);
        this.pushSystemChat(room, room.chatLocked ? 'Admin matn yozishni yopdi (hech kim yoza olmaydi).' : 'Admin matn yozishni ochdi!');
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'server:meta', payload: { server: summarize(room), adminId: room.adminId } });
        this.broadcastServersList();
        return;
      }

      case 'server:toggle_auto_accept': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        room.autoAccept = Boolean(msg.payload.autoAccept);
        this.pushSystemChat(room, room.autoAccept ? "Avto-qabul yoqildi." : "So'rov rejimi yoqildi (Ha/Yo'q).");
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'server:meta', payload: { server: summarize(room), adminId: room.adminId } });
        this.broadcastServersList();
        return;
      }

      case 'server:set_max_players': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        const rawMax = Math.floor(Number(msg.payload.maxPlayers) || 8);
        room.maxPlayers = rawMax >= 999 ? 9999 : Math.max(Math.max(2, room.players.length), Math.min(50, rawMax));
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'server:meta', payload: { server: summarize(room), adminId: room.adminId } });
        this.broadcastServersList();
        return;
      }

      case 'server:transfer_admin': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        const target = room.players.find((p) => p.id === msg.payload.targetPlayerId);
        if (!target) return;
        for (const p of room.players) p.isAdmin = p.id === target.id;
        room.adminId = target.id;
        room.hostName = target.name;
        this.pushSystemChat(room, `Adminlik ${target.name} ga o'tkazildi!`);
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'server:meta', payload: { server: summarize(room), adminId: room.adminId } });
        this.broadcastServersList();
        return;
      }

      case 'server:kick_player': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        room.players = room.players.filter((p) => p.id !== msg.payload.targetPlayerId);
        this.saveRooms(rooms);
        this.emitPlayer(msg.payload.targetPlayerId, { type: 'server:kicked', payload: { reason: 'Admin sizni serverdan chiqardi.' } });
        this.emitRoom(room.id, { type: 'player:left', payload: { playerId: msg.payload.targetPlayerId } });
        this.broadcastServersList();
        return;
      }

      case 'server:leave':
        this.leaveCurrentRoom();
        return;

      case 'server:trigger_letter': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        this.startLetterRound(room, msg.payload?.letter);
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'round:update', payload: { round: room.round } });
        return;
      }

      case 'server:trigger_challenge': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        this.startChallenge(room);
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'round:update', payload: { round: room.round } });
        return;
      }

      case 'santa:drop_chest': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room) return;
        const tier = msg.payload?.tier === 'mega' ? 'mega' : 'normal';
        this.emitRoom(room.id, { type: 'santa:chest_drop', payload: { tier } });
        this.pushSystemChat(room, tier === 'mega' ? "🎆 Qor bobo: Ah-ha-ha-ha-ha! MEGA sovg'a sandiq tushdi!" : "🎅 Qor bobo: Ah-ha-ha-ha-ha! Sovg'a sandiq tushdi!");
        return;
      }

      case 'group:create': {
        const code = String(Math.floor(1000 + Math.random() * 9000));
        const name = (msg.payload?.name || '').trim().slice(0, 22) || `${this.lastName} guruhi`;
        this.currentGroup = {
          id: makeId('grp'),
          code,
          name,
          leaderId: this.playerId,
          members: [{ playerId: this.playerId, name: this.lastName, mark: 'leader', isLeader: true }],
        };
        this.onMessage({ type: 'group:update', payload: { group: this.currentGroup } });
        return;
      }

      case 'group:join': {
        const code = (msg.payload?.groupCode || '').trim();
        if (!code) return;
        this.onMessage({ type: 'server:error', payload: { message: `"${code}" kodli guruh topilmadi.` } });
        return;
      }

      case 'group:leave': {
        this.currentGroup = null;
        this.onMessage({ type: 'group:update', payload: { group: null } });
        return;
      }

      case 'group:set_mark': {
        if (!this.currentGroup || this.currentGroup.leaderId !== this.playerId) return;
        const m = this.currentGroup.members.find((x) => x.playerId === msg.payload.targetPlayerId);
        if (!m) return;
        m.mark = msg.payload.mark as SquadMarkId;
        this.onMessage({ type: 'group:update', payload: { group: { ...this.currentGroup, members: [...this.currentGroup.members] } } });
        return;
      }

      case 'group:voice': {
        if (!this.currentGroup) return;
        const member = this.currentGroup.members.find((m) => m.playerId === this.playerId);
        const message: GroupVoiceMessage = {
          id: makeId('vox'),
          fromPlayerId: this.playerId,
          fromName: this.lastName || member?.name || 'Oyinchi',
          fromMark: member?.mark,
          audioUrl: msg.payload.audioUrl,
          soundId: msg.payload.soundId,
          label: msg.payload.label,
          timestamp: Date.now(),
        };
        for (const m of this.currentGroup.members) {
          this.emitPlayer(m.playerId, { type: 'group:voice_received', payload: { message } });
        }
        return;
      }

      case 'match:join_group': {
        const safeName = (msg.payload.avatar?.name || 'Oyinchi').trim().slice(0, 20) || 'Oyinchi';
        this.lastName = safeName;
        const safeAvatar: AvatarConfig = { ...msg.payload.avatar, name: safeName };
        let matchRoom = rooms.find((r) => r.isMatch && !r.isLocked && r.players.length < MATCH_MAX_PLAYERS);
        if (!matchRoom) {
          matchRoom = {
            id: makeId('match'),
            name: (msg.payload.serverName || '').trim().slice(0, 32) || (this.currentGroup ? `Match: ${this.currentGroup.name} (10)` : 'Qishki Match Arena (10)'),
            hostName: safeName,
            maxPlayers: MATCH_MAX_PLAYERS,
            isLocked: false,
            chatLocked: false,
            autoAccept: true,
            startZoneId: Math.max(0, Math.min(ZONES.length - 1, Math.floor(Number(msg.payload.startZoneId) || 0))),
            mode: 'winter_freeplay',
            isMatch: true,
            createdAt: Date.now(),
            adminId: this.playerId,
            players: [],
            joinRequests: [],
            chat: [
              {
                id: makeId('msg'),
                senderId: 'system',
                senderName: 'Server',
                senderColor: '#38bdf8',
                kind: 'system',
                text: "10 talik Match boshlandi! Qor to'pi (Q) va Qilich (X) bilan jang qiling!",
                timestamp: Date.now(),
              },
            ],
            blockChanges: [],
            round: createInitialRound('winter_freeplay'),
            music: createInitialMusic(),
            persistent: false,
          };
          rooms.push(matchRoom);
        }
        this.admit(matchRoom, this.playerId, safeAvatar);
        this.saveRooms(rooms);
        this.broadcastServersList();
        return;
      }

      case 'match:create_custom': {
        const safeName = (msg.payload.avatar?.name || 'Oyinchi').trim().slice(0, 20) || 'Oyinchi';
        this.lastName = safeName;
        const safeAvatar: AvatarConfig = { ...msg.payload.avatar, name: safeName };
        const isDuel = msg.payload.kind === 'duel_1v1';
        const duelMode: DuelMode = msg.payload.duelMode === 'sword' || msg.payload.duelMode === 'mixed' ? msg.payload.duelMode : 'snowball';
        const room: StoredRoom = {
          id: makeId(isDuel ? 'duel' : 'king'),
          name: (msg.payload.serverName || '').trim().slice(0, 32) || (isDuel ? `1v1 Jang: ${safeName}` : `Qirol Match: ${safeName}`),
          hostName: safeName,
          maxPlayers: isDuel ? 2 : MATCH_MAX_PLAYERS,
          isLocked: false,
          chatLocked: false,
          autoAccept: true,
          startZoneId: 0,
          mode: 'winter_freeplay',
          isMatch: true,
          matchKind: isDuel ? 'duel_1v1' : 'king_match',
          duelMode: isDuel ? duelMode : undefined,
          kingPlayerId: !isDuel ? (msg.payload.kingPlayerId || this.playerId) : null,
          duelScores: {},
          createdAt: Date.now(),
          adminId: this.playerId,
          players: [],
          joinRequests: [],
          chat: [],
          blockChanges: [],
          round: createInitialRound('winter_freeplay'),
          music: createInitialMusic(),
          persistent: false,
        };
        rooms.push(room);
        this.admit(room, this.playerId, safeAvatar);
        this.saveRooms(rooms);
        this.broadcastServersList();
        return;
      }

      case 'match:set_king': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const target = room?.players.find((p) => p.id === msg.payload.targetPlayerId);
        if (!room || !target) return;
        room.kingPlayerId = target.id;
        room.matchKind = 'king_match';
        for (const p of room.players) {
          p.isKing = p.id === target.id;
          this.emitRoom(room.id, { type: 'player:updated', payload: { player: p } });
        }
        this.emitRoom(room.id, { type: 'match:king_changed', payload: { kingPlayerId: target.id, kingName: target.name } });
        this.saveRooms(rooms);
        return;
      }

      case 'match:sword_hit':
      case 'match:snowball_hit': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const attacker = room?.players.find((p) => p.id === this.playerId);
        if (!room || !attacker) return;
        const weapon = msg.type === 'match:sword_hit' ? 'sword' : 'snowball';
        attacker.score += weapon === 'sword' ? 15 : 10;
        this.emitPlayer(msg.payload.targetPlayerId, { type: 'match:hit', payload: { fromName: attacker.name, damage: weapon === 'sword' ? 2 : 1, weapon } });
        this.emitRoom(room.id, { type: 'player:updated', payload: { player: attacker } });
        if (room.matchKind === 'duel_1v1') {
          if (!room.duelScores) room.duelScores = {};
          const nextSc = (room.duelScores[attacker.id] ?? 0) + 1;
          room.duelScores[attacker.id] = nextSc;
          const scoresObj: Record<string, number> = {};
          for (const [pid, sc] of Object.entries(room.duelScores)) {
            scoresObj[room.players.find((p) => p.id === pid)?.name || pid] = sc;
          }
          const won = nextSc >= 5;
          this.emitRoom(room.id, { type: 'match:duel_score', payload: { scores: scoresObj, winnerName: won ? attacker.name : undefined, targetScore: 5 } });
          if (won) room.duelScores = {};
          this.saveRooms(rooms);
        }
        return;
      }

      case 'friend:invite': {
        const targetId = msg.payload.targetPlayerId || msg.payload.targetUsername || '';
        if (!targetId) return;
        const inv: FriendInvite = {
          id: makeId('inv'),
          fromPlayerId: this.playerId,
          fromName: this.lastName || 'Oyinchi',
          toPlayerId: targetId,
          kind: msg.payload.kind,
          duelMode: msg.payload.duelMode,
          roomId: this.activeRoomId ?? undefined,
          sentAt: Date.now(),
        };
        this.emitPlayer(targetId, { type: 'friend:invite_received', payload: { invite: inv } });
        return;
      }

      case 'friend:invite_respond': {
        const safeName = (msg.payload.avatar?.name || this.lastName || 'Oyinchi').trim().slice(0, 20);
        if (!msg.payload.accept) {
          this.emitPlayer(msg.payload.fromPlayerId, { type: 'friend:invite_declined', payload: { byName: safeName } });
          return;
        }
        const roomId = makeId('meet');
        const meetRoom: StoredRoom = {
          id: roomId,
          name: `Do'stlar: ${safeName}`,
          hostName: safeName,
          maxPlayers: MATCH_MAX_PLAYERS,
          isLocked: false,
          chatLocked: false,
          autoAccept: true,
          startZoneId: 0,
          mode: 'winter_freeplay',
          createdAt: Date.now(),
          adminId: this.playerId,
          players: [],
          joinRequests: [],
          chat: [],
          blockChanges: [],
          round: createInitialRound('winter_freeplay'),
          music: createInitialMusic(),
          persistent: false,
        };
        rooms.push(meetRoom);
        this.admit(meetRoom, this.playerId, msg.payload.avatar);
        this.saveRooms(rooms);
        this.emitPlayer(msg.payload.fromPlayerId, { type: 'friend:invite_accepted', payload: { byId: this.playerId, byName: safeName, roomId, kind: 'meet' } });
        this.emitPlayer(this.playerId, { type: 'friend:invite_accepted', payload: { byId: msg.payload.fromPlayerId, byName: "Do'stingiz", roomId, kind: 'meet' } });
        return;
      }

      case 'call:voice': {
        const message: GroupVoiceMessage = {
          id: makeId('cvox'),
          fromPlayerId: this.playerId,
          fromName: this.lastName || 'Oyinchi',
          audioUrl: msg.payload.audioUrl,
          soundId: msg.payload.soundId,
          label: msg.payload.label || 'Ovozli xabar',
          timestamp: Date.now(),
        };
        this.onMessage({ type: 'call:voice_received', payload: { message } });
        if (msg.payload.peerId) {
          this.emitPlayer(msg.payload.peerId, { type: 'call:voice_received', payload: { message } });
        } else if (this.activeRoomId) {
          this.emitRoom(this.activeRoomId, { type: 'call:voice_received', payload: { message } });
        }
        return;
      }

      case 'call:chat': {
        const text = (msg.payload.text || '').trim().slice(0, 240);
        if (!text) return;
        const message: ChatMessage = {
          id: makeId('cmsg'),
          senderId: this.playerId,
          senderName: this.lastName || 'Oyinchi',
          senderColor: '#38bdf8',
          kind: 'text',
          text,
          timestamp: Date.now(),
        };
        this.onMessage({ type: 'call:chat_received', payload: { message } });
        if (msg.payload.peerId) {
          this.emitPlayer(msg.payload.peerId, { type: 'call:chat_received', payload: { message } });
        } else if (this.activeRoomId) {
          this.emitRoom(this.activeRoomId, { type: 'call:chat_received', payload: { message } });
        }
        return;
      }

      case 'player:emote': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const player = room?.players.find((p) => p.id === this.playerId);
        if (!room || !player) return;
        player.emote = msg.payload.emote as EmoteId | null;
        player.emoteAt = player.emote ? Date.now() : undefined;
        this.emitRoom(room.id, { type: 'player:updated', payload: { player } });
        return;
      }

      case 'player:move': {
        if (!this.activeRoomId) return;
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const player = room?.players.find((p) => p.id === this.playerId);
        if (!room || !player) return;
        Object.assign(player, msg.payload);
        // Only broadcast over BroadcastChannel (avoid spamming localStorage on every frame!)
        this.channel?.postMessage({ targetRoomId: room.id, msg: { type: 'player:updated', payload: { player } } });
        return;
      }

      case 'player:avatar': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const player = room?.players.find((p) => p.id === this.playerId);
        if (!room || !player) return;
        player.name = (msg.payload.avatar?.name || player.name).trim().slice(0, 20);
        player.avatar = { ...msg.payload.avatar, name: player.name };
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'player:updated', payload: { player } });
        return;
      }

      case 'player:fell': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const player = room?.players.find((p) => p.id === this.playerId);
        if (!room || !player) return;
        const left = msg.payload.livesLeft;
        if (left <= 0) this.pushSystemChat(room, `${player.name}ning jonlari tugadi va o'yindan chiqdi!`);
        else if (room.round.phase === 'gone') this.pushSystemChat(room, `${player.name} pastga tushib ketdi! Bloklar qaytganida tiriladi (${left} ta jon qoldi).`);
        else this.pushSystemChat(room, `${player.name} pastga tushib ketdi! (${left} ta jon qoldi).`);
        this.saveRooms(rooms);
        return;
      }

      case 'block:update': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room) return;
        const { x, y, z, blockType } = msg.payload;
        room.blockChanges = room.blockChanges.filter((b) => !(b.x === x && b.y === y && b.z === z));
        room.blockChanges.push({ x, y, z, type: blockType });
        if (room.blockChanges.length > 1000) room.blockChanges.shift();
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'block:updated', payload: { x, y, z, blockType } });
        return;
      }

      case 'challenge:progress': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const player = room?.players.find((p) => p.id === this.playerId);
        const ch = room?.round.challenge;
        if (!room || !player || !ch || ch.metric !== msg.payload.metric) return;
        if (room.round.challengeCompletedBy.includes(this.playerId)) return;
        const next = (this.challengeProgress.get(this.playerId) ?? 0) + (msg.payload.delta ?? 1);
        this.challengeProgress.set(this.playerId, next);
        if (next >= ch.goal) {
          room.round.challengeCompletedBy.push(this.playerId);
          player.score += ch.reward;
          this.pushSystemChat(room, `${player.name} "${ch.title}" shartini bajardi! +${ch.reward} ball.`);
          this.saveRooms(rooms);
          this.emitRoom(room.id, { type: 'player:updated', payload: { player } });
          this.emitRoom(room.id, { type: 'round:update', payload: { round: room.round } });
        }
        return;
      }

      case 'chat:send': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const player = room?.players.find((p) => p.id === this.playerId);
        if (!room || !player) return;
        if (room.chatLocked && room.adminId !== this.playerId) {
          this.emitPlayer(this.playerId, {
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
          text: msg.payload.text?.trim().slice(0, 240),
          stickerId: msg.payload.stickerId,
          gifPresetId: msg.payload.gifPresetId,
          gifUrl: msg.payload.gifUrl,
          soundId: msg.payload.soundId,
          soundUrl: msg.payload.soundUrl,
          timestamp: Date.now(),
        };
        room.chat.push(message);
        if (room.chat.length > 80) room.chat.shift();
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'chat:message', payload: { message } });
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
          this.emitRoom(room.id, { type: 'gif:broadcast', payload: { broadcast } });
        }
        return;
      }

      case 'chat:whisper': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        const sender = room?.players.find((p) => p.id === this.playerId);
        const target = room?.players.find((p) => p.id === msg.payload.targetPlayerId);
        if (!room || !sender || !target) return;
        const text = (msg.payload.text || '').trim().slice(0, 240);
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
        this.emitPlayer(sender.id, { type: 'chat:whisper_received', payload: { whisper } });
        if (target.id !== sender.id) {
          this.emitPlayer(target.id, { type: 'chat:whisper_received', payload: { whisper } });
        }
        return;
      }

      case 'friend:request': {
        const room = this.activeRoomId ? rooms.find((r) => r.id === this.activeRoomId) : undefined;
        const sender = room?.players.find((p) => p.id === this.playerId);
        const senderName = sender?.name || this.lastName || 'Oyinchi';
        const targetId = msg.payload.targetPlayerId;
        const targetName = msg.payload.targetUsername?.trim();
        const targetPlayer = targetId
          ? room?.players.find((p) => p.id === targetId)
          : targetName
          ? room?.players.find((p) => p.name.toLowerCase() === targetName.toLowerCase())
          : undefined;
        const resolvedTargetId = targetPlayer?.id || targetId || targetName;
        if (!resolvedTargetId || resolvedTargetId === this.playerId) return;
        const request = {
          id: makeId('fr'),
          fromPlayerId: this.playerId,
          fromUsername: senderName,
          toPlayerId: resolvedTargetId,
          sentAt: Date.now(),
        };
        if (resolvedTargetId !== this.playerId) {
          this.emitPlayer(resolvedTargetId, { type: 'friend:request_received', payload: { request } });
        }
        return;
      }

      case 'friend:respond': {
        const room = this.activeRoomId ? rooms.find((r) => r.id === this.activeRoomId) : undefined;
        const responder = room?.players.find((p) => p.id === this.playerId);
        const requester = room?.players.find((p) => p.id === msg.payload.fromPlayerId);
        const responderName = responder?.name || this.lastName || 'Oyinchi';
        if (msg.payload.accept) {
          const otherName = requester?.name || msg.payload.fromPlayerId || 'Oyinchi';
          this.emitPlayer(this.playerId, { type: 'friend:added', payload: { friendUsername: otherName } });
          this.emitPlayer(msg.payload.fromPlayerId, { type: 'friend:added', payload: { friendUsername: responderName } });
        } else {
          this.emitPlayer(msg.payload.fromPlayerId, { type: 'friend:declined', payload: { fromUsername: responderName } });
        }
        return;
      }

      case 'music:control': {
        const room = rooms.find((r) => r.id === this.activeRoomId);
        if (!room || room.adminId !== this.playerId) return;
        if (typeof msg.payload.playing === 'boolean') room.music.playing = msg.payload.playing;
        if (typeof msg.payload.trackId === 'string') {
          room.music.trackId = msg.payload.trackId;
          if (msg.payload.customUrl === undefined) {
            room.music.customUrl = null;
            room.music.customName = null;
          }
        }
        if (msg.payload.customUrl !== undefined) {
          room.music.customUrl = msg.payload.customUrl;
          room.music.customName = msg.payload.customName ?? null;
        }
        if (typeof msg.payload.volume === 'number') {
          room.music.volume = Math.max(0, Math.min(1, msg.payload.volume));
        }
        room.music.updatedAt = Date.now();
        this.saveRooms(rooms);
        this.emitRoom(room.id, { type: 'music:update', payload: { music: room.music } });
        return;
      }
    }
  }
}
