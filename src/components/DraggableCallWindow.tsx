import { useRef, useState } from 'react';
import {
  Mic,
  Minimize2,
  Maximize2,
  Move,
  Phone,
  PhoneOff,
  Send,
  Square,
  Swords,
  Crown,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ChatMessage, EmoteId, FriendInvite, GroupVoiceMessage, SoundPresetId } from '../shared/types';
import { EMOTE_DEFS } from '../shared/types';
import { audioEngine } from '../game/audioEngine';

interface DraggableCallWindowProps {
  incomingInvite: FriendInvite | null;
  activeCallPeer: { id: string; name: string; kind: 'meet' | 'duel_1v1' | 'king_match' } | null;
  localPlayerId: string;
  callMessages: ChatMessage[];
  callVoiceMessages: GroupVoiceMessage[];
  allMuted: boolean;
  onToggleMuteAll: () => void;
  onRespondInvite: (invite: FriendInvite, accept: boolean) => void;
  onSendCallVoice: (payload: { audioUrl?: string; soundId?: SoundPresetId; label?: string }) => void;
  onSendCallChat: (text: string) => void;
  onTriggerEmote: (emote: EmoteId) => void;
  onCloseCall: () => void;
}

export function DraggableCallWindow({
  incomingInvite,
  activeCallPeer,
  localPlayerId,
  callMessages,
  callVoiceMessages,
  allMuted,
  onToggleMuteAll,
  onRespondInvite,
  onSendCallVoice,
  onSendCallChat,
  onTriggerEmote,
  onCloseCall,
}: DraggableCallWindowProps) {
  const [pos, setPos] = useState<{ x: number; y: number }>({
    x: typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 360) : 24,
    y: 80,
  });
  const [minimized, setMinimized] = useState(false);
  const [tab, setTab] = useState<'talk' | 'chat' | 'actions'>('talk');
  const [chatText, setChatText] = useState('');
  const [recording, setRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  if (!incomingInvite && !activeCallPeer) return null;

  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const maxX = Math.max(12, window.innerWidth - 320);
    const maxY = Math.max(12, window.innerHeight - 120);
    setPos({
      x: Math.max(12, Math.min(maxX, dragRef.current.origX + dx)),
      y: Math.max(12, Math.min(maxY, dragRef.current.origY + dy)),
    });
  };

  const onDragEnd = () => {
    dragRef.current = null;
  };

  const toggleRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError("Bu brauzerda mikrofon qo'llab-quvvatlanmaydi.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 100) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            onSendCallVoice({ audioUrl: reader.result, label: 'Ovozli xabar' });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      window.setTimeout(() => {
        if (recorderRef.current === recorder && recorder.state === 'recording') {
          recorder.stop();
          setRecording(false);
        }
      }, 6500);
    } catch {
      setMicError("Mikrofon ruxsati berilmadi. Tezkor ovozdan foydalaning!");
    }
  };

  // Incoming Invite draggable floating window
  if (incomingInvite) {
    const isDuel = incomingInvite.kind === 'duel_1v1';
    const isKing = incomingInvite.kind === 'king_match';
    const duelLabel =
      incomingInvite.duelMode === 'sword'
        ? 'Qilich'
        : incomingInvite.duelMode === 'mixed'
        ? 'Aralash'
        : "Haqiqiy Qor To'pi";

    return (
      <div
        style={{ left: pos.x, top: pos.y }}
        className="pointer-events-auto fixed z-50 w-[min(340px,92vw)] rounded-2xl border-2 border-emerald-400 bg-slate-950/97 shadow-2xl overflow-hidden"
      >
        <div
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          className="flex items-center justify-between bg-emerald-500/20 px-3.5 py-2 border-b border-emerald-400/30 cursor-grab active:cursor-grabbing select-none"
        >
          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
            <Move className="h-3.5 w-3.5" />
            {isDuel ? '1v1 Jang taklifi' : isKing ? 'Qirol Match taklifi' : "Do'stingiz chaqirmoqda!"}
          </span>
          {isDuel ? (
            <Swords className="h-4 w-4 text-rose-400 animate-pulse" />
          ) : isKing ? (
            <Crown className="h-4 w-4 text-amber-400 animate-pulse" />
          ) : (
            <Phone className="h-4 w-4 text-emerald-400 animate-pulse" />
          )}
        </div>

        <div className="p-4 space-y-3 text-center">
          <p className="text-sm font-extrabold text-white">
            Do'stingiz <span className="text-emerald-300">{incomingInvite.fromName}</span> sizni chaqirmoqda!
          </p>
          <p className="text-xs text-slate-300">
            {isDuel
              ? `1 ga 1 jang (${duelLabel}). Qabul qilsangiz arenaga tushasiz!`
              : isKing
              ? "Maxsus Qirol Matchga qo'shilib, toj uchun kurashasiz!"
              : "Qabul qilsangiz birga ko'rishib, gaplashib va o'ynay olasiz!"}
          </p>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onRespondInvite(incomingInvite, true)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              <Phone className="h-3.5 w-3.5" />
              Qabul qilish
            </button>
            <button
              type="button"
              onClick={() => onRespondInvite(incomingInvite, false)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold text-white hover:bg-rose-500 transition-colors cursor-pointer"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              Rad etish
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active Friend Meeting / Call draggable window
  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      className="pointer-events-auto fixed z-40 w-[min(340px,92vw)] rounded-2xl border border-sky-400/55 bg-slate-950/96 shadow-2xl overflow-hidden"
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        className="flex items-center justify-between gap-2 bg-slate-900 px-3 py-2 border-b border-white/10 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Move className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span className="truncate text-xs font-bold text-white">
            {activeCallPeer!.name}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title={allMuted ? "Hamma ovozni yoqish" : "Hamma ovozni o'chirish"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMuteAll();
            }}
            className={`rounded-md p-1 transition-colors cursor-pointer ${
              allMuted ? 'bg-rose-500/25 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {allMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title={minimized ? 'Kengaytirish' : 'Kichraytirish'}
            onClick={(e) => {
              e.stopPropagation();
              setMinimized((m) => !m);
            }}
            className="rounded-md p-1 text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            {minimized ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title="Yopish"
            onClick={(e) => {
              e.stopPropagation();
              onCloseCall();
            }}
            className="rounded-md p-1 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3 space-y-2.5">
          {/* Quick Mute All Banner Button */}
          <button
            type="button"
            onClick={onToggleMuteAll}
            className={`w-full flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
              allMuted
                ? 'bg-rose-500/20 border border-rose-400/40 text-rose-200 hover:bg-rose-500/30'
                : 'bg-slate-900 border border-white/10 text-slate-200 hover:border-sky-400'
            }`}
          >
            {allMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {allMuted ? "Hamma ovoz o'chirilgan (Yoqish)" : "Hamma ovozni o'chirish"}
          </button>

          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-0.5 text-[11px] font-bold">
            {([
              { id: 'talk', label: 'Gaplashish' },
              { id: 'chat', label: 'Yozish' },
              { id: 'actions', label: 'Harakatlar' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-md py-1 transition-colors cursor-pointer ${
                  tab === t.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'talk' && (
            <div className="space-y-2">
              {micError && <p className="text-[11px] text-rose-300">{micError}</p>}
              <button
                type="button"
                onClick={toggleRecord}
                className={`w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                  recording
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {recording ? "To'xtatib yuborish" : "Ovozli gapirish"}
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { label: 'Salom!', soundId: 'pop' as SoundPresetId },
                  { label: 'Ketdik!', soundId: 'whoosh' as SoundPresetId },
                  { label: "Zo'r!", soundId: 'victory' as SoundPresetId },
                  { label: 'Keling!', soundId: 'airhorn' as SoundPresetId },
                ]).map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => onSendCallVoice({ soundId: s.soundId, label: s.label })}
                    className="rounded-lg border border-white/10 bg-slate-900 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {callVoiceMessages.length > 0 && (
                <div className="max-h-24 overflow-y-auto space-y-1 border-t border-white/10 pt-1.5">
                  {callVoiceMessages.slice(-5).reverse().map((vm) => (
                    <div key={vm.id} className="flex items-center justify-between rounded-lg bg-slate-900 px-2.5 py-1 text-[11px]">
                      <span className="truncate text-slate-200">
                        <strong className="text-sky-300">{vm.fromName}:</strong> {vm.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (allMuted) return;
                          if (vm.audioUrl) audioEngine.playCustomSoundUrl(vm.audioUrl);
                          else if (vm.soundId) audioEngine.playPresetSound(vm.soundId);
                        }}
                        className="ml-2 shrink-0 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200 cursor-pointer"
                      >
                        Eshitish
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'chat' && (
            <div className="space-y-2">
              <div className="h-36 overflow-y-auto space-y-1 rounded-xl bg-slate-900 p-2">
                {callMessages.length === 0 ? (
                  <p className="text-center text-[11px] text-slate-400 py-8">Hozircha xabar yo'q. Yozing!</p>
                ) : (
                  callMessages.map((m) => {
                    const mine = m.senderId === localPlayerId;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-lg px-2 py-1 text-xs ${
                          mine ? 'bg-sky-500/25 text-sky-100 ml-5' : 'bg-slate-800 text-slate-100 mr-5'
                        }`}
                      >
                        <span className="font-bold text-[10px] opacity-80 mr-1">{mine ? 'Siz:' : `${m.senderName}:`}</span>
                        <span>{m.text}</span>
                      </div>
                    );
                  })
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  onSendCallChat(chatText.trim());
                  setChatText('');
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  maxLength={240}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Xabar yozing..."
                  className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          )}

          {tab === 'actions' && (
            <div className="grid grid-cols-2 gap-1.5">
              {EMOTE_DEFS.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => onTriggerEmote(em.id)}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white hover:border-amber-400 cursor-pointer"
                >
                  <span className="text-base">{em.emoji}</span>
                  <span className="truncate">{em.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
