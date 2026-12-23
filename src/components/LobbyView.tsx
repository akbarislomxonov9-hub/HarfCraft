import { useState } from 'react';
import { Crown, Lock, LogOut, Phone, Plus, Swords, Trophy, Unlock, User, UserCog, UserPlus, Users, X } from 'lucide-react';
import type { AuthUser, AvatarConfig, DuelMode, InviteKind, OnlinePlayerBrief, PlayerProgress, ServerMode, ServerSummary } from '../shared/types';
import { MATCH_MAX_PLAYERS, ZONES, xpForLevel } from '../shared/types';
import { AvatarPreview3D } from './AvatarPreview3D';

interface LobbyViewProps {
  connected: boolean;
  authUser: AuthUser;
  servers: ServerSummary[];
  onlinePlayers: OnlinePlayerBrief[];
  localPlayerId: string;
  friends: string[];
  friendRequestCount: number;
  avatar: AvatarConfig;
  progress: PlayerProgress;
  pendingRequest: { serverId: string; serverName: string; requestId: string } | null;
  notice: string | null;
  onLogout: () => void;
  onOpenCustomizer: () => void;
  onOpenFriendsCatalog: () => void;
  onSendFriendRequest: (target: { targetPlayerId?: string; targetUsername?: string }) => void;
  onJoinMatch: () => void;
  onCreateCustomMatch: (kind: 'duel_1v1' | 'king_match', duelMode?: DuelMode) => void;
  onInviteFriend: (target: { targetPlayerId?: string; targetUsername?: string }, kind: InviteKind, duelMode?: DuelMode) => void;
  onCreateServer: (payload: {
    name: string;
    maxPlayers: number;
    isLocked: boolean;
    autoAccept: boolean;
    startZoneId: number;
    mode: ServerMode;
  }) => void;
  onRequestJoin: (serverId: string) => void;
  onCancelRequest: (serverId: string) => void;
  onClearNotice: () => void;
}

