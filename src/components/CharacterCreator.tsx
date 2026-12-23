import { Check, X } from 'lucide-react';
import type {
  AvatarConfig,
  EyebrowStyleType,
  FaceShapeType,
  HairStyleType,
  ShirtStyleType,
  SmileStyleType,
} from '../shared/types';
import { AvatarPreview3D } from './AvatarPreview3D';

interface CharacterCreatorProps {
  avatar: AvatarConfig;
  onChange: (next: AvatarConfig) => void;
  onSave: () => void;
  onClose?: () => void;
}

const SKIN_PRESETS = ['#ffdfC4', '#f1c29b', '#e0ac69', '#c68642', '#9c6234', '#6b4226', '#4a2c18', '#f5cba7'];
const EYE_PRESETS = ['#2563eb', '#16a34a', '#5c3a21', '#0f172a', '#d97706', '#7c3aed', '#64748b', '#0ea5e9'];
const HAIR_PRESETS = ['#1f1612', '#4a2f1d', '#8c5327', '#d4a359', '#991b1b', '#e2e8f0', '#db2777', '#2563eb'];
const CLOTH_PRESETS = ['#2563eb', '#10b981', '#ef4444', '#f59e0b', '#8b5cf6', '#ec4899', '#1e293b', '#f8fafc', '#0ea5e9', '#14b8a6'];

const FACE_SHAPES: Array<{ id: FaceShapeType; label: string }> = [
  { id: 'oval', label: 'Oval' },
  { id: 'round', label: 'Dumaloq' },
  { id: 'square', label: 'Kvadrat' },
  { id: 'sharp', label: "O'tkir" },
];

const BROWS: Array<{ id: EyebrowStyleType; label: string }> = [
  { id: 'soft', label: 'Tabiiy' },
  { id: 'thick', label: 'Qalin' },
  { id: 'arched', label: 'Yoy' },
];

const SMILES: Array<{ id: SmileStyleType; label: string }> = [
  { id: 'happy', label: 'Xursand' },
  { id: 'cool', label: 'Cool' },
  { id: 'wink', label: "Ko'z qisish" },
  { id: 'neutral', label: 'Jiddiy' },
];

const HAIR_STYLES: Array<{ id: HairStyleType; label: string }> = [
  { id: 'short', label: 'Qisqa' },
  { id: 'long', label: 'Uzun' },
  { id: 'curly', label: 'Jingalak' },
  { id: 'ponytail', label: 'Dumli' },
  { id: 'spiky', label: 'Tikka' },
  { id: 'cap', label: 'Kepka' },
];

const SHIRT_STYLES: Array<{ id: ShirtStyleType; label: string }> = [
  { id: 'hoodie', label: 'Xudi' },
  { id: 'tshirt', label: 'Futbolka' },
  { id: 'jacket', label: 'Kurtka' },
  { id: 'flannel', label: 'Katak' },
  { id: 'tank', label: 'Mayka' },
  { id: 'suit', label: 'Kostyum' },
];

function ColorRow({
  label,
  value,
  presets,
  onPick,
}: {
  label: string;
  value: string;
  presets: string[];
  onPick: (hex: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-300">{label}</span>
        <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
          <span>Boshqa rang</span>
          <input
            type="color"
            value={value}
            onChange={(e) => onPick(e.target.value)}
            className="h-5 w-7 cursor-pointer rounded border border-white/20 bg-transparent"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onPick(hex)}
            className={`h-7 w-7 rounded-md border transition-transform hover:scale-110 ${
              value.toLowerCase() === hex.toLowerCase() ? 'border-white ring-2 ring-emerald-400 scale-105' : 'border-white/15'
            }`}
            style={{ backgroundColor: hex }}
            aria-label={`${label} ${hex}`}
          />
        ))}
      </div>
    </div>
  );
}

