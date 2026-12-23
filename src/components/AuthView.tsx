import { useEffect, useRef, useState, type FormEvent } from 'react';
import * as THREE from 'three';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Snowflake,
  Sparkles,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type { AuthUser, AvatarConfig } from '../shared/types';
import { DEFAULT_AVATAR } from '../shared/types';
import { buildAvatarRig } from '../game/avatarBuilder';
import {
  checkUsernameAvailability,
  getLastIdentifier,
  loginAccount,
  normalizeUsername,
  registerAccount,
  type AuthErrorCode,
} from '../game/authClient';

interface AuthViewProps {
  onAuthenticated: (user: AuthUser) => void;
}

/** Crisp 3D winter island with a wandering, walking Minecraft character & falling snowflakes */
function WinterWanderingAvatar() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(probe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    const w = Math.max(240, host.clientWidth || 420);
    const h = Math.max(240, host.clientHeight || 420);
    renderer.setSize(w, h);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 80);
    camera.position.set(0, 3.6, 8.6);
    camera.lookAt(0, 1.0, 0);

    scene.add(new THREE.HemisphereLight('#f0f8ff', '#8aa5c4', 1.35));
    const sun = new THREE.DirectionalLight('#fff7e0', 1.3);
    sun.position.set(8, 12, 6);
    scene.add(sun);

    // Snowy blocky floating winter platform + mini ice castle pillars + pine tree
    const snowMat = new THREE.MeshStandardMaterial({ color: '#eff6ff', roughness: 0.88 });
    const iceMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.2, metalness: 0.08, transparent: true, opacity: 0.88 });
    const dirtMat = new THREE.MeshStandardMaterial({ color: '#8b5e3c', roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3c22', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2f6d3a', roughness: 0.88 });

    const island = new THREE.Group();
    const blockGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let x = -3; x <= 3; x++) {
      for (let z = -3; z <= 3; z++) {
        if (Math.hypot(x, z) > 3.35) continue;
        const top = new THREE.Mesh(blockGeo, Math.abs(x) + Math.abs(z) === 0 ? iceMat : snowMat);
        top.position.set(x, -0.5, z);
        island.add(top);
        const under = new THREE.Mesh(blockGeo, dirtMat);
        under.position.set(x, -1.5, z);
        island.add(under);
      }
    }
    // Mini snow-capped pine tree on the back left
    const trunk1 = new THREE.Mesh(blockGeo, woodMat);
    trunk1.position.set(-2.1, 0.5, -1.8);
    const trunk2 = new THREE.Mesh(blockGeo, woodMat);
    trunk2.position.set(-2.1, 1.5, -1.8);
    const pineBot = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1, 2.1), leafMat);
    pineBot.position.set(-2.1, 2.2, -1.8);
    const pineTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1, 1.3), leafMat);
    pineTop.position.set(-2.1, 3.1, -1.8);
    const pineSnow = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 1.36), snowMat);
    pineSnow.position.set(-2.1, 3.72, -1.8);
    island.add(trunk1, trunk2, pineBot, pineTop, pineSnow);

    // Small glowing ice crystal pillar on back right
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.9), iceMat);
    pillar.position.set(2.1, 0.9, -1.6);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), new THREE.MeshBasicMaterial({ color: '#a7f3d0' }));
    glow.position.set(2.1, 2.1, -1.6);
    island.add(pillar, glow);
    scene.add(island);

    // Wandering Minecraft character wearing cozy winter tones!
    const showcaseAvatar: AvatarConfig = {
      ...DEFAULT_AVATAR,
      name: 'HarfCraft',
      shirtColor: '#2563eb',
      pantsColor: '#1e3a5f',
      hairColor: '#4a2e1a',
      hairStyle: 'short',
    };
    const rig = buildAvatarRig(showcaseAvatar, { showNameTag: false });
    scene.add(rig.root);

    // Falling snow particles
    const flakeCount = 120;
    const positions = new Float32Array(flakeCount * 3);
    for (let i = 0; i < flakeCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = Math.random() * 9 - 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.92 }),
    );
    scene.add(snowPoints);

    const onResize = () => {
      if (!host) return;
      const nw = Math.max(240, host.clientWidth || 420);
      const nh = Math.max(240, host.clientHeight || 420);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let disposed = false;
    let rafId = 0;
    let t = 0;
    let lastTs = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          rafId = window.setTimeout(cb, 80);
        }
      };
      rafId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      t += dt;

      // Wander gracefully in a figure-8 path across the snowy platform
      const x = Math.sin(t * 0.72) * 1.9;
      const z = Math.sin(t * 1.44) * 1.15;
      const dx = Math.cos(t * 0.72) * 1.9 * 0.72;
      const dz = Math.cos(t * 1.44) * 1.15 * 1.44;
      rig.root.position.set(x, 0.0, z);
      rig.root.rotation.y = Math.atan2(dx, dz);

      const swing = Math.sin(t * 6.5) * 0.56;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.85;
      rig.rightArm.rotation.x = swing * 0.85;
      rig.headGroup.rotation.y = Math.sin(t * 1.1) * 0.28;

      island.rotation.y = Math.sin(t * 0.2) * 0.08;

      const attr = snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < flakeCount; i++) {
        arr[i * 3 + 1] -= dt * (0.9 + (i % 4) * 0.2);
        arr[i * 3] += Math.sin(t + i) * dt * 0.2;
        if (arr[i * 3 + 1] < -2.4) {
          arr[i * 3 + 1] = 6.5;
          arr[i * 3] = (Math.random() - 0.5) * 14;
        }
      }
      attr.needsUpdate = true;

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else rafId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      window.removeEventListener('resize', onResize);
      rig.dispose();
      snowGeo.dispose();
      blockGeo.dispose();
      snowMat.dispose();
      iceMat.dispose();
      dirtMat.dispose();
      woodMat.dispose();
      leafMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} className="w-full h-full min-h-[260px]" />;
}

