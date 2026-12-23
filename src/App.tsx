import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuthUser,
  AvatarConfig,
  BlockType,
  ChatMessage,
  ClientMessage,
  DuelMode,
  EmoteId,
  FriendInvite,
  FriendRequest,
  GifBroadcast,
  GiftItemDef,
  GroupState,
  GroupVoiceMessage,
  InviteKind,
  JoinRequest,
  MusicState,
  OnlinePlayerBrief,
  PlayerProgress,
  PlayerState,
  RoundState,
  ServerMessage,
  ServerMode,
  ServerSummary,
  SoundPresetId,
  SquadMarkId,
  WhisperMessage,
} from './shared/types';
import { DEFAULT_AVATAR, HOTBAR_BLOCKS } from './shared/types';
import { VoxelEngine } from './game/VoxelEngine';
import { LocalRoomHost } from './game/localRoomHost';
import { clearAuthSession, loadRememberedUser, persistLocalFriend, removeFriend, saveRememberedUser, updateProfilePhoto } from './game/authClient';
import { addPlayerXp, getUnlockedRewardItems, loadProgress } from './game/progressStore';
import { audioEngine } from './game/audioEngine';
import AuthView from './components/AuthView';
import { LobbyView } from './components/LobbyView';
import { CharacterCreator } from './components/CharacterCreator';
import { GameHud } from './components/GameHud';
import { CenterGifOverlay } from './components/CenterGifOverlay';
import { DraggableCallWindow } from './components/DraggableCallWindow';
import { FriendsCatalogModal } from './components/FriendsCatalogModal';

const AVATAR_STORAGE_KEY = 'harfcraft_avatar_v1';