export function CharacterCreator({ avatar, onChange, onSave, onClose }: CharacterCreatorProps) {
  const patch = <K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]) => {
    onChange({ ...avatar, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-white/12 bg-slate-900 p-5 shadow-2xl my-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Personaj va Yuz Sozlash</h2>
            <p className="text-xs text-slate-400 mt-0.5">Yuz tuzilishi, teri, ko'z rangi, soch va kiyimni xohlaganingizcha tanlang</p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Yopish"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left: Live 3D Avatar Preview */}
          <div className="md:col-span-4 space-y-3">
            <AvatarPreview3D config={avatar} height={330} />
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">O'yinchi ismi</label>
              <input
                type="text"
                maxLength={20}
                value={avatar.name}
                onChange={(e) => patch('name', e.target.value)}
                placeholder="Ismingizni yozing..."
                className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'male', label: 'Erkak' },
                { id: 'female', label: 'Ayol' },
              ] as const).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => patch('gender', g.id)}
                  className={`rounded-lg py-2 text-sm font-semibold border transition-colors ${
                    avatar.gender === g.id
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Face, Hair & Outfit Controls */}
          <div className="md:col-span-8 max-h-[65vh] overflow-y-auto pr-1 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Face shape */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Yuz tuzilishi</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {FACE_SHAPES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => patch('faceShape', f.id)}
                      className={`rounded-lg py-1.5 text-xs font-medium border transition-colors ${
                        avatar.faceShape === f.id
                          ? 'bg-white text-slate-950 border-white'
                          : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Eyebrow & Blush */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Qosh va ifoda</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {BROWS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => patch('eyebrowStyle', b.id)}
                      className={`rounded-lg py-1.5 text-xs font-medium border transition-colors ${
                        avatar.eyebrowStyle === b.id
                          ? 'bg-white text-slate-950 border-white'
                          : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avatar.blush}
                    onChange={(e) => patch('blush', e.target.checked)}
                    className="rounded border-white/20 accent-emerald-500"
                  />
                  <span>Yonoq qizarishi (blush)</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Tabassum / Yuz holati</span>
              <div className="grid grid-cols-4 gap-1.5">
                {SMILES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => patch('smileStyle', s.id)}
                    className={`rounded-lg py-1.5 text-xs font-medium border transition-colors ${
                      avatar.smileStyle === s.id
                        ? 'bg-white text-slate-950 border-white'
                        : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <ColorRow label="Teri rangi (xohlaganingizcha tanlang)" value={avatar.skinTone} presets={SKIN_PRESETS} onPick={(hex) => patch('skinTone', hex)} />
            <ColorRow label="Ko'z rangi" value={avatar.eyeColor} presets={EYE_PRESETS} onPick={(hex) => patch('eyeColor', hex)} />

            <div className="border-t border-white/10 pt-3 space-y-3">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Soch turmagi</span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {HAIR_STYLES.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => patch('hairStyle', h.id)}
                      className={`rounded-lg py-1.5 text-xs font-medium border transition-colors ${
                        avatar.hairStyle === h.id
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
              <ColorRow label="Soch rangi" value={avatar.hairColor} presets={HAIR_PRESETS} onPick={(hex) => patch('hairColor', hex)} />
            </div>

            <div className="border-t border-white/10 pt-3 space-y-3">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Ko'ylak turi</span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {SHIRT_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => patch('shirtStyle', st.id)}
                      className={`rounded-lg py-1.5 text-xs font-medium border transition-colors ${
                        avatar.shirtStyle === st.id
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-slate-950 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
              <ColorRow label="Ko'ylak rangi" value={avatar.shirtColor} presets={CLOTH_PRESETS} onPick={(hex) => patch('shirtColor', hex)} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ColorRow label="Shim rangi" value={avatar.pantsColor} presets={CLOTH_PRESETS.slice(0, 8)} onPick={(hex) => patch('pantsColor', hex)} />
                <ColorRow label="Oyoq kiyim rangi" value={avatar.shoesColor} presets={['#0f172a', '#475569', '#78350f', '#dc2626', '#f8fafc', '#2563eb']} onPick={(hex) => patch('shoesColor', hex)} />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4 mt-4">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 transition-colors"
            >
              Bekor qilish
            </button>
          )}
          <button
            type="button"
            onClick={onSave}
            className="flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <Check className="h-4 w-4" />
            Saqlash
          </button>
        </div>
      </div>
    </div>
  );
}