export default function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState(() => getLastIdentifier());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle');
  const [suggestions, setSuggestions] = useState<string[]>([]);

  useEffect(() => {
    if (mode !== 'register') return;
    const clean = normalizeUsername(username);
    if (clean.length < 3) {
      setUsernameStatus('idle');
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailability(clean);
      if (cancelled) return;
      setUsernameStatus(res.available ? 'ok' : 'taken');
      setSuggestions(res.suggestions);
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, mode]);

  const switchToMode = (next: 'register' | 'login', prefill?: string) => {
    setMode(next);
    setError(null);
    setErrorCode(null);
    if (next === 'login') {
      const hint = prefill || email.trim() || username.trim() || getLastIdentifier();
      if (hint) setIdentifier(hint);
    } else if (prefill) {
      if (prefill.includes('@')) setEmail(prefill.trim().toLowerCase());
      else setUsername(normalizeUsername(prefill));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        const res = await registerAccount({ email, password, username });
        if (!res.ok || !res.user) {
          setError(res.error || "Ro'yxatdan o'tishda xatolik yuz berdi.");
          setErrorCode(res.code || null);
          if (res.suggestions && res.suggestions.length > 0) {
            setUsernameStatus('taken');
            setSuggestions(res.suggestions);
          }
          return;
        }
        onAuthenticated(res.user);
      } else {
        const res = await loginAccount({ identifier, password });
        if (!res.ok || !res.user) {
          setError(res.error || "Kirishda xatolik yuz berdi.");
          setErrorCode(res.code || null);
          return;
        }
        onAuthenticated(res.user);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full relative overflow-hidden flex items-center justify-center p-4"
      style={{
        background: 'linear-gradient(160deg, #0b1c36 0%, #153560 48%, #285d92 100%)',
      }}
    >
      {/* Subtle decorative CSS winter snow dots */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 28 }).map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white/60 animate-pulse"
            style={{
              width: `${3 + (i % 4) * 2}px`,
              height: `${3 + (i % 4) * 2}px`,
              left: `${(i * 37) % 100}%`,
              top: `${(i * 23) % 100}%`,
              animationDelay: `${(i % 6) * 0.4}s`,
              animationDuration: `${2.2 + (i % 5) * 0.5}s`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-sky-200/25 shadow-2xl bg-[#0e203d]/95">
        {/* Left: Winter 3D Wandering Minecraft Avatar Showcase */}
        <div
          className="lg:col-span-6 relative flex flex-col justify-between p-6 lg:p-8"
          style={{
            background: 'linear-gradient(180deg, #3c78b8 0%, #7bb2e3 60%, #cfe7fb 100%)',
          }}
        >
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/60 text-sky-100 text-xs font-semibold mb-3">
              <Snowflake className="w-3.5 h-3.5 text-sky-300" />
              Qishki Qor Arena & Qor Bobo Mavsumi
            </div>
            <h1 className="text-3xl lg:text-4xl font-black tracking-tight text-slate-900 drop-shadow-sm">
              HarfCraft
            </h1>
            <p className="text-sm font-medium text-slate-800/90 mt-1.5 max-w-sm">
              Do&apos;stlaringiz bilan qordan qasr quring, qor to&apos;plari oting, harf o&apos;yinida omon qoling va yangi do&apos;stlar orttiring!
            </p>
          </div>

          <div className="h-[290px] lg:h-[340px] w-full my-2">
            <WinterWanderingAvatar />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/75 text-white px-2 py-2">
              <div className="text-xs font-bold text-sky-300">Cheksiz</div>
              <div className="text-[11px] text-slate-200">Ochiq server</div>
            </div>
            <div className="rounded-xl bg-slate-900/75 text-white px-2 py-2">
              <div className="text-xs font-bold text-amber-300">Qor bobo</div>
              <div className="text-[11px] text-slate-200">Osmonda uchadi</div>
            </div>
            <div className="rounded-xl bg-slate-900/75 text-white px-2 py-2">
              <div className="text-xs font-bold text-emerald-300">[M] Chat</div>
              <div className="text-[11px] text-slate-200">Shaxsiy & Do&apos;stlik</div>
            </div>
          </div>
        </div>

        {/* Right: Auth Card ("Ro'yxatdan o'tish" / "Akkauntim bor") */}
        <div className="lg:col-span-6 p-6 lg:p-9 flex flex-col justify-center bg-[#0d1c35]">
          <div className="flex gap-2 p-1 rounded-2xl bg-slate-900/90 border border-slate-700/80 mb-6">
            <button
              type="button"
              onClick={() => switchToMode('register')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-sky-500 text-slate-950 shadow-lg'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Ro&apos;yxatdan o&apos;tish
            </button>
            <button
              type="button"
              onClick={() => switchToMode('login')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-sky-500 text-slate-950 shadow-lg'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <LogIn className="w-4 h-4" />
              Akkauntim bor
            </button>
          </div>

          <h2 className="text-2xl font-extrabold text-white mb-1">
            {mode === 'register' ? "Yangi hisob ochish" : "Hisobga kirish"}
          </h2>
          <p className="text-xs text-slate-400 mb-5">
            {mode === 'register'
              ? "Email, parol va takrorlanmas username kiriting."
              : "Email yoki username va parolingiz bilan kiring."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' ? (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">Username (noyob nom)</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="masalan: qor_ustasi"
                      required
                      minLength={3}
                      maxLength={20}
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm outline-none focus:border-sky-400"
                    />
                    {usernameStatus === 'checking' && (
                      <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
                    )}
                    {usernameStatus === 'ok' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    )}
                    {usernameStatus === 'taken' && (
                      <XCircle className="w-4 h-4 text-rose-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {usernameStatus === 'ok' && (
                    <p className="text-[11px] text-emerald-400 mt-1 font-semibold">Bu username bo&apos;sh! Tanlashingiz mumkin.</p>
                  )}
                  {usernameStatus === 'taken' && (
                    <div className="mt-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/35">
                      <p className="text-[11px] text-rose-300 font-bold mb-1.5">
                        Bu username band! Boshqa qo&apos;ying. Bo&apos;sh variantlar:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => { setUsername(sug); setError(null); }}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">Email manzil</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="sizning@email.com"
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm outline-none focus:border-sky-400"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Email yoki Username</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="email@gmail.com yoki username"
                    required
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm outline-none focus:border-sky-400"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">Parol</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kamida 6 ta belgi"
                  required
                  minLength={6}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? 'Parolni yashirish' : "Parolni ko'rsatish"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-sky-300 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs font-semibold space-y-2">
                <p>{error}</p>
                {errorCode === 'USER_NOT_FOUND' && (
                  <button
                    type="button"
                    onClick={() => switchToMode('register', identifier)}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                  >
                    Shu ma&apos;lumot bilan ro&apos;yxatdan o&apos;tish →
                  </button>
                )}
                {errorCode === 'EMAIL_TAKEN' && (
                  <button
                    type="button"
                    onClick={() => switchToMode('login', email)}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                  >
                    Akkauntim bor bo&apos;limiga o&apos;tish →
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || (mode === 'register' && usernameStatus === 'taken')}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-300 hover:to-cyan-300 disabled:opacity-50 text-slate-950 font-black text-sm shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {mode === 'register' ? "Ro'yxatdan o'tish va O'yinga kirish" : "Hisobga kirish"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
