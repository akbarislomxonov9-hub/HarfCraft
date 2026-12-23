import { Volume2 } from 'lucide-react';
import type { GifBroadcast } from '../shared/types';
import { PRESET_GIFS } from '../shared/types';

interface CenterGifOverlayProps {
  broadcast: GifBroadcast | null;
}

export function CenterGifOverlay({ broadcast }: CenterGifOverlayProps) {
  if (!broadcast) return null;

  const preset = PRESET_GIFS.find((p) => p.id === broadcast.presetId);

  return (
    <div
      key={broadcast.id}
      className="pointer-events-none fixed left-1/2 top-1/2 z-40 animate-gif-pop w-[min(360px,86vw)]"
    >
      <div
        className="overflow-hidden rounded-2xl border-2 border-white/75 p-4 text-center shadow-2xl"
        style={{
          backgroundColor: preset ? preset.secondary : 'rgba(15, 23, 42, 0.94)',
        }}
      >
        <div className="mb-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-white/85">
          <span>{broadcast.senderName}</span>
          {(broadcast.soundUrl || (broadcast.soundId && broadcast.soundId !== 'none')) && (
            <Volume2 className="h-3.5 w-3.5 text-amber-300" />
          )}
        </div>

        {broadcast.gifUrl ? (
          <div className="overflow-hidden rounded-xl border border-white/20 bg-black/40">
            <img
              src={broadcast.gifUrl}
              alt={broadcast.caption || 'GIF'}
              referrerPolicy="no-referrer"
              className="mx-auto max-h-56 w-full object-contain"
            />
          </div>
        ) : preset ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl py-7 px-4 border border-white/20"
            style={{
              background: `linear-gradient(135deg, ${preset.accent}33, ${preset.accent}12)`,
            }}
          >
            <span
              className={`text-7xl leading-none select-none ${
                preset.animation === 'bounce'
                  ? 'animate-bounce'
                  : preset.animation === 'spin'
                  ? 'animate-spin'
                  : 'animate-float-slow'
              }`}
              style={preset.animation === 'spin' ? { animationDuration: '2.4s' } : undefined}
            >
              {preset.emoji}
            </span>
            <p
              className="font-pixel mt-3 text-lg font-bold tracking-wide pixel-shadow-sm"
              style={{ color: preset.accent }}
            >
              {preset.title}
            </p>
          </div>
        ) : null}

        {broadcast.caption && (
          <p className="mt-2.5 text-sm font-semibold text-white">{broadcast.caption}</p>
        )}
      </div>
    </div>
  );
}
