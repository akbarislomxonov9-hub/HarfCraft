import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Eye,
  Gift,
  Heart,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  Music,
  Pause,
  Phone,
  Play,
  Send,
  Shield,
  Smile,
  Snowflake,
  Sparkles,
  Square,
  Swords,
  Trophy,
  Unlock,
  Upload,
  UserCog,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type {
  BlockType,
  ChatMessage,
  DuelMode,
  EmoteId,
  FriendRequest,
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
  ServerSummary,
  SoundPresetId,
  SquadMarkId,
  WhisperMessage,
} from '../shared/types';
import {
  ACTIVE_LETTERS,
  BLOCK_CATALOG,
  EMOTE_DEFS,
  HOTBAR_BLOCKS,
  LETTER_HINTS,
  MATCH_MAX_PLAYERS,
  PRESET_GIFS,
  PRESET_MUSIC_TRACKS,
  SOUND_PRESETS,
  SQUAD_MARKS,
  STICKERS,
  ZONES,
  xpForLevel,
} from '../shared/types';
import { getBlockPreviewUrl } from '../game/textures';
import { audioEngine } from '../game/audioEngine';

type DrawerTab = 'none' | 'chat' | 'group' | 'actions' | 'players' | 'zones' | 'music';

interface GameHudProps {
  server: ServerSummary;
  localPlayerId: string;
  adminId: string;
  players: PlayerState[];
  round: RoundState;
  music: MusicState;
  chat: ChatMessage[];
  whispers: WhisperMessage[];
  friends: string[];
  friendRequests: FriendRequest[];
  nearestPlayer: { id: string; name: string; dist: number } | null;
  whisperTarget: { id: string; name: string } | null;
  joinRequests: JoinRequest[];
  currentZoneId: number;
  hearts: number;
  lives: number;
  fallWarning: {
    text: string;
    livesLeft: number;
    mode?: 'warn' | 'waiting' | 'revived' | 'gameover';
  } | null;
  selectedBlock: BlockType;
  gifts: GiftItemDef[];
  equippedGiftId: string | null;
  santaToast: string | null;
  group: GroupState | null;
  voiceMessages: GroupVoiceMessage[];
  progress: PlayerProgress;
  swordEquipped: boolean;
  chestTimer: { secondsLeft: number; nextTier: 'normal' | 'mega' };
  levelUpModal: { level: number; rewards: GiftItemDef[] } | null;
  thirdPerson: boolean;
  muted: boolean;
  pointerLocked: boolean;
  onSelectBlock: (block: BlockType) => void;
  onEquipGift: (itemId: string | null) => void;
  onToggleSword: () => void;
  onDropChest: (tier: 'normal' | 'mega') => void;
  onDismissLevelUp: () => void;
  onCreateGroup: (name: string) => void;
  onJoinGroup: (code: string) => void;
  onLeaveGroup: () => void;
  onSetSquadMark: (targetPlayerId: string, mark: SquadMarkId) => void;
  onSendGroupVoice: (payload: { audioUrl?: string; soundId?: SoundPresetId; label?: string }) => void;
  onJoinMatchWithGroup: () => void;
  onlinePlayers: OnlinePlayerBrief[];
  duelScore: { scores: Record<string, number>; winnerName?: string; targetScore: number } | null;
  onTriggerEmote: (emote: EmoteId) => void;
  onInviteFriend: (target: { targetPlayerId?: string; targetUsername?: string }, kind: InviteKind, duelMode?: DuelMode) => void;
  onSetKing: (targetPlayerId: string) => void;
  onCreateCustomMatch: (kind: 'duel_1v1' | 'king_match', duelMode?: DuelMode) => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onThrowSnowball: () => void;
  onOpenCustomizer: () => void;
  onTeleportZone: (zoneId: number) => void;
  onLeaveServer: () => void;
  onRespondRequest: (requestId: string, accept: boolean) => void;
  onToggleLock: (locked: boolean) => void;
  onToggleChatLock: (chatLocked: boolean) => void;
  onToggleAutoAccept: (auto: boolean) => void;
  onSetMaxPlayers: (max: number) => void;
  onTransferAdmin: (targetPlayerId: string) => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onTriggerLetter: (letter?: string) => void;
  onTriggerChallenge: () => void;
  onOpenWhisper: (target: { id: string; name: string } | null) => void;
  onSendWhisper: (targetPlayerId: string, text: string) => void;
  onSendFriendRequest: (targetPlayerId: string) => void;
  onRespondFriendRequest: (requestId: string, fromPlayerId: string, accept: boolean) => void;
  onSendChat: (payload: {
    kind: 'text' | 'sticker' | 'gif';
    text?: string;
    stickerId?: string;
    gifPresetId?: string;
    gifUrl?: string;
    soundId?: SoundPresetId;
    soundUrl?: string;
  }) => void;
  onMusicControl: (payload: {
    playing?: boolean;
    trackId?: string;
    customUrl?: string | null;
    customName?: string | null;
    volume?: number;
  }) => void;
  onOpenFriendsCatalog?: () => void;
  onDrawerOpenChange: (open: boolean) => void;
}

async function uploadMediaFile(file: File): Promise<{ url: string; name: string }> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Faylni o'qib bo'lmadi."));
    reader.readAsDataURL(file);
  });

  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type,
        dataBase64,
      }),
    });
    if (res.status === 404 || !(res.headers.get('content-type') || '').includes('application/json')) {
      return { url: dataBase64, name: file.name };
    }
    if (res.ok) {
      const json = (await res.json()) as { url?: string; name?: string; error?: string };
      if (json.url) {
        return { url: json.url, name: json.name || file.name };
      }
    }
  } catch {
    // Fallback cleanly for Vercel/static hosting
  }

  if (file.size > 4 * 1024 * 1024) {
    throw new Error("Fayl hajmi 4MB dan oshmasligi kerak.");
  }
  return { url: dataBase64, name: file.name };
}

