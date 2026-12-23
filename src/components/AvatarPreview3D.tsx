import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AvatarConfig } from '../shared/types';
import { buildAvatarRig, type AvatarRig } from '../game/avatarBuilder';

interface AvatarPreview3DProps {
  config: AvatarConfig;
  height?: number;
}

export function AvatarPreview3D({ config, height = 340 }: AvatarPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<AvatarRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const yawRef = useRef(0.32);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const renderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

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

    const w = Math.max(220, el.clientWidth || 280);
    const h = height;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 1.35, 3.85);
    camera.lookAt(0, 1.15, 0);

    const hemi = new THREE.HemisphereLight('#ffffff', '#475569', 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff7e6', 1.5);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#93c5fd', 0.65);
    rim.position.set(-3, 3, -3);
    scene.add(rim);

    // Subtle ground pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.85, 0.12, 24),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.2 }),
    );
    pedestal.position.set(0, -0.06, 0);
    scene.add(pedestal);

    let rafId = 0;
    let busy = false;
    let dirty = false;
    let disposed = false;

    const requestRender = () => {
      if (disposed) return;
      if (busy) {
        dirty = true;
        return;
      }
      busy = true;
      rafId = requestAnimationFrame(() => {
        if (disposed) return;
        dirty = false;
        if (rigRef.current) {
          rigRef.current.root.rotation.y = yawRef.current;
        }
        renderer.render(scene, camera);
        if (isSoftwareGl) {
          rafId = window.setTimeout(() => {
            busy = false;
            if (dirty) requestRender();
          }, 80);
        } else {
          busy = false;
          if (dirty) requestRender();
        }
      });
    };
    renderRef.current = requestRender;

    const onDown = (e: PointerEvent) => {
      dragRef.current = { active: true, lastX: e.clientX };
    };
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      yawRef.current += dx * 0.014;
      requestRender();
    };
    const onUp = () => {
      dragRef.current.active = false;
    };
    const onResize = () => {
      const nw = Math.max(200, el.clientWidth || 280);
      camera.aspect = nw / h;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, h);
      requestRender();
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('resize', onResize);

    // Mount initial avatar
    const rig = buildAvatarRig(config, { showNameTag: false });
    rig.root.rotation.y = yawRef.current;
    scene.add(rig.root);
    rigRef.current = rig;
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      rigRef.current?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);

  // Rebuild avatar seamlessly whenever customization changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const rig = buildAvatarRig(config, { showNameTag: false });
    rig.root.rotation.y = yawRef.current;
    scene.add(rig.root);
    rigRef.current = rig;
    renderRef.current?.();
  }, [config]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl bg-gradient-to-b from-slate-800/80 to-slate-900/95 border border-white/10">
      <div
        ref={mountRef}
        className="w-full cursor-grab active:cursor-grabbing"
        style={{ height }}
      />
      <div className="pointer-events-none absolute bottom-2.5 inset-x-0 text-center text-[11px] text-slate-400">
        Aylantirish uchun sudrang
      </div>
    </div>
  );
}