function loadSavedAvatar(): AvatarConfig {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    if (!raw) return DEFAULT_AVATAR;
    return { ...DEFAULT_AVATAR, ...(JSON.parse(raw) as Partial<AvatarConfig>) };
  } catch {
    return DEFAULT_AVATAR;
  }
}

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => loadRememberedUser());
  const [wsConnected, setWsConnected] = useState(false);
  const [localPlayerId, setLocalPlayerId] = useState('');
  const [servers, setServers] = useState<ServerSummary[]>([]);
  const [avatar, setAvatar] = useState<AvatarConfig>(loadSavedAvatar);
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [showFriendsCatalog, setShowFriendsCatalog] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingRequest, setPendingRequest] = useState<{
    serverId: string;
    serverName: string;
    requestId: string;
  } | null>(null);

  // Friends, private proximity whispers & nearby player tracking
  const [friends, setFriends] = useState<string[]>(() => loadRememberedUser()?.friends ?? []);
  const [whispers, setWhispers] = useState<WhisperMessage[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [nearestPlayer, setNearestPlayer] = useState<{ id: string; name: string; dist: number } | null>(null);
  const [whisperTarget, setWhisperTarget] = useState<{ id: string; name: string } | null>(null);
  const authUserRef = useRef<AuthUser | null>(null);
  authUserRef.current = authUser;
  const localPlayerIdRef = useRef<string>('');
  localPlayerIdRef.current = localPlayerId;

  // Active server game state
  const [activeServer, setActiveServer] = useState<ServerSummary | null>(null);
  const [adminId, setAdminId] = useState('');
  const [players, setPlayers] = useState<PlayerState[]>([]);
  const [round, setRound] = useState<RoundState | null>(null);
  const [music, setMusic] = useState<MusicState>({
    playing: false,
    trackId: 'peaceful',
    customUrl: null,
    customName: null,
    volume: 0.45,
    updatedAt: 0,
  });
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [currentZoneId, setCurrentZoneId] = useState(0);
  const [hearts, setHearts] = useState(10);
  const [lives, setLives] = useState(3);
  const [fallWarning, setFallWarning] = useState<{
    text: string;
    livesLeft: number;
    mode?: 'warn' | 'waiting' | 'revived' | 'gameover';
  } | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<BlockType>(HOTBAR_BLOCKS[0]);
  const [gifts, setGifts] = useState<GiftItemDef[]>([]);
  const [equippedGiftId, setEquippedGiftId] = useState<string | null>(null);
  const [santaToast, setSantaToast] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupState | null>(null);
  const [voiceMessages, setVoiceMessages] = useState<GroupVoiceMessage[]>([]);
  const [progress, setProgress] = useState<PlayerProgress>(() =>
    loadProgress(loadRememberedUser()?.username ?? 'guest'),
  );
  const [swordEquipped, setSwordEquipped] = useState(false);
  const [chestTimer, setChestTimer] = useState<{ secondsLeft: number; nextTier: 'normal' | 'mega' }>({
    secondsLeft: 300,
    nextTier: 'normal',
  });
  const [levelUpModal, setLevelUpModal] = useState<{ level: number; rewards: GiftItemDef[] } | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerBrief[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<FriendInvite | null>(null);
  const [activeCallPeer, setActiveCallPeer] = useState<{ id: string; name: string; kind: 'meet' | 'duel_1v1' | 'king_match' } | null>(null);
  const [callMessages, setCallMessages] = useState<ChatMessage[]>([]);
  const [callVoiceMessages, setCallVoiceMessages] = useState<GroupVoiceMessage[]>([]);
  const [duelScore, setDuelScore] = useState<{ scores: Record<string, number>; winnerName?: string; targetScore: number } | null>(null);
  const [thirdPerson, setThirdPerson] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [activeGif, setActiveGif] = useState<GifBroadcast | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const localHostRef = useRef<LocalRoomHost | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VoxelEngine | null>(null);
  const gifTimerRef = useRef<number | null>(null);
  const warnTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const santaTimerRef = useRef<number | null>(null);
  const lastCombatXpRef = useRef<number>(0);
  const lastBuildXpRef = useRef<number>(0);
  const prevRoundPhaseRef = useRef<RoundState['phase']>('idle');
  const prevCountdownRef = useRef<number>(0);
  const initialBlockChangesRef = useRef<Array<{ x: number; y: number; z: number; type: BlockType | null }>>([]);

  const awardXp = useCallback((amount: number) => {
    const uname = authUserRef.current?.username;
    if (!uname) return;
    const res = addPlayerXp(uname, amount);
    setProgress(res.progress);
    if (res.leveledUp) {
      audioEngine.playLevelUp();
      audioEngine.playSantaLaugh();
      setGifts((prev) => {
        const ids = new Set(prev.map((g) => g.id));
        return [...prev, ...res.unlockedRewards.filter((r) => !ids.has(r.id))];
      });
      setLevelUpModal({ level: res.newLevel, rewards: res.unlockedRewards });
    }
  }, []);

  // Automatically grant daily login + streak bonus when authenticated
  const authUsername = authUser?.username ?? null;
  useEffect(() => {
    if (!authUsername) return;
    const res = addPlayerXp(authUsername, 0);
    setProgress(res.progress);
    if (res.dailyBonusApplied > 0) {
      if (santaTimerRef.current !== null) window.clearTimeout(santaTimerRef.current);
      setSantaToast(`Kunlik bonus: +${res.dailyBonusApplied} XP (${res.progress.streakDays} kun ketma-ket)!`);
      santaTimerRef.current = window.setTimeout(() => setSantaToast(null), 4600);
    }
    if (res.leveledUp) {
      audioEngine.playLevelUp();
      setLevelUpModal({ level: res.newLevel, rewards: res.unlockedRewards });
    }
  }, [authUsername]);

  const sendWs = useCallback((msg: ClientMessage) => {
    if (localHostRef.current) {
      localHostRef.current.send(msg);
      return;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  // Connect real-time WebSocket server first; seamlessly activate LocalRoomHost on Vercel/static hosting!
  useEffect(() => {
    let closed = false;
    let wsOpened = false;
    let fallbackTimer = 0;
    let reconnectTimer = 0;

    const handleServerMessage = (msg: ServerMessage) => {
      switch (msg.type) {
          case 'welcome':
            setLocalPlayerId(msg.payload.playerId);
            setServers(msg.payload.servers);
            break;

          case 'servers:list':
            setServers(msg.payload.servers);
            break;

          case 'request:pending':
            setPendingRequest(msg.payload);
            setNotice(null);
            break;

          case 'request:declined':
            setPendingRequest(null);
            setNotice(msg.payload.reason || `"${msg.payload.serverName}" serveriga kirish rad etildi.`);
            break;

          case 'request:received':
            setJoinRequests((prev) =>
              prev.some((r) => r.id === msg.payload.request.id) ? prev : [...prev, msg.payload.request],
            );
            audioEngine.playJoinRequest();
            break;

          case 'request:removed':
            setJoinRequests((prev) => prev.filter((r) => r.id !== msg.payload.requestId));
            break;

          case 'server:joined': {
            const snap = msg.payload.snapshot;
            setPendingRequest(null);
            setNotice(null);
            setActiveServer(snap.server);
            setAdminId(snap.adminId);
            setPlayers(snap.players);
            setRound(snap.round);
            setMusic(snap.music);
            setChat(snap.chat);
            setJoinRequests(snap.joinRequests);
            setCurrentZoneId(snap.server.startZoneId);
            setHearts(10);
            setLives(3);
            setFallWarning(null);
            const savedRewards = getUnlockedRewardItems(loadProgress(authUserRef.current?.username ?? 'guest'));
            setGifts(savedRewards);
            setEquippedGiftId(null);
            setSwordEquipped(false);
            setSantaToast(null);
            if (snap.server.isMatch) {
              awardXp(80);
            }
            initialBlockChangesRef.current = snap.blockChanges;
            prevRoundPhaseRef.current = snap.round.phase;
            audioEngine.applyMusicState(snap.music);
            break;
          }

          case 'server:meta':
            setActiveServer(msg.payload.server);
            setAdminId(msg.payload.adminId);
            break;

          case 'server:kicked':
            setActiveServer(null);
            setPlayers([]);
            setRound(null);
            setJoinRequests([]);
            setNotice(msg.payload.reason);
            audioEngine.applyMusicState({ ...music, playing: false });
            break;

          case 'server:error':
            setNotice(msg.payload.message);
            break;

          case 'player:joined':
            setPlayers((prev) =>
              prev.some((p) => p.id === msg.payload.player.id) ? prev : [...prev, msg.payload.player],
            );
            break;

          case 'player:left':
            setPlayers((prev) => prev.filter((p) => p.id !== msg.payload.playerId));
            break;

          case 'player:updated':
            setPlayers((prev) =>
              prev.some((p) => p.id === msg.payload.player.id)
                ? prev.map((p) => (p.id === msg.payload.player.id ? msg.payload.player : p))
                : [...prev, msg.payload.player],
            );
            break;

          case 'block:updated':
            engineRef.current?.applySingleBlock(
              msg.payload.x,
              msg.payload.y,
              msg.payload.z,
              msg.payload.blockType,
            );
            break;

          case 'round:update': {
            const r = msg.payload.round;
            setRound(r);
            // Play crisp video-authentic SFX on phase changes & ticking countdown
            if (r.phase === 'countdown' && r.secondsRemaining !== prevCountdownRef.current) {
              prevCountdownRef.current = r.secondsRemaining;
              audioEngine.playTick(r.secondsRemaining <= 3);
            } else if (prevRoundPhaseRef.current !== 'gone' && r.phase === 'gone') {
              audioEngine.playGone();
            } else if (prevRoundPhaseRef.current !== 'restored' && r.phase === 'restored') {
              audioEngine.playRestore();
            }
            prevRoundPhaseRef.current = r.phase;
            break;
          }

          case 'chat:message':
            setChat((prev) => [...prev.slice(-79), msg.payload.message]);
            if (msg.payload.message.kind === 'sticker' && msg.payload.message.soundId) {
              audioEngine.playPresetSound(msg.payload.message.soundId);
            } else if (msg.payload.message.kind === 'text') {
              audioEngine.playChat();
            }
            break;

          case 'chat:whisper_received': {
            const wh = msg.payload.whisper;
            setWhispers((prev) => [...prev.slice(-99), wh]);
            audioEngine.playChat();
            if (wh.fromPlayerId !== localPlayerIdRef.current) {
              setWhisperTarget((curr) => curr ?? { id: wh.fromPlayerId, name: wh.fromUsername });
            }
            break;
          }

          case 'friend:request_received':
            setFriendRequests((prev) =>
              prev.some((r) => r.fromPlayerId === msg.payload.request.fromPlayerId) ? prev : [...prev, msg.payload.request],
            );
            audioEngine.playJoinRequest();
            break;

          case 'friend:added': {
            const fname = msg.payload.friendUsername;
            setFriends((prev) => (prev.some((f) => f.toLowerCase() === fname.toLowerCase()) ? prev : [...prev, fname]));
            if (authUserRef.current) {
              void persistLocalFriend(authUserRef.current.username, fname);
            }
            setNotice(`${fname} do'stlaringiz ro'yxatiga qo'shildi!`);
            audioEngine.playRestore();
            break;
          }

          case 'friend:declined':
            setNotice(`${msg.payload.fromUsername} do'stlik taklifini rad etdi.`);
            break;

          case 'gif:broadcast': {
            const b = msg.payload.broadcast;
            setActiveGif(b);
            if (b.soundUrl) {
              audioEngine.playCustomSoundUrl(b.soundUrl);
            } else if (b.soundId && b.soundId !== 'none') {
              audioEngine.playPresetSound(b.soundId);
            }
            if (gifTimerRef.current !== null) window.clearTimeout(gifTimerRef.current);
            gifTimerRef.current = window.setTimeout(() => setActiveGif(null), 4300);
            break;
          }

          case 'music:update':
            setMusic(msg.payload.music);
            audioEngine.applyMusicState(msg.payload.music);
            break;

          case 'group:update':
            setGroup(msg.payload.group);
            if (!msg.payload.group) {
              setVoiceMessages([]);
            }
            break;

          case 'group:voice_received': {
            const vm = msg.payload.message;
            setVoiceMessages((prev) => [...prev.slice(-29), vm]);
            if (vm.audioUrl) {
              audioEngine.playCustomSoundUrl(vm.audioUrl);
            } else if (vm.soundId) {
              audioEngine.playPresetSound(vm.soundId);
            }
            if (santaTimerRef.current !== null) window.clearTimeout(santaTimerRef.current);
            setSantaToast(`🎙️ ${vm.fromName}: ${vm.label || 'Guruh ovozi'}`);
            santaTimerRef.current = window.setTimeout(() => setSantaToast(null), 3200);
            break;
          }

          case 'santa:chest_drop':
            engineRef.current?.triggerChestDrop(msg.payload.tier);
            break;

          case 'match:hit':
            engineRef.current?.applyMatchHit(msg.payload.damage);
            audioEngine.playSwordSlash();
            if (santaTimerRef.current !== null) window.clearTimeout(santaTimerRef.current);
            setSantaToast(
              msg.payload.weapon === 'snowball'
                ? `❄️ ${msg.payload.fromName} qor to'pi bilan urdi!`
                : `⚔️ ${msg.payload.fromName} sizga zarba berdi!`,
            );
            santaTimerRef.current = window.setTimeout(() => setSantaToast(null), 2200);
            break;

          case 'match:king_changed':
            audioEngine.playCrownFanfare();
            if (santaTimerRef.current !== null) window.clearTimeout(santaTimerRef.current);
            setSantaToast(`👑 Yangi Match Qiroli: ${msg.payload.kingName}!`);
            santaTimerRef.current = window.setTimeout(() => setSantaToast(null), 4200);
            break;

          case 'match:duel_score':
            setDuelScore(msg.payload);
            if (msg.payload.winnerName) {
              audioEngine.playCrownFanfare();
              awardXp(90);
              window.setTimeout(() => setDuelScore(null), 4500);
            }
            break;

          case 'lobby:players_online':
            setOnlinePlayers(msg.payload.players);
            break;

          case 'friend:invite_received':
            setIncomingInvite(msg.payload.invite);
            audioEngine.playRingtone();
            break;

          case 'friend:invite_accepted':
            setIncomingInvite(null);
            setActiveCallPeer({
              id: msg.payload.byId,
              name: msg.payload.byName,
              kind: msg.payload.kind,
            });
            setCallMessages([]);
            setCallVoiceMessages([]);
            setNotice(`${msg.payload.byName} taklifni qabul qildi! Endi birgasiz.`);
            audioEngine.playRestore();
            break;

          case 'friend:invite_declined':
            setNotice(`${msg.payload.byName} chaqiruvni rad etdi.`);
            break;

          case 'call:voice_received': {
            const vm = msg.payload.message;
            setCallVoiceMessages((prev) => [...prev.slice(-29), vm]);
            if (vm.audioUrl) audioEngine.playCustomSoundUrl(vm.audioUrl);
            else if (vm.soundId) audioEngine.playPresetSound(vm.soundId);
            break;
          }

          case 'call:chat_received':
            setCallMessages((prev) => [...prev.slice(-49), msg.payload.message]);
            audioEngine.playChat();
            break;
      }
    };

    const startLocalFallback = () => {
      if (closed || wsOpened || localHostRef.current) return;
      try {
        wsRef.current?.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
      localHostRef.current = new LocalRoomHost(handleServerMessage);
      setWsConnected(true);
    };

    const connectWs = () => {
      if (closed || localHostRef.current) return;
      // Fast fallback on Vercel / static hosting where WebSocket server doesn't exist
      fallbackTimer = window.setTimeout(() => {
        if (!wsOpened && !closed) {
          startLocalFallback();
        }
      }, 1600);

      let ws: WebSocket;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        wsRef.current = ws;
      } catch {
        startLocalFallback();
        return;
      }

      ws.onopen = () => {
        if (closed) return;
        wsOpened = true;
        window.clearTimeout(fallbackTimer);
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'lobby:subscribe' }));
      };

      ws.onerror = () => {
        if (!wsOpened && !closed) {
          window.clearTimeout(fallbackTimer);
          startLocalFallback();
        }
      };

      ws.onclose = () => {
        if (localHostRef.current) return;
        if (!wsOpened && !closed) {
          window.clearTimeout(fallbackTimer);
          startLocalFallback();
          return;
        }
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connectWs, 1800);
        }
      };

      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        handleServerMessage(msg);
      };
    };

    connectWs();
    return () => {
      closed = true;
      window.clearTimeout(fallbackTimer);
      window.clearTimeout(reconnectTimer);
      if (gifTimerRef.current !== null) window.clearTimeout(gifTimerRef.current);
      if (warnTimerRef.current !== null) window.clearTimeout(warnTimerRef.current);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (santaTimerRef.current !== null) window.clearTimeout(santaTimerRef.current);
      wsRef.current?.close();
      localHostRef.current?.dispose();
      localHostRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mount Three.js VoxelEngine inside isolated container ref when entering a server
  const activeServerId = activeServer?.id ?? null;
  useEffect(() => {
    if (!activeServerId || !canvasMountRef.current) return;

    const engine = new VoxelEngine(
      canvasMountRef.current,
      avatar,
      activeServer?.startZoneId ?? 0,
      {
        onMove: (payload) => sendWs({ type: 'player:move', payload }),
        onBlockUpdate: (x, y, z, blockType) => {
          sendWs({ type: 'block:update', payload: { x, y, z, blockType } });
          const now = Date.now();
          if (now - lastBuildXpRef.current > 6000) {
            lastBuildXpRef.current = now;
            awardXp(8);
          }
        },
        onChallengeMetric: (metric) => sendWs({ type: 'challenge:progress', payload: { metric } }),
        onFell: (zoneId, livesLeft, awaitingRevive) => {
          sendWs({ type: 'player:fell', payload: { zoneId, livesLeft } });
          audioEngine.playGone();
          if (warnTimerRef.current !== null) window.clearTimeout(warnTimerRef.current);
          if (livesLeft <= 0) {
            setFallWarning({
              text: "Jonlaringiz tugadi! Hozir o'yindan chiqib ketasiz...",
              livesLeft: 0,
              mode: 'gameover',
            });
            if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
            exitTimerRef.current = window.setTimeout(() => {
              sendWs({ type: 'server:leave' });
              setActiveServer(null);
              setPlayers([]);
              setRound(null);
              setJoinRequests([]);
              setFallWarning(null);
              setLives(3);
              setHearts(10);
              setNotice("Sizning 3 ta joningiz tugagani sababli o'yindan chiqdingiz. Yana qo'shilishingiz mumkin!");
              audioEngine.applyMusicState({
                playing: false,
                trackId: 'peaceful',
                customUrl: null,
                customName: null,
                volume: 0.45,
                updatedAt: 0,
              });
            }, 2200);
          } else if (awaitingRevive) {
            setFallWarning({
              text: `Bloklar qaytganida yana tirilasiz! (${livesLeft} ta jon qoldi)`,
              livesLeft,
              mode: 'waiting',
            });
          } else {
            setFallWarning({
              text: `Siz o'yindan chiqishingizga ${livesLeft} ta jon qoldi!`,
              livesLeft,
              mode: 'warn',
            });
            warnTimerRef.current = window.setTimeout(() => setFallWarning(null), 3200);
          }
        },
        onRevived: () => {
          audioEngine.playRestore();
          if (warnTimerRef.current !== null) window.clearTimeout(warnTimerRef.current);
          setFallWarning({
            text: "Bloklar qaytib keldi — siz tirildingiz!",
            livesLeft: 0,
            mode: 'revived',
          });
          warnTimerRef.current = window.setTimeout(() => setFallWarning(null), 2400);
        },
        onZoneChanged: (zoneId) => setCurrentZoneId(zoneId),
        onHeartsChanged: (h) => setHearts(h),
        onLivesChanged: (l) => setLives(l),
        onPointerLockChange: (locked) => setPointerLocked(locked),
        onPlaySfx: (sfx) => {
          if (sfx === 'break') audioEngine.playBlockBreak();
          else if (sfx === 'place') audioEngine.playBlockPlace();
          else if (sfx === 'jump') audioEngine.playJump();
        },
        onPlayFirework: () => audioEngine.playFirework(),
        onSwordSlash: () => audioEngine.playSwordSlash(),
        onSwordHit: (targetPlayerId) => {
          sendWs({ type: 'match:sword_hit', payload: { targetPlayerId } });
          const now = Date.now();
          if (now - lastCombatXpRef.current > 4000) {
            lastCombatXpRef.current = now;
            awardXp(15);
          }
        },
        onSwordStateChange: (equipped) => setSwordEquipped(equipped),
        onChestTimerTick: (secondsLeft, nextTier) => setChestTimer({ secondsLeft, nextTier }),
        onSnowballHitPlayer: (targetPlayerId) => {
          sendWs({ type: 'match:snowball_hit', payload: { targetPlayerId } });
          const now = Date.now();
          if (now - lastCombatXpRef.current > 4000) {
            lastCombatXpRef.current = now;
            awardXp(12);
          }
        },
        onNearestPlayerChange: (player) => setNearestPlayer(player),
        onSantaLaugh: () => {
          audioEngine.playSantaLaugh();
        },
        onSantaDrop: (tier) => {
          if (santaTimerRef.current !== null) window.clearTimeout(santaTimerRef.current);
          setSantaToast(
            tier === 'mega'
              ? "🎆🎅 Qor bobo: Ah-ha-ha! MEGA sandiq va salyutlar tushdi!"
              : "🎆🎅 Qor bobo: Ah-ha-ha-ha! Sovg'a sandiq va salyut tushdi!",
          );
          santaTimerRef.current = window.setTimeout(() => setSantaToast(null), 5000);
        },
        onGiftCollected: (item) => {
          audioEngine.playGiftOpen();
          awardXp(65);
          setGifts((prev) => (prev.some((g) => g.id === item.id) ? prev : [...prev, item]));
          setEquippedGiftId(item.id);
          if (item.id === 'golden_apple' || item.id === 'legendary_chest') {
            engineRef.current?.restoreHearts(10);
          }
          if (santaTimerRef.current !== null) window.clearTimeout(santaTimerRef.current);
          setSantaToast(`${item.emoji} Sovg'a topildi: ${item.name} — ${item.desc} (+65 XP)`);
          santaTimerRef.current = window.setTimeout(() => setSantaToast(null), 4200);
        },
      },
    );
    engine.setLocalPlayerId(localPlayerId);
    engine.setSelectedBlock(selectedBlock);
    if (initialBlockChangesRef.current.length > 0) {
      engine.applyBlockChanges(initialBlockChangesRef.current);
      initialBlockChangesRef.current = [];
    }
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeServerId]);

  useEffect(() => {
    if (localPlayerId) engineRef.current?.setLocalPlayerId(localPlayerId);
  }, [localPlayerId]);

  useEffect(() => {
    engineRef.current?.syncRemotePlayers(players);
  }, [players]);

  useEffect(() => {
    if (round) engineRef.current?.setRoundState(round);
  }, [round]);

  useEffect(() => {
    engineRef.current?.setSelectedBlock(selectedBlock);
  }, [selectedBlock]);

  useEffect(() => {
    engineRef.current?.setEquippedGift(equippedGiftId);
  }, [equippedGiftId]);

  useEffect(() => {
    engineRef.current?.setUiLocked(drawerOpen || showCustomizer || showFriendsCatalog || Boolean(whisperTarget));
  }, [drawerOpen, showCustomizer, showFriendsCatalog, whisperTarget]);

  // Pressing M near another player opens private whisper / friend request for ONLY that player!
  useEffect(() => {
    if (!activeServer) return;
    const onKeyM = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyM' && nearestPlayer && !drawerOpen && !showCustomizer && !showFriendsCatalog) {
        e.preventDefault();
        setWhisperTarget({ id: nearestPlayer.id, name: nearestPlayer.name });
      }
    };
    window.addEventListener('keydown', onKeyM);
    return () => window.removeEventListener('keydown', onKeyM);
  }, [activeServer, nearestPlayer, drawerOpen, showCustomizer, showFriendsCatalog]);

  const handleAuthenticated = (user: AuthUser) => {
    saveRememberedUser(user);
    setAuthUser(user);
    setFriends(user.friends || []);
    setAvatar((prev) => {
      const updated = { ...prev, name: user.username };
      try {
        localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const handleLogout = () => {
    clearAuthSession();
    setAuthUser(null);
    setFriends([]);
    setWhispers([]);
    setFriendRequests([]);
    setWhisperTarget(null);
    setNearestPlayer(null);
    setShowFriendsCatalog(false);
  };

  const handleSaveAvatar = () => {
    try {
      localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(avatar));
    } catch {
      // Ignore storage quota errors
    }
    engineRef.current?.setLocalAvatar(avatar);
    if (activeServer) {
      sendWs({ type: 'player:avatar', payload: { avatar } });
    }
    setShowCustomizer(false);
  };

  const handleCreateServer = (payload: {
    name: string;
    maxPlayers: number;
    isLocked: boolean;
    autoAccept: boolean;
    startZoneId: number;
    mode: ServerMode;
  }) => {
    audioEngine.unlock();
    sendWs({
      type: 'server:create',
      payload: {
        ...payload,
        avatar,
      },
    });
  };

  const handleRequestJoin = (serverId: string) => {
    audioEngine.unlock();
    sendWs({
      type: 'server:request_join',
      payload: { serverId, avatar },
    });
  };

  const handleJoinMatch = () => {
    audioEngine.unlock();
    sendWs({
      type: 'match:join_group',
      payload: { avatar },
    });
  };

  const handleCreateCustomMatch = (kind: 'duel_1v1' | 'king_match', duelMode?: DuelMode) => {
    audioEngine.unlock();
    setDuelScore(null);
    sendWs({
      type: 'match:create_custom',
      payload: { kind, duelMode, avatar },
    });
  };

  const handleUploadPhoto = async (photoUrl: string | null) => {
    if (!authUser) return;
    const saved = await updateProfilePhoto(authUser.username, photoUrl);
    const updated: AuthUser = { ...authUser, photoUrl: saved };
    setAuthUser(updated);
    saveRememberedUser(updated);
    setNotice(saved ? 'Profil rasmingiz yangilandi!' : "Profil rasmi o'chirildi.");
  };

  const handleRemoveFriend = async (friendUsername: string) => {
    if (!authUser) return;
    await removeFriend(authUser.username, friendUsername);
    const nextFriends = friends.filter((f) => f.toLowerCase() !== friendUsername.toLowerCase());
    setFriends(nextFriends);
    const updated: AuthUser = { ...authUser, friends: nextFriends };
    setAuthUser(updated);
    saveRememberedUser(updated);
    setNotice(`${friendUsername} do'stlar ro'yxatidan o'chirildi.`);
  };

  const handleSendFriendRequest = (target: { targetPlayerId?: string; targetUsername?: string }) => {
    sendWs({ type: 'friend:request', payload: target });
    setNotice("Do'stlik taklifi yuborildi! Qabul qilishini kuting.");
  };

  const handleRespondFriendRequest = (req: FriendRequest, accept: boolean) => {
    sendWs({ type: 'friend:respond', payload: { requestId: req.id, fromPlayerId: req.fromPlayerId, accept } });
    setFriendRequests((prev) => prev.filter((r) => r.id !== req.id));
  };

  const handleInviteFriend = (
    target: { targetPlayerId?: string; targetUsername?: string },
    kind: InviteKind,
    duelMode?: DuelMode,
  ) => {
    // Strictly allow invites ONLY to accepted friends
    const resolvedName =
      target.targetUsername ||
      onlinePlayers.find((op) => op.id === target.targetPlayerId)?.name ||
      players.find((p) => p.id === target.targetPlayerId)?.name ||
      '';
    const isAcceptedFriend =
      Boolean(resolvedName) && friends.some((f) => f.toLowerCase() === resolvedName.toLowerCase());
    if (!isAcceptedFriend) {
      setNotice("Chaqirish uchun avval do'stlik taklifini qabul qilishi kerak!");
      setShowFriendsCatalog(true);
      return;
    }
    audioEngine.unlock();
    sendWs({
      type: 'friend:invite',
      payload: { ...target, kind, duelMode },
    });
    setNotice("Chaqiruv yuborildi! Do'stingiz qabul qilishini kuting.");
  };

  const handleRespondInvite = (invite: FriendInvite, accept: boolean) => {
    audioEngine.unlock();
    sendWs({
      type: 'friend:invite_respond',
      payload: {
        inviteId: invite.id,
        fromPlayerId: invite.fromPlayerId,
        accept,
        avatar,
      },
    });
    setIncomingInvite(null);
  };

  const handleTriggerEmote = (emote: EmoteId) => {
    audioEngine.playEmote();
    engineRef.current?.triggerEmote(emote);
    sendWs({ type: 'player:emote', payload: { emote } });
  };

  const handleLeaveServer = () => {
    sendWs({ type: 'server:leave' });
    setActiveServer(null);
    setPlayers([]);
    setRound(null);
    setJoinRequests([]);
    setGifts([]);
    setEquippedGiftId(null);
    setSantaToast(null);
    audioEngine.applyMusicState({ ...music, playing: false });
  };

  const handleToggleCamera = () => {
    const next = !thirdPerson;
    setThirdPerson(next);
    engineRef.current?.setThirdPerson(next);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioEngine.setMuted(next);
  };

  const handleSendChat = (payload: {
    kind: 'text' | 'sticker' | 'gif';
    text?: string;
    stickerId?: string;
    gifPresetId?: string;
    gifUrl?: string;
    soundId?: SoundPresetId;
    soundUrl?: string;
  }) => {
    sendWs({ type: 'chat:send', payload });
    if (payload.kind === 'text') {
      sendWs({ type: 'challenge:progress', payload: { metric: 'chat' } });
    } else {
      sendWs({ type: 'challenge:progress', payload: { metric: 'sticker' } });
    }
  };

  if (!authUser) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      {!activeServer ? (
        <LobbyView
          connected={wsConnected}
          authUser={authUser}
          servers={servers}
          onlinePlayers={onlinePlayers}
          localPlayerId={localPlayerId}
          friends={friends}
          friendRequestCount={friendRequests.length}
          avatar={avatar}
          progress={progress}
          pendingRequest={pendingRequest}
          notice={notice}
          onLogout={handleLogout}
          onOpenCustomizer={() => setShowCustomizer(true)}
          onOpenFriendsCatalog={() => setShowFriendsCatalog(true)}
          onSendFriendRequest={handleSendFriendRequest}
          onJoinMatch={handleJoinMatch}
          onCreateCustomMatch={handleCreateCustomMatch}
          onInviteFriend={handleInviteFriend}
          onCreateServer={handleCreateServer}
          onRequestJoin={handleRequestJoin}
          onCancelRequest={(serverId) => {
            sendWs({ type: 'server:cancel_request', payload: { serverId } });
            setPendingRequest(null);
          }}
          onClearNotice={() => setNotice(null)}
        />
      ) : (
        <>
          {/* Isolated WebGL mount container */}
          <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

          {round && (
            <GameHud
              server={activeServer}
              localPlayerId={localPlayerId}
              adminId={adminId}
              players={players}
              round={round}
              music={music}
              chat={chat}
              whispers={whispers}
              friends={friends}
              friendRequests={friendRequests}
              nearestPlayer={nearestPlayer}
              whisperTarget={whisperTarget}
              joinRequests={joinRequests}
              currentZoneId={currentZoneId}
              hearts={hearts}
              lives={lives}
              fallWarning={fallWarning}
              selectedBlock={selectedBlock}
              gifts={gifts}
              equippedGiftId={equippedGiftId}
              santaToast={santaToast}
              group={group}
              voiceMessages={voiceMessages}
              progress={progress}
              swordEquipped={swordEquipped}
              chestTimer={chestTimer}
              levelUpModal={levelUpModal}
              thirdPerson={thirdPerson}
              muted={muted}
              pointerLocked={pointerLocked}
              onSelectBlock={setSelectedBlock}
              onEquipGift={setEquippedGiftId}
              onToggleSword={() => engineRef.current?.toggleSword()}
              onDropChest={(tier) => sendWs({ type: 'santa:drop_chest', payload: { tier } })}
              onDismissLevelUp={() => setLevelUpModal(null)}
              onCreateGroup={(name) => sendWs({ type: 'group:create', payload: { name } })}
              onJoinGroup={(code) => sendWs({ type: 'group:join', payload: { groupCode: code } })}
              onLeaveGroup={() => sendWs({ type: 'group:leave' })}
              onSetSquadMark={(targetPlayerId: string, mark: SquadMarkId) =>
                sendWs({ type: 'group:set_mark', payload: { targetPlayerId, mark } })
              }
              onSendGroupVoice={(payload) => sendWs({ type: 'group:voice', payload })}
              onJoinMatchWithGroup={handleJoinMatch}
              onlinePlayers={onlinePlayers}
              duelScore={duelScore}
              onTriggerEmote={handleTriggerEmote}
              onInviteFriend={handleInviteFriend}
              onSetKing={(targetPlayerId) => sendWs({ type: 'match:set_king', payload: { targetPlayerId } })}
              onCreateCustomMatch={handleCreateCustomMatch}
              onToggleCamera={handleToggleCamera}
              onToggleMute={handleToggleMute}
              onThrowSnowball={() => engineRef.current?.throwSnowball()}
              onOpenCustomizer={() => setShowCustomizer(true)}
              onTeleportZone={(zoneId) => engineRef.current?.teleportToZone(zoneId)}
              onLeaveServer={handleLeaveServer}
              onRespondRequest={(requestId, accept) => sendWs({ type: 'server:respond_request', payload: { requestId, accept } })}
              onToggleLock={(isLocked) => sendWs({ type: 'server:toggle_lock', payload: { isLocked } })}
              onToggleChatLock={(chatLocked) => sendWs({ type: 'server:toggle_chat_lock', payload: { chatLocked } })}
              onToggleAutoAccept={(autoAccept) => sendWs({ type: 'server:toggle_auto_accept', payload: { autoAccept } })}
              onSetMaxPlayers={(maxPlayers) => sendWs({ type: 'server:set_max_players', payload: { maxPlayers } })}
              onTransferAdmin={(targetPlayerId) => sendWs({ type: 'server:transfer_admin', payload: { targetPlayerId } })}
              onKickPlayer={(targetPlayerId) => sendWs({ type: 'server:kick_player', payload: { targetPlayerId } })}
              onTriggerLetter={(letter) => sendWs({ type: 'server:trigger_letter', payload: letter ? { letter } : undefined })}
              onTriggerChallenge={() => sendWs({ type: 'server:trigger_challenge' })}
              onOpenWhisper={setWhisperTarget}
              onSendWhisper={(targetPlayerId, text) => sendWs({ type: 'chat:whisper', payload: { targetPlayerId, text } })}
              onSendFriendRequest={(targetPlayerId) => handleSendFriendRequest({ targetPlayerId })}
              onRespondFriendRequest={(requestId, fromPlayerId, accept) => {
                sendWs({ type: 'friend:respond', payload: { requestId, fromPlayerId, accept } });
                setFriendRequests((prev) => prev.filter((r) => r.id !== requestId));
              }}
              onSendChat={handleSendChat}
              onMusicControl={(payload) => sendWs({ type: 'music:control', payload })}
              onOpenFriendsCatalog={() => setShowFriendsCatalog(true)}
              onDrawerOpenChange={setDrawerOpen}
            />
          )}

          {/* Center-screen GIF + sound overlay */}
          <CenterGifOverlay broadcast={activeGif} />
        </>
      )}

      {/* Draggable / Movable Friend Invite & Call/Voice/Chat/Emotes Window */}
      <DraggableCallWindow
        incomingInvite={incomingInvite}
        activeCallPeer={activeCallPeer}
        localPlayerId={localPlayerId}
        callMessages={callMessages}
        callVoiceMessages={callVoiceMessages}
        allMuted={muted}
        onToggleMuteAll={handleToggleMute}
        onRespondInvite={handleRespondInvite}
        onSendCallVoice={(payload) => sendWs({ type: 'call:voice', payload: { ...payload, peerId: activeCallPeer?.id } })}
        onSendCallChat={(text) => sendWs({ type: 'call:chat', payload: { text, peerId: activeCallPeer?.id } })}
        onTriggerEmote={handleTriggerEmote}
        onCloseCall={() => setActiveCallPeer(null)}
      />

      {showFriendsCatalog && (
        <FriendsCatalogModal
          authUser={authUser}
          friends={friends}
          friendRequests={friendRequests}
          onlinePlayers={onlinePlayers}
          localPlayerId={localPlayerId}
          onClose={() => setShowFriendsCatalog(false)}
          onUploadPhoto={handleUploadPhoto}
          onSendFriendRequest={handleSendFriendRequest}
          onRespondFriendRequest={handleRespondFriendRequest}
          onRemoveFriend={handleRemoveFriend}
          onInviteFriend={handleInviteFriend}
        />
      )}

      {showCustomizer && (
        <CharacterCreator
          avatar={avatar}
          onChange={setAvatar}
          onSave={handleSaveAvatar}
          onClose={() => setShowCustomizer(false)}
        />
      )}
    </div>
  );
}