export function GameHud({
  server,
  localPlayerId,
  adminId,
  players,
  round,
  music,
  chat,
  whispers,
  friends,
  friendRequests,
  nearestPlayer,
  whisperTarget,
  joinRequests,
  currentZoneId,
  hearts,
  lives,
  fallWarning,
  selectedBlock,
  gifts,
  equippedGiftId,
  santaToast,
  group,
  voiceMessages,
  progress,
  swordEquipped,
  chestTimer,
  levelUpModal,
  thirdPerson,
  muted,
  pointerLocked,
  onSelectBlock,
  onEquipGift,
  onToggleSword,
  onDropChest,
  onDismissLevelUp,
  onCreateGroup,
  onJoinGroup,
  onLeaveGroup,
  onSetSquadMark,
  onSendGroupVoice,
  onJoinMatchWithGroup,
  onlinePlayers,
  duelScore,
  onTriggerEmote,
  onInviteFriend,
  onSetKing,
  onCreateCustomMatch,
  onToggleCamera,
  onToggleMute,
  onThrowSnowball,
  onOpenCustomizer,
  onTeleportZone,
  onLeaveServer,
  onRespondRequest,
  onToggleLock,
  onToggleChatLock,
  onToggleAutoAccept,
  onSetMaxPlayers,
  onTransferAdmin,
  onKickPlayer,
  onTriggerLetter,
  onTriggerChallenge,
  onOpenWhisper,
  onSendWhisper,
  onSendFriendRequest,
  onRespondFriendRequest,
  onSendChat,
  onMusicControl,
  onOpenFriendsCatalog,
  onDrawerOpenChange,
}: GameHudProps) {
  const [drawer, setDrawer] = useState<DrawerTab>('none');
  const [chatTab, setChatTab] = useState<'text' | 'stickers' | 'gif'>('text');
  const [playersTab, setPlayersTab] = useState<'online' | 'friends'>('online');
  const [chatInput, setChatInput] = useState('');
  const [whisperInput, setWhisperInput] = useState('');
  const [groupNameInput, setGroupNameInput] = useState('Qor Guruhi');
  const [groupCodeInput, setGroupCodeInput] = useState('');
  const [recording, setRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [friendSentIds, setFriendSentIds] = useState<string[]>([]);
  const [gifCaption, setGifCaption] = useState('');
  const [gifSoundId, setGifSoundId] = useState<SoundPresetId>('victory');
  const [customGifUrl, setCustomGifUrl] = useState<string | null>(null);
  const [customGifName, setCustomGifName] = useState<string | null>(null);
  const [customSoundUrl, setCustomSoundUrl] = useState<string | null>(null);
  const [customSoundName, setCustomSoundName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const isAdmin = localPlayerId === adminId;
  const isWinterFreeplay = (server.mode ?? 'winter_freeplay') === 'winter_freeplay';
  const xpNeeded = xpForLevel(progress.level);
  const xpPct = Math.min(100, Math.round((progress.xp / xpNeeded) * 100));
  const chestMins = String(Math.floor(chestTimer.secondsLeft / 60)).padStart(2, '0');
  const chestSecs = String(chestTimer.secondsLeft % 60).padStart(2, '0');
  const equippedGift = equippedGiftId ? gifts.find((g) => g.id === equippedGiftId) ?? null : null;
  const currentZone = ZONES.find((z) => z.id === currentZoneId) ?? ZONES[0];
  const localPlayer = players.find((p) => p.id === localPlayerId);

  const blockPreviews = useMemo(() => {
    const out: Record<string, string> = {};
    for (const b of HOTBAR_BLOCKS) {
      out[b] = getBlockPreviewUrl(b);
    }
    return out;
  }, []);

  useEffect(() => {
    onDrawerOpenChange(drawer !== 'none' || Boolean(whisperTarget) || Boolean(levelUpModal));
  }, [drawer, whisperTarget, levelUpModal, onDrawerOpenChange]);

  const toggleVoiceRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError("Mikrofon bu brauzerda qo'llab-quvvatlanmaydi.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 100) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            onSendGroupVoice({ audioUrl: reader.result, label: 'Ovozli xabar' });
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      window.setTimeout(() => {
        if (mediaRecorderRef.current === recorder && recorder.state === 'recording') {
          recorder.stop();
          setRecording(false);
        }
      }, 6500);
    } catch {
      setVoiceError("Mikrofon ruxsati berilmadi. Tezkor ovoz tugmalaridan foydalaning!");
    }
  };

  useEffect(() => {
    if (drawer === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chat, drawer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.replace('Digit', ''));
        if (n >= 1 && n <= HOTBAR_BLOCKS.length) {
          onSelectBlock(HOTBAR_BLOCKS[n - 1]);
        }
      } else if (e.code === 'KeyT' && drawer === 'none') {
        e.preventDefault();
        setDrawer('chat');
      } else if (e.code === 'KeyB' && drawer === 'none') {
        e.preventDefault();
        setDrawer('actions');
      } else if (e.code === 'Escape' && drawer !== 'none') {
        setDrawer('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer, onSelectBlock]);

  const toggleDrawer = (tab: DrawerTab) => {
    setDrawer((prev) => (prev === tab ? 'none' : tab));
    setUploadError(null);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat({ kind: 'text', text: chatInput.trim() });
    setChatInput('');
  };

  const handleGifFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const uploaded = await uploadMediaFile(file);
      setCustomGifUrl(uploaded.url);
      setCustomGifName(uploaded.name);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Yuklab bo\'lmadi.');
    } finally {
      setUploading(false);
    }
  };

  const handleSoundFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const uploaded = await uploadMediaFile(file);
      setCustomSoundUrl(uploaded.url);
      setCustomSoundName(uploaded.name);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Ovoz faylini yuklab bo\'lmadi.');
    } finally {
      setUploading(false);
    }
  };

  const handleMusicFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const uploaded = await uploadMediaFile(file);
      onMusicControl({
        customUrl: uploaded.url,
        customName: uploaded.name,
        playing: true,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Musiqa yuklab bo\'lmadi.');
    } finally {
      setUploading(false);
    }
  };

  const sendCustomGif = () => {
    if (!customGifUrl) return;
    onSendChat({
      kind: 'gif',
      text: gifCaption.trim() || undefined,
      gifUrl: customGifUrl,
      soundId: customSoundUrl ? 'none' : gifSoundId,
      soundUrl: customSoundUrl || undefined,
    });
    setGifCaption('');
    setCustomGifUrl(null);
    setCustomGifName(null);
    setCustomSoundUrl(null);
    setCustomSoundName(null);
    setDrawer('none');
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Authentic crisp Minecraft crosshair */}
      {drawer === 'none' && !thirdPerson && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-5 w-5 opacity-90">
            <div className="absolute left-1/2 top-0 h-5 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]" />
            <div className="absolute left-0 top-1/2 h-0.5 w-5 -translate-y-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]" />
          </div>
        </div>
      )}

      {/* TOP-LEFT: Compact Server / Zone / Hearts / Score */}
      <div className="pointer-events-auto fixed left-3 top-3 flex flex-col gap-1.5 max-w-[260px]">
        <div className="rounded-xl border border-white/15 bg-slate-950/82 px-3 py-2 text-xs text-slate-100 shadow-lg">
          <div className="flex items-center gap-2 font-bold text-white">
            {isAdmin && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
            <span className="truncate">{server.name}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-300">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: currentZone.accent }} />
            <span className="truncate">{currentZone.id + 1}. {currentZone.name}</span>
            <span className="text-slate-500">·</span>
            <span className="tabular-nums shrink-0">{players.length}/{server.maxPlayers >= 999 ? '∞' : server.maxPlayers}</span>
          </div>
          {/* Hearts row */}
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`h-3 w-3 ${idx < hearts ? 'fill-rose-500 text-rose-500' : 'fill-slate-700/70 text-slate-700'}`}
                />
              ))}
            </div>
            <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
              {localPlayer?.score ?? 0} b
            </span>
          </div>
          {/* 3-Lives elimination row */}
          <div className="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[11px]">
            <span className="text-slate-300 font-medium">Jonlar</span>
            <div className="flex items-center gap-1 tabular-nums">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`h-3.5 w-3.5 ${idx < lives ? 'fill-emerald-400 text-emerald-300' : 'fill-slate-800 text-slate-700'}`}
                />
              ))}
              <span className={`ml-1 font-bold ${lives === 1 ? 'text-rose-400' : lives === 2 ? 'text-amber-300' : 'text-emerald-300'}`}>
                {lives}/3
              </span>
            </div>
          </div>
          {/* Hard daily-play Level & XP bar */}
          <div className="mt-1.5 border-t border-white/10 pt-1.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] tabular-nums">
              <span className="flex items-center gap-1 font-bold text-amber-300">
                <Trophy className="h-3 w-3" />
                Lv.{progress.level}
              </span>
              <span className="text-slate-300">
                {progress.xp}/{xpNeeded} XP · {progress.streakDays} kun
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>
          {/* Next Santa Chest + Fireworks countdown */}
          <div className="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[10px] tabular-nums">
            <span className="flex items-center gap-1 font-semibold text-sky-300">
              <Gift className="h-3 w-3" />
              {chestTimer.nextTier === 'mega' ? 'MEGA Sandiq (10d)' : 'Sandiq (5d)'}
            </span>
            <span className="font-mono font-bold text-amber-300">{chestMins}:{chestSecs}</span>
          </div>
        </div>

        {/* Top-left Quick Friends Catalog button */}
        {onOpenFriendsCatalog && (
          <button
            type="button"
            onClick={onOpenFriendsCatalog}
            className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/40 bg-slate-950/88 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-slate-900 hover:border-sky-300 shadow-lg cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Do'stlar katalogi
            </span>
            {friendRequests.length > 0 ? (
              <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 leading-none">
                {friendRequests.length}
              </span>
            ) : (
              <span className="text-[10px] text-sky-300/80 tabular-nums">{friends.length}</span>
            )}
          </button>
        )}

        {/* Active Challenge Banner */}
        {round.challenge && (
          <div className="rounded-xl border border-amber-400/50 bg-slate-950/88 px-3 py-2 text-xs shadow-lg">
            <div className="flex items-center justify-between gap-2 font-bold text-amber-300">
              <span className="flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" />
                {round.challenge.title}
              </span>
              <span className="font-mono tabular-nums">{round.challengeSecondsLeft}s</span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-200">{round.challenge.description}</p>
            {round.challengeCompletedBy.includes(localPlayerId) && (
              <p className="mt-1 text-[11px] font-bold text-emerald-400">Bajarildi! +{round.challenge.reward} ball</p>
            )}
          </div>
        )}
      </div>

      {/* TOP-CENTER: Free-play winter banner OR letter purge countdown + Santa gift toast */}
      <div className="fixed left-1/2 top-4 -translate-x-1/2 text-center flex flex-col items-center gap-2">
        {!isWinterFreeplay && round.phase === 'countdown' && round.letter && (
          <div key={round.letter} className="animate-letter-slam flex flex-col items-center">
            <div className="font-pixel text-7xl sm:text-8xl font-bold leading-none text-white pixel-shadow">
              {round.letter}
            </div>
            <div className="font-pixel mt-1 text-xl sm:text-2xl font-bold text-amber-300 pixel-shadow-sm tabular-nums">
              Gone in {round.secondsRemaining}s
            </div>
            <div className="mt-1 rounded-lg bg-slate-950/78 px-3 py-1 text-[11px] font-medium text-slate-100 border border-white/15">
              Qoladiganlar: {LETTER_HINTS[round.letter] || `${round.letter}...`}
            </div>
          </div>
        )}

        {!isWinterFreeplay && round.phase === 'gone' && round.letter && (
          <div className="animate-letter-slam flex flex-col items-center">
            <div className="font-pixel text-5xl sm:text-6xl font-bold leading-none text-rose-400 pixel-shadow">
              Gone!
            </div>
            <div className="font-pixel mt-1.5 text-sm sm:text-base text-amber-200 pixel-shadow-sm tabular-nums">
              Faqat "{round.letter}" · {round.secondsRemaining}s dan keyin qaytadi
            </div>
          </div>
        )}

        {!isWinterFreeplay && round.phase === 'restored' && (
          <div className="animate-letter-slam rounded-xl border border-emerald-400/50 bg-slate-950/86 px-4 py-2 font-pixel text-lg text-emerald-300 pixel-shadow-sm">
            Barcha bloklar qaytdi!
          </div>
        )}

        {!isWinterFreeplay && round.phase === 'idle' && (
          <div className="rounded-lg border border-white/15 bg-slate-950/72 px-3 py-1 text-xs font-medium text-slate-200 tabular-nums">
            Keyingi harf: <strong className="text-amber-300">{round.nextRoundInSec}s</strong>
          </div>
        )}

        {isWinterFreeplay && (
          <div className="rounded-lg border border-sky-400/35 bg-slate-950/78 px-3.5 py-1 text-xs font-semibold text-sky-200 shadow">
            Erkin Qishki Rejim · Qor jangi &amp; Qor bobo sovg'alari
          </div>
        )}

        {santaToast && (
          <div className="animate-letter-slam rounded-xl border border-amber-400/70 bg-slate-950/92 px-4 py-2 text-xs sm:text-sm font-bold text-amber-200 shadow-2xl">
            {santaToast}
          </div>
        )}
      </div>

      {/* TOP-RIGHT: LIVE JOIN REQUEST APPROVALS & FRIEND REQUESTS */}
      {(isAdmin && joinRequests.length > 0) || friendRequests.length > 0 ? (
        <div className="pointer-events-auto fixed right-3 top-3 flex w-72 flex-col gap-2">
          {friendRequests.map((fr) => (
            <div
              key={fr.id}
              className="rounded-xl border border-emerald-400/60 bg-slate-950/92 p-3 shadow-xl"
            >
              <p className="text-xs font-bold text-white flex items-center gap-1.5">
                <UserPlus className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span><span className="text-emerald-300">{fr.fromUsername}</span> sizga do'stlik taklifini yubordi!</span>
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(fr.id, fr.fromPlayerId, true)}
                  className="rounded-lg bg-emerald-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  Ha (Do'st)
                </button>
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(fr.id, fr.fromPlayerId, false)}
                  className="rounded-lg bg-rose-600 py-1.5 text-xs font-bold text-white hover:bg-rose-500 transition-colors cursor-pointer"
                >
                  Yo'q
                </button>
              </div>
            </div>
          ))}
          {isAdmin && joinRequests.map((req) => (
            <div
              key={req.id}
              className="rounded-xl border border-sky-400/60 bg-slate-950/92 p-3 shadow-xl"
            >
              <p className="text-xs font-bold text-white">
                <span className="text-sky-300">{req.playerName}</span> mana shu serverga qo'shilmoqchi!
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Ruxsat berasizmi? ({players.length}/{server.maxPlayers >= 999 ? '∞' : server.maxPlayers})
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onRespondRequest(req.id, true)}
                  className="rounded-lg bg-emerald-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
                >
                  Ha (Qabul)
                </button>
                <button
                  type="button"
                  onClick={() => onRespondRequest(req.id, false)}
                  className="rounded-lg bg-rose-600 py-1.5 text-xs font-bold text-white hover:bg-rose-500 transition-colors"
                >
                  Yo'q (Rad)
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* PROXIMITY PROMPT: Show [M] only when standing right next to another player! */}
      {nearestPlayer && !whisperTarget && drawer === 'none' && (
        <div className="pointer-events-auto fixed bottom-36 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={() => onOpenWhisper({ id: nearestPlayer.id, name: nearestPlayer.name })}
            className="flex items-center gap-2 rounded-xl border border-sky-400/70 bg-slate-950/92 px-4 py-2 text-xs font-bold text-white shadow-xl hover:bg-slate-900 cursor-pointer"
          >
            <span className="rounded bg-sky-500 px-1.5 py-0.5 text-[11px] font-black text-slate-950">M</span>
            <span>{nearestPlayer.name} — Shaxsiy xabar / Do'stlik</span>
          </button>
        </div>
      )}

      {/* Center-screen Fall / Waiting-for-Revive / Revived Overlay */}
      {fallWarning && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[min(440px,92vw)] animate-letter-slam">
          <div
            className={`rounded-2xl border-2 px-6 py-5 text-center shadow-2xl ${
              fallWarning.mode === 'revived'
                ? 'border-emerald-400 bg-slate-950/95'
                : fallWarning.mode === 'waiting'
                ? 'border-sky-400 bg-slate-950/95'
                : fallWarning.livesLeft <= 0
                ? 'border-rose-400 bg-rose-950/95'
                : fallWarning.livesLeft === 1
                ? 'border-rose-400/90 bg-slate-950/95'
                : 'border-amber-400/90 bg-slate-950/95'
            }`}
          >
            <p
              className={`font-pixel text-2xl sm:text-3xl font-bold pixel-shadow-sm ${
                fallWarning.mode === 'revived'
                  ? 'text-emerald-300'
                  : fallWarning.mode === 'waiting'
                  ? 'text-sky-300'
                  : fallWarning.livesLeft <= 0
                  ? 'text-rose-300'
                  : fallWarning.livesLeft === 1
                  ? 'text-rose-400'
                  : 'text-amber-300'
              }`}
            >
              {fallWarning.mode === 'revived'
                ? 'Siz tirildingiz!'
                : fallWarning.mode === 'waiting'
                ? `Tushib ketdingiz! (${round.secondsRemaining}s)`
                : fallWarning.livesLeft <= 0
                ? "O'yin tugadi!"
                : `${fallWarning.livesLeft} ta jon qoldi!`}
            </p>
            <p className="mt-2 text-sm font-semibold text-white">
              {fallWarning.text}
            </p>
          </div>
        </div>
      )}

      {/* Subtle control hint when pointer not locked */}
      {drawer === 'none' && !pointerLocked && (
        <div className="fixed right-3 bottom-24 hidden sm:block rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1 text-[11px] text-slate-300">
          WASD yurish · Space sakrash · Q qor to'pi · X qilich · M yaqin o'yinchi · E qo'yish · F qulf · V kamera
        </div>
      )}

      {/* BOTTOM-CENTER: Collected Gift Weapons + 9-Slot Block Hotbar + Compact Single-Row Control Dock */}
      <div className="pointer-events-auto fixed bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[96vw]">
        {gifts.length > 0 && (
          <div className="flex items-center gap-1 rounded-xl border border-amber-400/40 bg-slate-950/88 px-2 py-1 shadow-lg overflow-x-auto max-w-full">
            <span className="text-[10px] font-bold text-amber-300 pr-1 whitespace-nowrap">Sovg'alar:</span>
            {gifts.map((item) => {
              const isEq = equippedGiftId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={`${item.name} — ${item.desc}`}
                  onClick={() => onEquipGift(isEq ? null : item.id)}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    isEq
                      ? 'border-amber-300 bg-amber-500/25 text-white'
                      : 'border-white/15 bg-slate-900 text-slate-200 hover:border-white/35'
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span className="hidden sm:inline">{item.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Authentic Minecraft-style Block Hotbar */}
        <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-slate-950/86 p-1.5 shadow-xl overflow-x-auto max-w-full">
          {HOTBAR_BLOCKS.map((block, idx) => {
            const active = selectedBlock === block;
            const meta = BLOCK_CATALOG[block];
            const matchesActiveLetter = !isWinterFreeplay && round.letter
              ? meta.keywords.includes(round.letter) || meta.label.toUpperCase().startsWith(round.letter)
              : false;
            return (
              <button
                key={block}
                type="button"
                onClick={() => onSelectBlock(block)}
                title={`${idx + 1}: ${meta.label} (${meta.uzLabel})`}
                className={`relative flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border-2 transition-transform ${
                  active
                    ? 'border-white bg-white/18 -translate-y-0.5'
                    : matchesActiveLetter
                    ? 'border-emerald-400 bg-emerald-500/20'
                    : 'border-white/10 bg-slate-900/90 hover:border-white/30'
                }`}
              >
                <img
                  src={blockPreviews[block]}
                  alt={meta.label}
                  className="h-7 w-7 rounded-sm"
                  style={{ imageRendering: 'pixelated' }}
                />
                <span className="absolute bottom-0.5 right-1 font-mono text-[9px] font-bold text-white/80">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        {/* Single Compact Action Dock */}
        <div className="flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/15 bg-slate-950/88 p-1 shadow-xl">
          <DockBtn
            active={Boolean(equippedGift)}
            onClick={onThrowSnowball}
            icon={Snowflake}
            label={equippedGift ? `${equippedGift.emoji} ${equippedGift.name} (Q)` : "Qor to'pi (Q)"}
          />
          <DockBtn
            active={swordEquipped}
            onClick={onToggleSword}
            icon={Swords}
            label="Qilich (X)"
          />
          <DockBtn
            active={drawer === 'actions'}
            onClick={() => toggleDrawer('actions')}
            icon={Smile}
            label="Harakatlar (B)"
          />
          <DockBtn
            active={drawer === 'group'}
            onClick={() => toggleDrawer('group')}
            icon={Shield}
            label={group ? `Guruh (${group.members.length})` : 'Guruh'}
          />
          <DockBtn active={drawer === 'chat'} onClick={() => toggleDrawer('chat')} icon={MessageSquare} label="Chat" />
          <DockBtn
            active={drawer === 'players'}
            onClick={() => toggleDrawer('players')}
            icon={Users}
            label={`O'yinchilar${joinRequests.length > 0 && isAdmin ? ` (${joinRequests.length})` : ''}`}
          />
          <DockBtn active={drawer === 'zones'} onClick={() => toggleDrawer('zones')} icon={MapPin} label="10 Zona" />
          <DockBtn active={drawer === 'music'} onClick={() => toggleDrawer('music')} icon={Music} label="Musiqa" />
          <DockBtn active={thirdPerson} onClick={onToggleCamera} icon={Eye} label={thirdPerson ? '3-shaxs' : '1-shaxs'} />
          <DockBtn active={false} onClick={onOpenCustomizer} icon={UserCog} label="Yuz/Kiyim" />
          <DockBtn active={muted} onClick={onToggleMute} icon={muted ? VolumeX : Volume2} label={muted ? "Ovoz o'chiq" : 'Hamma ovoz'} />
          <DockBtn active={false} onClick={onLeaveServer} icon={LogOut} label="Chiqish" danger />
        </div>
      </div>

      {/* 1v1 Live Duel Scoreboard */}
      {duelScore && (
        <div className="pointer-events-none fixed left-1/2 top-20 -translate-x-1/2 z-30">
          <div className="rounded-xl border border-rose-400/60 bg-slate-950/92 px-4 py-1.5 text-xs font-bold text-white shadow-xl flex items-center gap-3">
            <Swords className="h-3.5 w-3.5 text-rose-400" />
            {Object.entries(duelScore.scores).map(([name, sc]) => (
              <span key={name} className="tabular-nums">
                {name}: <strong className="text-amber-300">{sc}/{duelScore.targetScore}</strong>
              </span>
            ))}
            {duelScore.winnerName && (
              <span className="text-emerald-300 font-extrabold">🏆 {duelScore.winnerName}!</span>
            )}
          </div>
        </div>
      )}

      {/* 8 Animated 3D Character Actions (Emotes) Drawer */}
      {drawer === 'actions' && (
        <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 w-[min(420px,94vw)] rounded-2xl border border-amber-400/40 bg-slate-950/96 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
              <Smile className="h-4 w-4" />
              Harakatlar (B) — hamma ko'radi!
            </h3>
            <button type="button" onClick={() => setDrawer('none')} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {EMOTE_DEFS.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  onTriggerEmote(em.id);
                  setDrawer('none');
                }}
                className="flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-slate-900 p-2.5 text-xs font-bold text-white hover:border-amber-400 transition-colors cursor-pointer"
              >
                <span className="text-2xl leading-none">{em.emoji}</span>
                <span className="text-[11px]">{em.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* COLLAPSIBLE DRAWERS (Only shown when opened — keeps center 3D viewport unobstructed!) */}
      {drawer === 'chat' && (
        <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 w-[min(430px,94vw)] rounded-2xl border border-white/15 bg-slate-950/94 p-3.5 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2.5">
            <div className="flex items-center gap-1">
              {([
                { id: 'text', label: 'Chat' },
                { id: 'stickers', label: 'Stiker' },
                { id: 'gif', label: 'GIF + Ovoz' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setChatTab(t.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    chatTab === t.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onToggleChatLock(!server.chatLocked)}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    server.chatLocked
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-rose-600/90 text-white hover:bg-rose-500'
                  }`}
                >
                  {server.chatLocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                  {server.chatLocked ? 'Matnlarni ochish' : 'Matnlarni yopish'}
                </button>
              )}
              <button type="button" onClick={() => setDrawer('none')} className="p-1 text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {uploadError && (
            <p className="mb-2 rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-xs text-rose-200">{uploadError}</p>
          )}

          {chatTab === 'text' && (
            <div className="space-y-2">
              <div className="h-52 overflow-y-auto space-y-1.5 pr-1">
                {chat.map((m) => {
                  const st = m.stickerId ? STICKERS.find((s) => s.id === m.stickerId) : null;
                  const gp = m.gifPresetId ? PRESET_GIFS.find((g) => g.id === m.gifPresetId) : null;
                  return (
                    <div key={m.id} className="rounded-lg bg-slate-900/90 px-2.5 py-1.5 text-xs">
                      {m.kind === 'system' ? (
                        <span className="text-amber-300">{m.text}</span>
                      ) : (
                        <>
                          <span className="font-bold mr-1.5" style={{ color: m.senderColor || '#38bdf8' }}>
                            {m.senderName}:
                          </span>
                          {m.kind === 'text' && <span className="text-slate-100">{m.text}</span>}
                          {m.kind === 'sticker' && st && (
                            <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-white" style={{ backgroundColor: `${st.bg}44` }}>
                              <span>{st.emoji}</span>
                              <span>{st.label}</span>
                            </span>
                          )}
                          {m.kind === 'gif' && (
                            <span className="text-sky-300">
                              [GIF] {gp ? gp.title : (m.text || 'Maxsus GIF yuborildi')}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>
              <form onSubmit={handleSendText} className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  maxLength={240}
                  disabled={Boolean(server.chatLocked && !isAdmin)}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={server.chatLocked && !isAdmin ? "Chat yopilgan — hech kim yoza olmaydi" : "Xabar yozing..."}
                  className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={Boolean(server.chatLocked && !isAdmin)}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  Yuborish
                </button>
              </form>
            </div>
          )}

          {chatTab === 'stickers' && (
            <div className="grid grid-cols-4 gap-2 max-h-60 overflow-y-auto">
              {STICKERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSendChat({ kind: 'sticker', stickerId: s.id, soundId: s.soundId });
                    setDrawer('none');
                  }}
                  className="flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-slate-900 p-2.5 hover:border-white/30 transition-colors"
                >
                  <span className="text-3xl leading-none">{s.emoji}</span>
                  <span className="text-[11px] font-semibold text-slate-200">{s.label}</span>
                </button>
              ))}
            </div>
          )}

          {chatTab === 'gif' && (
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-300">GIF uchun ovoz tanlang</label>
                <select
                  value={gifSoundId}
                  onChange={(e) => setGifSoundId(e.target.value as SoundPresetId)}
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                >
                  {SOUND_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-300">Tayyor GIFlar (ekran o'rtasida chiqadi!)</p>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_GIFS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        onSendChat({
                          kind: 'gif',
                          gifPresetId: g.id,
                          text: gifCaption.trim() || g.title,
                          soundId: customSoundUrl ? 'none' : (gifSoundId || g.soundId),
                          soundUrl: customSoundUrl || undefined,
                        });
                        setDrawer('none');
                      }}
                      className="flex flex-col items-center gap-1 rounded-xl border border-white/15 p-2 text-center hover:border-white/40 transition-colors"
                      style={{ backgroundColor: `${g.accent}22` }}
                    >
                      <span className="text-2xl">{g.emoji}</span>
                      <span className="text-[10px] font-bold text-white leading-tight">{g.title}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/10 pt-2.5 space-y-2">
                <p className="text-[11px] font-semibold text-slate-200">O'zingizning GIF va Ovoz faylingizni yuklang</p>
                <input
                  type="text"
                  maxLength={80}
                  value={gifCaption}
                  onChange={(e) => setGifCaption(e.target.value)}
                  placeholder="GIF tagiga yozuv (ixtiyoriy)..."
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/25 bg-slate-900 px-2 py-2 text-[11px] text-slate-200 cursor-pointer hover:border-emerald-400">
                    <Upload className="h-3.5 w-3.5" />
                    <span className="truncate">{customGifName || 'GIF / Rasm'}</span>
                    <input type="file" accept="image/gif,image/png,image/jpeg,image/webp" onChange={handleGifFile} className="hidden" />
                  </label>
                  <label className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/25 bg-slate-900 px-2 py-2 text-[11px] text-slate-200 cursor-pointer hover:border-sky-400">
                    <Smile className="h-3.5 w-3.5" />
                    <span className="truncate">{customSoundName || 'Ovoz (mp3/wav)'}</span>
                    <input type="file" accept="audio/*" onChange={handleSoundFile} className="hidden" />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={!customGifUrl || uploading}
                  onClick={sendCustomGif}
                  className="w-full rounded-lg bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                >
                  {uploading ? 'Yuklanmoqda...' : "O'yin o'rtasiga yuborish!"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {drawer === 'group' && (
        <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 w-[min(460px,94vw)] rounded-2xl border border-sky-400/35 bg-slate-950/96 p-4 shadow-2xl space-y-3 max-h-[68vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-sky-400" />
                {group ? `${group.name} (Kod: ${group.code})` : "Guruh va 10 talik Match"}
              </h3>
              <p className="text-[11px] text-slate-400">
                Guruh ovozi va belgilari faqat shu guruh a'zolariga ko'rinadi va eshitiladi
              </p>
            </div>
            <button type="button" onClick={() => setDrawer('none')} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>

          {!group ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-slate-900 p-3 space-y-2">
                <p className="text-xs font-bold text-white">Yangi guruh ochish</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={24}
                    value={groupNameInput}
                    onChange={(e) => setGroupNameInput(e.target.value)}
                    placeholder="Guruh nomi..."
                    className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => onCreateGroup(groupNameInput.trim() || 'Qor Guruhi')}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    Ochish
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900 p-3 space-y-2">
                <p className="text-xs font-bold text-white">Kod bilan guruhga qo'shilish</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={groupCodeInput}
                    onChange={(e) => setGroupCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4 xonali kod..."
                    className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs font-mono tracking-widest text-white focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={groupCodeInput.length < 4}
                    onClick={() => {
                      onJoinGroup(groupCodeInput);
                      setGroupCodeInput('');
                    }}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40 cursor-pointer"
                  >
                    Kirish
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={onJoinMatchWithGroup}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-500 py-2.5 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
              >
                <Swords className="h-4 w-4" />
                {MATCH_MAX_PLAYERS} talik Matchga kirish
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onJoinMatchWithGroup}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 py-2 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
                >
                  <Swords className="h-3.5 w-3.5" />
                  Matchga kirish ({MATCH_MAX_PLAYERS})
                </button>
                <button
                  type="button"
                  onClick={onLeaveGroup}
                  className="rounded-xl border border-white/15 bg-slate-900 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  Guruhdan chiqish
                </button>
              </div>

              {/* Members & Squad Marks */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-300">
                  Guruh a'zolari ({group.members.length}/{MATCH_MAX_PLAYERS}) — Belgi tanlash:
                </p>
                {group.members.map((m) => {
                  const canMark = group.leaderId === localPlayerId || m.playerId === localPlayerId;
                  const markDef = SQUAD_MARKS.find((sm) => sm.id === m.mark) ?? SQUAD_MARKS[0];
                  return (
                    <div key={m.playerId} className="rounded-xl border border-white/10 bg-slate-900 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <span>{markDef.emoji}</span>
                          <span>{m.name}</span>
                          {m.isLeader && <Crown className="h-3 w-3 text-amber-400" />}
                        </span>
                        <span className="text-[10px] font-semibold" style={{ color: markDef.color }}>
                          {markDef.label}
                        </span>
                      </div>
                      {canMark && (
                        <div className="flex flex-wrap gap-1">
                          {SQUAD_MARKS.map((sm) => (
                            <button
                              key={sm.id}
                              type="button"
                              title={sm.label}
                              onClick={() => onSetSquadMark(m.playerId, sm.id)}
                              className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                m.mark === sm.id
                                  ? 'border-white bg-white/15 text-white'
                                  : 'border-white/10 bg-slate-950 text-slate-400 hover:text-white'
                              }`}
                            >
                              <span>{sm.emoji}</span>
                              <span className="hidden sm:inline">{sm.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Squad-only Voice & Quick Alert Signals */}
              <div className="rounded-xl border border-sky-400/25 bg-slate-900 p-3 space-y-2">
                <p className="text-xs font-bold text-sky-200 flex items-center gap-1.5">
                  <Mic className="h-3.5 w-3.5" />
                  Guruh ovozi (faqat guruhga eshitiladi!)
                </p>
                {voiceError && <p className="text-[11px] text-rose-300">{voiceError}</p>}
                <button
                  type="button"
                  onClick={toggleVoiceRecording}
                  className={`w-full flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                    recording
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                  }`}
                >
                  {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {recording ? "Yozishni to'xtatib yuborish" : "Ovoz yozib guruhga yuborish"}
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { label: 'Hujum!', soundId: 'airhorn' as SoundPresetId },
                    { label: 'Himoya!', soundId: 'boom' as SoundPresetId },
                    { label: 'Sandiq tushdi!', soundId: 'victory' as SoundPresetId },
                    { label: 'Yordam!', soundId: 'whoosh' as SoundPresetId },
                  ]).map((sig) => (
                    <button
                      key={sig.label}
                      type="button"
                      onClick={() => onSendGroupVoice({ soundId: sig.soundId, label: sig.label })}
                      className="rounded-lg border border-white/10 bg-slate-950 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
                    >
                      {sig.label}
                    </button>
                  ))}
                </div>
                {voiceMessages.length > 0 && (
                  <div className="max-h-24 overflow-y-auto space-y-1 pt-1 border-t border-white/10">
                    {voiceMessages.slice(-6).reverse().map((vm) => (
                      <div key={vm.id} className="flex items-center justify-between rounded-lg bg-slate-950 px-2.5 py-1 text-[11px]">
                        <span className="text-slate-200 truncate">
                          <strong className="text-sky-300">{vm.fromName}:</strong> {vm.label || 'Ovoz'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (vm.audioUrl) audioEngine.playCustomSoundUrl(vm.audioUrl);
                            else if (vm.soundId) audioEngine.playPresetSound(vm.soundId);
                          }}
                          className="ml-2 shrink-0 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/40 cursor-pointer"
                        >
                          Eshitish
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Drop Fireworks Gift Chest anytime */}
          <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5">
            <button
              type="button"
              onClick={() => onDropChest('normal')}
              className="flex items-center justify-center gap-1 rounded-lg bg-amber-500/90 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <Gift className="h-3.5 w-3.5" />
              Sandiq + Salyut
            </button>
            <button
              type="button"
              onClick={() => onDropChest('mega')}
              className="flex items-center justify-center gap-1 rounded-lg bg-fuchsia-500/90 py-1.5 text-[11px] font-bold text-white hover:bg-fuchsia-400 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              MEGA Sandiq
            </button>
          </div>
        </div>
      )}

      {drawer === 'players' && (
        <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 w-[min(440px,94vw)] rounded-2xl border border-white/15 bg-slate-950/94 p-4 shadow-2xl space-y-3 max-h-[65vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlayersTab('online')}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${playersTab === 'online' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}
              >
                O'yinchilar ({players.length}/{server.maxPlayers >= 999 ? '∞' : server.maxPlayers})
              </button>
              <button
                type="button"
                onClick={() => setPlayersTab('friends')}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${playersTab === 'friends' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}
              >
                Do'stlar ({friends.length})
              </button>
            </div>
            <button type="button" onClick={() => setDrawer('none')} className="p-1 text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          {playersTab === 'friends' ? (
            <div className="space-y-2">
              {friends.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Hali do'stlar yo'q. O'yinchining oldiga borib <strong>M</strong> tugmasini bosing va do'stlik taklifini yuboring!
                </p>
              ) : (
                friends.map((fname) => {
                  const onlineMatch = onlinePlayers.find((op) => op.name.toLowerCase() === fname.toLowerCase());
                  const inRoom = players.some((p) => p.name.toLowerCase() === fname.toLowerCase());
                  return (
                    <div key={fname} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-xs">
                      <span className="font-bold text-white flex items-center gap-2 min-w-0 truncate">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${inRoom || onlineMatch ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                        {fname}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onInviteFriend({ targetPlayerId: onlineMatch?.id, targetUsername: fname }, 'meet')}
                          className="flex items-center gap-1 rounded bg-emerald-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          <Phone className="h-3 w-3" />
                          Chaqirish
                        </button>
                        <button
                          type="button"
                          onClick={() => onInviteFriend({ targetPlayerId: onlineMatch?.id, targetUsername: fname }, 'duel_1v1', 'snowball')}
                          className="rounded bg-sky-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                        >
                          1v1
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <>
          {/* Admin controls */}
          {isAdmin && (
            <div className="space-y-2 rounded-xl border border-amber-400/25 bg-slate-900 p-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onToggleLock(!server.isLocked)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                    server.isLocked
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-rose-600 text-white hover:bg-rose-500'
                  }`}
                >
                  {server.isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {server.isLocked ? 'Serverni ochish' : 'Serverni yopish'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleChatLock(!server.chatLocked)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                    server.chatLocked
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-amber-600 text-white hover:bg-amber-500'
                  }`}
                >
                  {server.chatLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {server.chatLocked ? 'Matnlarni ochish' : 'Matnlarni yopish'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => onToggleAutoAccept(!server.autoAccept)}
                className="w-full rounded-lg border border-white/15 bg-slate-950 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
              >
                {server.autoAccept ? 'Avto-qabul: YOQIQ' : "So'rov rejimi: Ha/Yo'q"}
              </button>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-300 tabular-nums">
                  Maksimal o'yinchilar soni: <strong>{server.maxPlayers}</strong>
                </label>
                <input
                  type="range"
                  min={Math.max(2, players.length)}
                  max={20}
                  value={server.maxPlayers}
                  onChange={(e) => onSetMaxPlayers(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              {!isWinterFreeplay && (
                <>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onTriggerLetter()}
                      className="flex items-center justify-center gap-1 rounded-lg bg-amber-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Harf tashlash!
                    </button>
                    <button
                      type="button"
                      onClick={onTriggerChallenge}
                      className="flex items-center justify-center gap-1 rounded-lg bg-sky-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Yangi shart
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-1">
                    {ACTIVE_LETTERS.map((ltr) => (
                      <button
                        key={ltr}
                        type="button"
                        onClick={() => onTriggerLetter(ltr)}
                        className="font-pixel h-7 w-7 rounded bg-slate-950 border border-white/15 text-xs font-bold text-amber-300 hover:bg-amber-500 hover:text-slate-950"
                      >
                        {ltr}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onDropChest('normal')}
                  className="flex items-center justify-center gap-1 rounded-lg bg-amber-500/90 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Gift className="h-3.5 w-3.5" />
                  Sandiq + Salyut!
                </button>
                <button
                  type="button"
                  onClick={() => onDropChest('mega')}
                  className="flex items-center justify-center gap-1 rounded-lg bg-fuchsia-500/90 py-1.5 text-xs font-bold text-white hover:bg-fuchsia-400 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  MEGA Sandiq!
                </button>
              </div>
            </div>
          )}

          {/* Connected Players List */}
          <div className="space-y-1.5">
            {players.map((p) => {
              const pZone = ZONES.find((z) => z.id === p.zoneId) ?? ZONES[0];
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-white">
                      {p.id === adminId && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                      <span className="truncate">{p.name}</span>
                      {p.id === localPlayerId && <span className="text-[10px] text-emerald-400">(Siz)</span>}
                    </div>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {pZone.name} · {p.score} ball
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSetKing(p.id)}
                      className={`rounded px-2 py-1 text-[10px] font-bold border cursor-pointer ${
                        p.isKing
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-amber-500/15 text-amber-200 border-amber-400/30 hover:bg-amber-400 hover:text-slate-950'
                      }`}
                    >
                      👑 {p.isKing ? 'Qirol' : 'Qirol qil'}
                    </button>
                    {p.id !== localPlayerId && (() => {
                      const isFriend = friends.some((f) => f.toLowerCase() === p.name.toLowerCase());
                      if (!isFriend) {
                        return (
                          <button
                            type="button"
                            onClick={() => onSendFriendRequest(p.id)}
                            className="rounded bg-sky-500/20 px-2 py-1 text-[10px] font-semibold text-sky-300 border border-sky-400/30 hover:bg-sky-500 hover:text-slate-950 cursor-pointer"
                          >
                            + Do'st
                          </button>
                        );
                      }
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => onInviteFriend({ targetPlayerId: p.id, targetUsername: p.name }, 'meet')}
                            className="rounded bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500 hover:text-slate-950 cursor-pointer"
                          >
                            Chaqirish
                          </button>
                          <button
                            type="button"
                            onClick={() => onInviteFriend({ targetPlayerId: p.id, targetUsername: p.name }, 'duel_1v1', 'snowball')}
                            className="rounded bg-sky-500/20 px-2 py-1 text-[10px] font-semibold text-sky-300 border border-sky-400/30 hover:bg-sky-500 hover:text-slate-950 cursor-pointer"
                          >
                            1v1
                          </button>
                        </>
                      );
                    })()}
                    {isAdmin && p.id !== localPlayerId && (
                      <>
                        <button
                          type="button"
                          onClick={() => onTransferAdmin(p.id)}
                          className="rounded bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-300 border border-amber-400/30 hover:bg-amber-500 hover:text-slate-950"
                        >
                          Admin
                        </button>
                        <button
                          type="button"
                          onClick={() => onKickPlayer(p.id)}
                          className="rounded bg-rose-500/20 px-2 py-1 text-[10px] font-semibold text-rose-300 border border-rose-400/30 hover:bg-rose-500 hover:text-white"
                        >
                          ×
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => onCreateCustomMatch('duel_1v1', 'snowball')}
              className="rounded-lg bg-sky-500 py-1.5 text-[10px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
            >
              1v1 Qor To'pi
            </button>
            <button
              type="button"
              onClick={() => onCreateCustomMatch('duel_1v1', 'sword')}
              className="rounded-lg bg-rose-500 py-1.5 text-[10px] font-bold text-white hover:bg-rose-400 cursor-pointer"
            >
              1v1 Qilich
            </button>
            <button
              type="button"
              onClick={() => onCreateCustomMatch('king_match')}
              className="rounded-lg bg-amber-400 py-1.5 text-[10px] font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
            >
              👑 Qirol Match
            </button>
          </div>
            </>
          )}
        </div>
      )}

      {/* FOCUSED PROXIMITY PRIVATE WHISPER & FRIEND REQUEST MODAL (ONLY FOR THIS PLAYER!) */}
      {whisperTarget && (() => {
        const isAlreadyFriend = friends.some((f) => f.toLowerCase() === whisperTarget.name.toLowerCase());
        const reqSent = friendSentIds.includes(whisperTarget.id);
        const thread = whispers.filter(
          (w) =>
            (w.fromPlayerId === localPlayerId && w.toPlayerId === whisperTarget.id) ||
            (w.fromPlayerId === whisperTarget.id && w.toPlayerId === localPlayerId),
        );
        return (
          <div className="pointer-events-auto fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40 w-[min(390px,94vw)] rounded-2xl border border-sky-400/60 bg-slate-950/96 p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div>
                <p className="text-sm font-extrabold text-white">{whisperTarget.name}</p>
                <p className="text-[11px] text-sky-300">Shaxsiy xabar — faqat ikkingiz o'qiy olasiz!</p>
              </div>
              <button type="button" onClick={() => onOpenWhisper(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={isAlreadyFriend || reqSent}
              onClick={() => {
                onSendFriendRequest(whisperTarget.id);
                setFriendSentIds((prev) => [...prev, whisperTarget.id]);
              }}
              className={`w-full rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isAlreadyFriend
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 cursor-default'
                  : reqSent
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40 cursor-default'
                  : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
              }`}
            >
              {isAlreadyFriend ? (
                <><Check className="h-3.5 w-3.5" /> Do'stingiz</>
              ) : reqSent ? (
                <>Do'stlik taklifi yuborildi!</>
              ) : (
                <><UserPlus className="h-3.5 w-3.5" /> Do'st bo'lish taklifini yuborish</>
              )}
            </button>

            <div className="h-40 overflow-y-auto space-y-1.5 rounded-xl bg-slate-900/90 p-2.5">
              {thread.length === 0 ? (
                <p className="text-[11px] text-slate-400 text-center py-6">
                  Hozircha shaxsiy xabar yo'q. Birinchi bo'lib yozing!
                </p>
              ) : (
                thread.map((w) => {
                  const mine = w.fromPlayerId === localPlayerId;
                  return (
                    <div
                      key={w.id}
                      className={`rounded-lg px-2.5 py-1.5 text-xs ${
                        mine ? 'bg-sky-500/25 text-sky-100 ml-6' : 'bg-slate-800 text-slate-100 mr-6'
                      }`}
                    >
                      <span className="font-bold mr-1 text-[10px] opacity-80">{mine ? 'Siz:' : `${w.fromUsername}:`}</span>
                      <span>{w.text}</span>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!whisperInput.trim()) return;
                onSendWhisper(whisperTarget.id, whisperInput.trim());
                setWhisperInput('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                maxLength={240}
                value={whisperInput}
                onChange={(e) => setWhisperInput(e.target.value)}
                placeholder={`${whisperTarget.name}ga maxfiy xabar...`}
                className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        );
      })()}

      {drawer === 'zones' && (
        <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 w-[min(520px,94vw)] rounded-2xl border border-white/15 bg-slate-950/94 p-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3">
            <h3 className="text-sm font-bold text-white">10 ta Zona (Teleport)</h3>
            <button type="button" onClick={() => setDrawer('none')} className="p-1 text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {ZONES.map((z) => {
              const active = z.id === currentZoneId;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    onTeleportZone(z.id);
                    setDrawer('none');
                  }}
                  className={`rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20'
                      : 'border-white/10 bg-slate-900 hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                    <span>#{z.id + 1}</span>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: z.accent }} />
                  </div>
                  <p className="mt-1 text-xs font-bold text-white leading-tight">{z.name}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {drawer === 'music' && (
        <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 w-[min(410px,94vw)] rounded-2xl border border-white/15 bg-slate-950/94 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Music className="h-4 w-4 text-sky-400" />
              Server Musiqasi
            </h3>
            <button type="button" onClick={() => setDrawer('none')} className="p-1 text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          {!isAdmin && (
            <p className="text-xs text-slate-400">
              Musiqani faqat server egasi (Admin) boshqara oladi. Hozirgi: <strong className="text-white">{music.customName || PRESET_MUSIC_TRACKS.find((t) => t.id === music.trackId)?.label}</strong>
            </p>
          )}

          {uploadError && (
            <p className="rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-xs text-rose-200">{uploadError}</p>
          )}

          {isAdmin && (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onMusicControl({ playing: !music.playing })}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  {music.playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {music.playing ? "To'xtatish" : 'Ijro etish'}
                </button>
                <div className="flex-1 flex items-center gap-2 text-xs text-slate-300">
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(music.volume * 100)}
                    onChange={(e) => onMusicControl({ volume: Number(e.target.value) / 100 })}
                    className="w-full accent-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                {PRESET_MUSIC_TRACKS.map((t) => {
                  const active = !music.customUrl && music.trackId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onMusicControl({ trackId: t.id, customUrl: null, playing: true })}
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/20 text-white'
                          : 'border-white/10 bg-slate-900 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <p className="font-bold">{t.label}</p>
                        <p className="text-[11px] text-slate-400">{t.mood}</p>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">{t.bpm} BPM</span>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 bg-slate-900 px-3 py-2.5 text-xs text-slate-200 cursor-pointer hover:border-sky-400">
                <Upload className="h-4 w-4 text-sky-400" />
                <span>{uploading ? 'Yuklanmoqda...' : (music.customName || "Musiqa fayl yuklash (mp3/wav/ogg)")}</span>
                <input type="file" accept="audio/*" onChange={handleMusicFile} className="hidden" />
              </label>
            </>
          )}
        </div>
      )}

      {/* LEVEL-UP CELEBRATION MODAL: 10 Special Santa Rewards! */}
      {levelUpModal && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
          <div className="w-full max-w-lg rounded-2xl border-2 border-amber-400 bg-slate-900 p-6 shadow-2xl space-y-4 text-center animate-letter-slam">
            <div className="space-y-1">
              <p className="font-pixel text-2xl sm:text-3xl font-bold text-amber-300 pixel-shadow-sm">
                🎅 Qor boboning maxsus sovg'asi!
              </p>
              <p className="text-sm font-bold text-white">
                Tabriklaymiz! Siz <span className="text-emerald-300">{levelUpModal.level}-darajaga</span> ko'tarildingiz!
              </p>
              <p className="text-xs text-slate-300">
                Quyidagi 10 ta maxsus sovg'aning barchasi sumkangizga qo'shildi:
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {levelUpModal.rewards.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-amber-400/35 bg-slate-950 p-2 flex flex-col items-center gap-1"
                >
                  <span className="text-2xl leading-none">{item.emoji}</span>
                  <span className="text-[10px] font-bold text-white leading-tight">{item.name}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onDismissLevelUp}
              className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
            >
              Qabul qilish!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DockBtn({
  active,
  onClick,
  icon: Icon,
  label,
  danger,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof MessageSquare;
  label: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
        active
          ? 'bg-emerald-500 text-slate-950'
          : danger
          ? 'text-rose-300 hover:bg-rose-500/20'
          : 'text-slate-200 hover:bg-white/10'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
