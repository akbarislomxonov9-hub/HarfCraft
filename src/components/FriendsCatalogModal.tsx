import { useRef, useState } from 'react';
import { Camera, Check, Lock, Phone, Swords, Trash2, User, UserPlus, Users, X } from 'lucide-react';
import type { AuthUser, DuelMode, FriendRequest, InviteKind, OnlinePlayerBrief } from '../shared/types';

interface FriendsCatalogModalProps {
  authUser: AuthUser;
  friends: string[];
  friendRequests: FriendRequest[];
  onlinePlayers: OnlinePlayerBrief[];
  localPlayerId: string;
  onClose: () => void;
  onUploadPhoto: (photoUrl: string | null) => void;
  onSendFriendRequest: (target: { targetPlayerId?: string; targetUsername?: string }) => void;
  onRespondFriendRequest: (request: FriendRequest, accept: boolean) => void;
  onRemoveFriend: (friendUsername: string) => void;
  onInviteFriend: (target: { targetPlayerId?: string; targetUsername?: string }, kind: InviteKind, duelMode?: DuelMode) => void;
}

async function resizeImageToDataUrl(file: File, size = 128): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Rasmni ochib bo'lmadi."));
      el.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas ishlamadi.');

    // Center-crop square cover
    const minSide = Math.min(img.width, img.height);
    const sx = Math.max(0, (img.width - minSide) / 2);
    const sy = Math.max(0, (img.height - minSide) / 2);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function FriendsCatalogModal({
  authUser,
  friends,
  friendRequests,
  onlinePlayers,
  localPlayerId,
  onClose,
  onUploadPhoto,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriend,
  onInviteFriend,
}: FriendsCatalogModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [searchName, setSearchName] = useState('');
  const [sentNames, setSentNames] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Faqat rasm faylini tanlang (JPG, PNG, WEBP).');
      return;
    }
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 128);
      onUploadPhoto(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Rasmni yuklab bo'lmadi.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchName.trim().replace(/^@+/, '');
    if (cleaned.length < 2) return;
    if (cleaned.toLowerCase() === authUser.username.toLowerCase()) return;
    if (friends.some((f) => f.toLowerCase() === cleaned.toLowerCase())) {
      setSearchName('');
      return;
    }
    onSendFriendRequest({ targetUsername: cleaned });
    setSentNames((prev) => (prev.some((n) => n.toLowerCase() === cleaned.toLowerCase()) ? prev : [...prev, cleaned]));
    setSearchName('');
  };

  const nonFriendOnline = onlinePlayers.filter(
    (op) =>
      op.id !== localPlayerId &&
      op.name.toLowerCase() !== authUser.username.toLowerCase() &&
      !friends.some((f) => f.toLowerCase() === op.name.toLowerCase()),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border border-sky-400/35 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 bg-slate-950/70">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-sky-400" />
            <h2 className="text-base font-bold text-white">Do'stlar katalogi</h2>
            {friendRequests.length > 0 && (
              <span className="rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                {friendRequests.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Profile Photo Upload Card */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-slate-950/80 p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-sky-400/60 bg-slate-800 flex items-center justify-center">
                {authUser.photoUrl ? (
                  <img src={authUser.photoUrl} alt={authUser.username} className="h-full w-full object-cover" />
                ) : (
                  <User className="h-7 w-7 text-sky-300" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">@{authUser.username}</p>
                <p className="text-[11px] text-slate-400">Profil rasmini yuklang yoki o'zgartiring</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                {uploadingPhoto ? 'Yuklanmoqda...' : 'Rasm yuklash'}
              </button>
              {authUser.photoUrl && (
                <button
                  type="button"
                  onClick={() => onUploadPhoto(null)}
                  title="Rasmni o'chirish"
                  className="rounded-lg border border-rose-400/40 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500 hover:text-white cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {photoError && <p className="w-full text-[11px] text-rose-300">{photoError}</p>}
          </div>

          {/* Add Friend by Username */}
          <form onSubmit={handleAddSubmit} className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
              Username orqali do'st qo'shish
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                placeholder="Masalan: ali_snow"
                className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={searchName.trim().length < 2}
                className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                So'rov yuborish
              </button>
            </div>
          </form>

          {/* Pending Incoming Friend Requests */}
          {friendRequests.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-emerald-300">
                Kutilayotgan so'rovlar ({friendRequests.length})
              </p>
              <div className="space-y-2">
                {friendRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2.5 text-xs"
                  >
                    <span className="font-bold text-white truncate">
                      @{req.fromUsername} sizga do'stlik yubordi
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req, true)}
                        className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                      >
                        <Check className="h-3 w-3" />
                        Qabul qilish
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req, false)}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        Rad etish
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Accepted Friends List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-white">Do'stlarim ({friends.length})</p>
              <p className="text-[10px] text-slate-400">
                Chaqiruv faqat qabul qilinsa ishlaydi
              </p>
            </div>
            {friends.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-5 text-center text-xs text-slate-400">
                Hali do'stlar yo'q. Yuqorida username kiriting yoki onlayn o'yinchiga do'stlik so'rovi yuboring!
              </div>
            ) : (
              <div className="space-y-2">
                {friends.map((fname) => {
                  const onlineMatch = onlinePlayers.find((op) => op.name.toLowerCase() === fname.toLowerCase());
                  return (
                    <div
                      key={fname}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/85 px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-white/15 bg-slate-800 flex items-center justify-center">
                          {onlineMatch?.photoUrl ? (
                            <img src={onlineMatch.photoUrl} alt={fname} className="h-full w-full object-cover" />
                          ) : (
                            <User className="h-4 w-4 text-slate-300" />
                          )}
                          <span
                            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-slate-950 ${
                              onlineMatch ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-white">@{fname}</p>
                          <p className="text-[10px] text-slate-400">
                            {onlineMatch ? 'Onlayn' : 'Oflayn'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onInviteFriend({ targetPlayerId: onlineMatch?.id, targetUsername: fname }, 'meet')
                          }
                          className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          <Phone className="h-3 w-3" />
                          Chaqirish
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onInviteFriend({ targetPlayerId: onlineMatch?.id, targetUsername: fname }, 'duel_1v1', 'snowball')
                          }
                          className="flex items-center gap-1 rounded-lg bg-sky-500 px-2 py-1 text-[11px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                        >
                          <Swords className="h-3 w-3" />
                          1v1
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFriend(fname)}
                          title="Do'stlardan o'chirish"
                          className="rounded-lg border border-rose-400/40 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Online Non-Friends */}
          {nonFriendOnline.length > 0 && (
            <div className="space-y-2 border-t border-white/10 pt-4">
              <p className="text-xs font-bold text-slate-300">
                Onlayn o'yinchilar ({nonFriendOnline.length})
              </p>
              <div className="space-y-1.5">
                {nonFriendOnline.map((op) => {
                  const alreadySent = sentNames.some((n) => n.toLowerCase() === op.name.toLowerCase());
                  return (
                    <div
                      key={op.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full border border-white/15 bg-slate-800 flex items-center justify-center">
                          {op.photoUrl ? (
                            <img src={op.photoUrl} alt={op.name} className="h-full w-full object-cover" />
                          ) : (
                            <User className="h-3.5 w-3.5 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">@{op.name}</p>
                          <p className="flex items-center gap-1 text-[10px] text-slate-400">
                            <Lock className="h-2.5 w-2.5" />
                            Avval do'st bo'ling
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={alreadySent}
                        onClick={() => {
                          onSendFriendRequest({ targetPlayerId: op.id, targetUsername: op.name });
                          setSentNames((prev) => [...prev, op.name]);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          alreadySent
                            ? 'bg-slate-800 text-slate-400 cursor-default'
                            : 'bg-sky-500/20 text-sky-200 border border-sky-400/40 hover:bg-sky-500 hover:text-slate-950'
                        }`}
                      >
                        {alreadySent ? 'Yuborildi' : "Do'st bo'lish"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