export function LobbyView({
  connected,
  authUser,
  servers,
  onlinePlayers,
  localPlayerId,
  friends,
  friendRequestCount,
  avatar,
  progress,
  pendingRequest,
  notice,
  onLogout,
  onOpenCustomizer,
  onOpenFriendsCatalog,
  onSendFriendRequest,
  onJoinMatch,
  onCreateCustomMatch,
  onInviteFriend,
  onCreateServer,
  onRequestJoin,
  onCancelRequest,
  onClearNotice,
}: LobbyViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [serverName, setServerName] = useState(`${authUser.username} serveri`);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [isUnlimited, setIsUnlimited] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [autoAccept, setAutoAccept] = useState(true);
  const [startZoneId, setStartZoneId] = useState(0);
  const [mode, setMode] = useState<ServerMode>('winter_freeplay');

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverName.trim()) return;
    onCreateServer({
      name: serverName.trim(),
      maxPlayers: isUnlimited ? 9999 : maxPlayers,
      isLocked,
      autoAccept,
      startZoneId,
      mode,
    });
    setShowCreate(false);
  };

  return (
    <div className="min-h-full w-full overflow-y-auto bg-gradient-to-b from-[#0b1322] via-[#101c31] to-[#0b1120] text-slate-100">
      {/* Clean 3-zone header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5 border-b border-white/10">
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-pixel text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            HarfCraft
          </span>
          <button
            type="button"
            onClick={onOpenFriendsCatalog}
            className="flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 hover:border-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5 text-sky-300" />
            <span>Do'stlar katalogi</span>
            {friendRequestCount > 0 ? (
              <span className="ml-0.5 rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 leading-none">
                {friendRequestCount}
              </span>
            ) : friends.length > 0 ? (
              <span className="text-[11px] text-sky-300/80 tabular-nums">({friends.length})</span>
            ) : null}
          </button>
        </div>
        <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
          <a href="#servers" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Serverlar</a>
          <a href="#zones" className="hover:text-white transition-colors whitespace-nowrap shrink-0">10 ta Zona</a>
          <button type="button" onClick={onOpenCustomizer} className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Personaj
          </button>
        </nav>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenFriendsCatalog}
            title="Profil va do'stlar"
            className="hidden sm:flex items-center gap-2 rounded-lg border border-sky-400/25 bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:border-sky-400/50 transition-colors cursor-pointer"
          >
            <div className="h-6 w-6 overflow-hidden rounded-full border border-sky-400/40 bg-slate-800 flex items-center justify-center shrink-0">
              {authUser.photoUrl ? (
                <img src={authUser.photoUrl} alt={authUser.username} className="h-full w-full object-cover" />
              ) : (
                <User className="h-3.5 w-3.5 text-sky-400" />
              )}
            </div>
            <span>@{authUser.username}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            title="Chiqish"
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Chiqish</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            disabled={!connected}
            className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Server yaratish
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8 space-y-10">
        {notice && (
          <div className="flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/12 px-4 py-3 text-sm text-amber-200">
            <span>{notice}</span>
            <button type="button" onClick={onClearNotice} className="p-1 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {pendingRequest && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-sky-400/40 bg-sky-500/15 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-white">
                "{pendingRequest.serverName}" serveriga qo'shilish so'rovi yuborildi!
              </p>
              <p className="text-xs text-sky-200/80 mt-0.5">
                Server admini ({avatar.name} uchun) "Ha" yoki "Yo'q" bosishini kutyapsiz...
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCancelRequest(pendingRequest.serverId)}
              className="rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              Bekor qilish
            </button>
          </div>
        )}

        {/* Hero split: Rules + Live 3D Character Card */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-8 flex flex-col justify-center space-y-5">
            <h1 className="font-pixel text-3xl sm:text-5xl leading-tight text-white [text-wrap:balance]">
              Harf tushadi — 10 soniyada yo'qoladi!
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-slate-300">
              Do'stlaringiz bilan server yarating yoki mavjudiga qo'shilish so'rovini yuboring.
              Har 60 soniyada ekranda tasodifiy harf chiqadi (<strong className="text-amber-300">C, L, B, V, O, G, R...</strong>).
              10 soniyadan keyin shu harfga mos kelmaydigan hamma blok yo'qoladi va yana 10 soniyadan keyin qaytib keladi!
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onJoinMatch}
                disabled={!connected}
                className="flex items-center gap-2 rounded-lg bg-rose-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Swords className="h-4 w-4" />
                {MATCH_MAX_PLAYERS} talik Match
              </button>
              <button
                type="button"
                onClick={() => onCreateCustomMatch('duel_1v1', 'snowball')}
                disabled={!connected}
                className="flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Swords className="h-4 w-4" />
                1v1 Qor To'pi
              </button>
              <button
                type="button"
                onClick={() => onCreateCustomMatch('king_match')}
                disabled={!connected}
                className="flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Crown className="h-4 w-4" />
                Qirol Match
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                disabled={!connected}
                className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Yangi server
              </button>
              <button
                type="button"
                onClick={onOpenCustomizer}
                className="flex items-center gap-2 rounded-lg border border-white/15 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:border-white/30 transition-colors cursor-pointer"
              >
                <UserCog className="h-4 w-4" />
                Personaj
              </button>
            </div>
            {/* Online Friends & Players Invite Strip */}
            {onlinePlayers.filter((op) => op.id !== localPlayerId).length > 0 && (
              <div className="rounded-xl border border-emerald-400/25 bg-slate-900/90 p-3 space-y-2">
                <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  Onlayn do'stlar va o'yinchilar — chaqirish:
                </p>
                <div className="flex flex-wrap gap-2">
                  {onlinePlayers
                    .filter((op) => op.id !== localPlayerId)
                    .map((op) => {
                      const isFriend = friends.some((f) => f.toLowerCase() === op.name.toLowerCase());
                      return (
                        <div key={op.id} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          <span className="font-bold text-white">{op.name}</span>
                          {isFriend ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onInviteFriend({ targetPlayerId: op.id, targetUsername: op.name }, 'meet')}
                                className="ml-1 rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                              >
                                Chaqirish
                              </button>
                              <button
                                type="button"
                                onClick={() => onInviteFriend({ targetPlayerId: op.id, targetUsername: op.name }, 'duel_1v1', 'snowball')}
                                className="rounded bg-sky-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                              >
                                1v1
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSendFriendRequest({ targetPlayerId: op.id, targetUsername: op.name })}
                              className="ml-1 flex items-center gap-1 rounded bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500 hover:text-slate-950 cursor-pointer"
                            >
                              <UserPlus className="h-3 w-3" />
                              Do'st bo'lish
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
            {/* Hard daily-play Level & XP progression bar */}
            {(() => {
              const needed = xpForLevel(progress.level);
              const pct = Math.min(100, Math.round((progress.xp / needed) * 100));
              return (
                <div className="max-w-md rounded-xl border border-amber-400/30 bg-slate-900/90 px-4 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-amber-300">
                      <Trophy className="h-3.5 w-3.5" />
                      Daraja {progress.level}
                    </span>
                    <span className="text-slate-300 tabular-nums">
                      {progress.xp} / {needed} XP · {progress.streakDays} kun ketma-ket
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Har kuni o'ynab darajangizni oshiring — yangi darajada Qor bobo 10 ta maxsus sovg'a beradi!
                  </p>
                </div>
              );
            })()}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 pt-1">
              <span>10 ta turli zona</span>
              <span aria-hidden="true">·</span>
              <span>Salyutli sandiqlar (5 / 10 daq)</span>
              <span aria-hidden="true">·</span>
              <span>Guruh ovozi va belgilar</span>
              <span aria-hidden="true">·</span>
              <span>Qilich (X) va Match</span>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-slate-900/90 p-4 flex flex-col gap-3">
            <AvatarPreview3D config={avatar} height={240} />
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{avatar.name || 'Oyinchi'}</p>
                <p className="text-xs text-slate-400">
                  {avatar.gender === 'female' ? 'Ayol' : 'Erkak'} · {avatar.faceShape} yuz · {avatar.shirtStyle}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCustomizer}
                className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors"
              >
                O'zgartirish
              </button>
            </div>
          </div>
        </section>

        {/* Live Servers List */}
        <section id="servers" className="space-y-4">
          <div className="flex items-end justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-xl font-bold text-white">Faol Serverlar</h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {connected ? `${servers.length} ta server mavjud` : 'Serverga ulanilmoqda...'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {servers.map((srv) => {
              const zone = ZONES.find((z) => z.id === srv.startZoneId) ?? ZONES[0];
              const isFull = srv.playerCount >= srv.maxPlayers;
              const isPendingThis = pendingRequest?.serverId === srv.id;

              return (
                <div
                  key={srv.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-slate-900 p-4 hover:border-white/25 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-white leading-snug">{srv.name}</h3>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {srv.isMatch && (
                          <span className="rounded bg-rose-500/20 border border-rose-400/40 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                            Match ({MATCH_MAX_PLAYERS})
                          </span>
                        )}
                        {srv.isLocked ? (
                          <Lock className="h-4 w-4 text-rose-400" />
                        ) : (
                          <Unlock className="h-4 w-4 text-emerald-400" />
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span>Admin: {srv.hostName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{zone.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className={srv.isMatch ? 'text-rose-300 font-semibold' : srv.mode === 'letter_game' ? 'text-amber-300 font-semibold' : 'text-sky-300 font-semibold'}>
                        {srv.isMatch ? 'Guruh Match (10)' : srv.mode === 'letter_game' ? 'Harf Poygasi' : "Vaqt yo'q · Erkin"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-300 tabular-nums">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {srv.maxPlayers >= 999
                          ? `${srv.playerCount} / ∞ (Cheksiz)`
                          : `${srv.playerCount} / ${srv.maxPlayers} o'yinchi`}
                      </span>
                      <span className={srv.isLocked ? 'text-rose-300' : 'text-emerald-300'}>
                        {srv.isLocked ? 'Yopiq (Blok)' : srv.autoAccept ? 'Ochiq' : "So'rov bilan"}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={srv.isLocked || isFull || Boolean(pendingRequest)}
                    onClick={() => onRequestJoin(srv.id)}
                    className={`w-full rounded-lg py-2 text-sm font-bold transition-colors ${
                      isPendingThis
                        ? 'bg-sky-500/30 text-sky-200 border border-sky-400/40'
                        : srv.isLocked || isFull
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    {isPendingThis
                      ? 'Javob kutilmoqda...'
                      : srv.isLocked
                      ? 'Server yopilgan'
                      : isFull
                      ? "To'lib qolgan"
                      : srv.autoAccept
                      ? "O'yinga kirish"
                      : "Qo'shilish so'rovi"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 10 Zones Showcase */}
        <section id="zones" className="space-y-4 pb-8">
          <div className="border-b border-white/10 pb-3">
            <h2 className="text-xl font-bold text-white">10 ta Turli Zona</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              O'yin ichida ko'priklardan piyoda o'ting yoki bir bosish bilan istalgan zonaga teleport qiling
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {ZONES.map((zone) => (
              <div
                key={zone.id}
                className="rounded-xl border border-white/10 bg-slate-900/90 p-3 space-y-1"
              >
                <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                  <span>Zona {zone.id + 1}</span>
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: zone.accent }}
                  />
                </div>
                <h3 className="text-sm font-bold text-white">{zone.name}</h3>
                <p className="text-[11px] leading-snug text-slate-400">{zone.description}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Create Server Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md rounded-2xl border border-white/12 bg-slate-900 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-lg font-bold text-white">Yangi Server Yaratish</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Server nomi</label>
              <input
                type="text"
                required
                maxLength={32}
                value={serverName}
                onChange={(e) => setServerName(e.target.value)}
                placeholder="Masalan: Akalar Arena"
                className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 tabular-nums">
                  Maks. o'yinchilar ({isUnlimited ? 'Cheksiz' : maxPlayers})
                </label>
                <input
                  type="range"
                  min={2}
                  max={50}
                  disabled={isUnlimited}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full accent-emerald-500 mt-2 disabled:opacity-40"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Boshlang'ich zona</label>
                <select
                  value={startZoneId}
                  onChange={(e) => setStartZoneId(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                >
                  {ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.id + 1}. {z.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Server rejimi</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('winter_freeplay')}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                    mode === 'winter_freeplay'
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-white/10 bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  Erkin Qor Jangi (Vaqt yo'q)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('letter_game')}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                    mode === 'letter_game'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  Harf Poygasi (60s)
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between rounded-lg border border-sky-400/25 bg-slate-950 px-3 py-2.5 cursor-pointer">
                <div>
                  <span className="block text-xs font-semibold text-sky-200">Cheksiz odam (Ochiq server)</span>
                  <span className="block text-[11px] text-slate-400">Hamma cheklovsiz kira va chiqa oladi</span>
                </div>
                <input
                  type="checkbox"
                  checked={isUnlimited}
                  onChange={(e) => setIsUnlimited(e.target.checked)}
                  className="h-4 w-4 accent-sky-400"
                />
              </label>

              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 cursor-pointer">
                <div>
                  <span className="block text-xs font-semibold text-white">Serverni yopish (bloklash)</span>
                  <span className="block text-[11px] text-slate-400">Yoqilsa hech kim qo'shila olmaydi</span>
                </div>
                <input
                  type="checkbox"
                  checked={isLocked}
                  onChange={(e) => setIsLocked(e.target.checked)}
                  className="h-4 w-4 accent-rose-500"
                />
              </label>

              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 cursor-pointer">
                <div>
                  <span className="block text-xs font-semibold text-white">Avto-qabul (so'rovsiz kirish)</span>
                  <span className="block text-[11px] text-slate-400">O'chiq bo'lsa sizdan Ha / Yo'q so'raydi</span>
                </div>
                <input
                  type="checkbox"
                  checked={autoAccept}
                  onChange={(e) => setAutoAccept(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:bg-white/10"
              >
                Bekor
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                Yaratish va kirish
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
