import type { MusicState, SoundPresetId } from '../shared/types';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private customMusicEl: HTMLAudioElement | null = null;
  private activeSfxEl: HTMLAudioElement | null = null;
  private musicStep = 0;
  private currentMusic: MusicState = {
    playing: false,
    trackId: 'peaceful',
    customUrl: null,
    customName: null,
    volume: 0.45,
    updatedAt: 0,
  };
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.customMusicEl) {
      this.customMusicEl.muted = muted;
    }
    if (muted) {
      this.stopSynthLoop();
    } else if (this.currentMusic.playing && !this.currentMusic.customUrl) {
      this.startSynthLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    slideTo?: number,
    delay = 0,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTick(urgent = false): void {
    this.playTone(urgent ? 880 : 620, 0.08, 'square', urgent ? 0.1 : 0.06);
  }

  public playGone(): void {
    this.playTone(220, 0.45, 'sawtooth', 0.18, 48);
    this.playTone(150, 0.6, 'triangle', 0.2, 36, 0.05);
  }

  public playRestore(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.22, 'triangle', 0.11, undefined, i * 0.065));
  }

  public playBlockBreak(): void {
    this.playTone(190 + Math.random() * 60, 0.09, 'square', 0.08, 70);
  }

  public playBlockPlace(): void {
    this.playTone(280 + Math.random() * 40, 0.07, 'triangle', 0.1, 410);
  }

  public playJump(): void {
    this.playTone(210, 0.11, 'sine', 0.08, 390);
  }

  public playJoinRequest(): void {
    this.playTone(587.33, 0.12, 'triangle', 0.11);
    this.playTone(880, 0.18, 'triangle', 0.12, undefined, 0.11);
  }

  public playChat(): void {
    this.playTone(720, 0.06, 'sine', 0.05, 860);
  }

  public playChallengeWin(): void {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.19, 'square', 0.09, undefined, i * 0.08));
  }

  public playSantaLaugh(): void {
    // Jolly booming "Ah-ha-ha-ha-ha!" descending cadence
    const freqs = [245, 225, 205, 190, 172];
    freqs.forEach((f, i) => {
      const t = i * 0.19;
      this.playTone(f, 0.14, 'sawtooth', 0.11, f * 0.72, t);
      this.playTone(f * 2, 0.11, 'triangle', 0.07, f * 1.35, t);
    });
    // Subtle sleigh bell jingle right after the laugh
    [1568, 1760, 1568].forEach((f, i) => this.playTone(f, 0.1, 'sine', 0.06, undefined, 0.08 + i * 0.22));
  }

  public playGiftOpen(): void {
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((n, i) => this.playTone(n, 0.24, 'triangle', 0.12, undefined, i * 0.055));
  }

  public playFirework(): void {
    // Rising firework whistle + festive starburst crackle boom
    this.playTone(420, 0.24, 'sine', 0.09, 1380, 0);
    this.playTone(130, 0.36, 'sawtooth', 0.16, 42, 0.24);
    for (let i = 0; i < 6; i++) {
      this.playTone(1100 + Math.random() * 1400, 0.07, 'triangle', 0.07, 420, 0.25 + i * 0.055);
    }
  }

  public playSwordSlash(): void {
    this.playTone(680, 0.09, 'sawtooth', 0.09, 180, 0);
    this.playTone(1480, 0.06, 'triangle', 0.05, 920, 0.02);
  }

  public playLevelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((n, i) => this.playTone(n, 0.26, 'triangle', 0.13, undefined, i * 0.075));
    this.playFirework();
  }

  public playPresetSound(id: SoundPresetId): void {
    if (!id || id === 'none') return;
    switch (id) {
      case 'pop':
        this.playTone(360, 0.09, 'sine', 0.14, 720);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => this.playTone(f, 0.22, 'triangle', 0.14, undefined, i * 0.08));
        break;
      case 'boing':
        this.playTone(180, 0.32, 'sine', 0.18, 560);
        this.playTone(560, 0.24, 'sine', 0.12, 220, 0.14);
        break;
      case 'airhorn':
        this.playTone(466, 0.18, 'sawtooth', 0.13);
        this.playTone(466, 0.18, 'sawtooth', 0.13, undefined, 0.21);
        this.playTone(466, 0.42, 'sawtooth', 0.15, 440, 0.42);
        break;
      case 'applause':
        for (let i = 0; i < 8; i++) {
          this.playTone(900 + Math.random() * 1400, 0.04, 'triangle', 0.06, 300, i * 0.055);
        }
        break;
      case 'laugh':
        [520, 480, 540, 470, 510].forEach((f, i) => this.playTone(f, 0.09, 'square', 0.09, f - 110, i * 0.11));
        break;
      case 'alarm':
        for (let i = 0; i < 3; i++) {
          this.playTone(880, 0.12, 'sawtooth', 0.1, 620, i * 0.19);
        }
        break;
      case 'whoosh':
        this.playTone(180, 0.28, 'triangle', 0.14, 920);
        break;
    }
  }

  public playCustomSoundUrl(url: string): void {
    if (this.muted || !url) return;
    try {
      if (this.activeSfxEl) {
        this.activeSfxEl.pause();
        this.activeSfxEl = null;
      }
      const el = new Audio(url);
      el.volume = 0.72;
      this.activeSfxEl = el;
      el.play().catch(() => undefined);
    } catch {
      // Ignore autoplay errors gracefully
    }
  }

  public playRingtone(): void {
    if (this.muted) return;
    this.unlock();
    this.playTone(784, 0.14, 'sine', 0.11);
    window.setTimeout(() => this.playTone(1046.5, 0.16, 'sine', 0.11), 130);
    window.setTimeout(() => this.playTone(784, 0.14, 'sine', 0.09), 300);
    window.setTimeout(() => this.playTone(1046.5, 0.22, 'sine', 0.11), 430);
  }

  public playCrownFanfare(): void {
    if (this.muted) return;
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, 0.28, 'triangle', 0.12), i * 110);
    });
  }

  public playEmote(): void {
    if (this.muted) return;
    this.unlock();
    this.playTone(587.33, 0.09, 'sine', 0.08);
    window.setTimeout(() => this.playTone(880, 0.12, 'sine', 0.07), 70);
  }

  public applyMusicState(state: MusicState): void {
    this.currentMusic = state;
    this.stopSynthLoop();

    if (this.customMusicEl) {
      this.customMusicEl.pause();
      this.customMusicEl = null;
    }

    if (!state.playing || this.muted) return;

    if (state.customUrl) {
      const el = new Audio(state.customUrl);
      el.loop = true;
      el.volume = Math.max(0, Math.min(1, state.volume));
      el.muted = this.muted;
      this.customMusicEl = el;
      el.play().catch(() => undefined);
    } else {
      this.startSynthLoop();
    }
  }

  private stopSynthLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startSynthLoop(): void {
    this.stopSynthLoop();
    const patterns: Record<string, { bpm: number; notes: number[]; wave: OscillatorType }> = {
      peaceful: { bpm: 84, notes: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0], wave: 'sine' },
      cave: { bpm: 72, notes: [220.0, 0, 261.63, 329.63, 0, 196.0, 246.94, 0], wave: 'triangle' },
      panic: { bpm: 132, notes: [329.63, 392.0, 440.0, 392.0, 523.25, 440.0, 392.0, 329.63], wave: 'square' },
      sky: { bpm: 96, notes: [392.0, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 523.25], wave: 'triangle' },
      festival: { bpm: 118, notes: [261.63, 392.0, 523.25, 392.0, 293.66, 440.0, 587.33, 440.0], wave: 'triangle' },
    };
    const track = patterns[this.currentMusic.trackId] ?? patterns.peaceful;
    const intervalMs = Math.round((60_000 / track.bpm) / 2);

    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.currentMusic.playing) return;
      const note = track.notes[this.musicStep % track.notes.length];
      this.musicStep += 1;
      if (note > 0) {
        this.playTone(note, intervalMs / 1000 * 1.4, track.wave, this.currentMusic.volume * 0.11);
      }
    }, intervalMs);
  }
}

export const audioEngine = new AudioEngine();
