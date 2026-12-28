import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GroundPlane } from '../../three/Ground';
import { Label } from '../../three/Label';
import { groundMaterial } from '../../three/materials';
import { Part, type Look } from '../../three/Part';
import type { Solid } from '../../three/geo';
import { Outdoor, Stage } from '../../three/Stage';

export type V3 = [number, number, number];

/** One teachable component: its model, where its tag sits, how it moves apart, and what to say about it. */
export interface EquipPart {
  id: string;
  name: string;
  /** Model recipe, or a custom node for parts that move. */
  make?: () => (Solid | Solid[])[];
  node?: (look: Look) => ReactNode;
  pos?: V3;
  tag: V3;
  apart?: V3;
  what: string;
  how?: string;
  live?: ReactNode;
  /** Raise the tag above its part on a thin leader line, m. */
  lift?: number;
  /** The part draws its own tag (it moves). */
  ownTag?: boolean;
  /** Camera distance when the part is selected, m. */
  zoom?: number;
}

export interface EquipScene {
  id: string;
  name: string;
  camera: { pos: V3; target: V3; fov?: number };
  parts: EquipPart[];
  /** Surroundings, moving energy or demonstration trains. Not selectable. */
  extras?: ReactNode;
  overlay?: ReactNode;
  /** Extra text above the part list, for scenes that tell a story. */
  story?: ReactNode;
  toolbar?: ReactNode;
  ground?: number | null;
  shadow?: number;
  note?: ReactNode;
}

function Selectable({ part, look, k, onPick }: { part: EquipPart; look: Look; k: React.RefObject<number>; onPick: () => void }) {
  const [hover, setHover] = useState(false);
  const g = useRef<THREE.Group>(null);
  const p = part.pos ?? [0, 0, 0], a = part.apart ?? [0, 0, 0];
  useFrame(() => g.current?.position.set(p[0] + a[0] * k.current, p[1] + a[1] * k.current, p[2] + a[2] * k.current));
  const shown: Look = look === 'normal' && hover ? 'hover' : look;
  return (
    <group ref={g} onClick={(e) => { e.stopPropagation(); if (e.delta < 6) onPick(); }}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}>
      {part.make && <Part make={part.make} look={shown} />}
      {part.node?.(shown)}
    </group>
  );
}

function Tag3({ part, k, active, onPick }: { part: EquipPart; k: React.RefObject<number>; active: boolean; onPick: () => void }) {
  const g = useRef<THREE.Group>(null);
  const a = part.apart ?? [0, 0, 0];
  useFrame(() => g.current?.position.set(part.tag[0] + a[0] * k.current, part.tag[1] + a[1] * k.current, part.tag[2] + a[2] * k.current));
  const lift = part.lift ?? 0;
  return (
    <group ref={g}>
      {lift > 0 && <mesh position={[0, lift / 2, 0]} renderOrder={19}><boxGeometry args={[lift * 0.008, lift, lift * 0.008]} /><meshBasicMaterial color={active ? '#0a8f84' : '#14202a'} depthTest={false} transparent opacity={0.8} /></mesh>}
      <Label position={[0, lift, 0]} active={active} onClick={onPick}>{part.name}</Label>
    </group>
  );
}

/** Flies the camera to the selected part, then hands control back to the student. */
function Rig({ scene, sel, k }: { scene: EquipScene; sel: EquipPart | null; k: React.RefObject<number> }) {
  const { camera } = useThree();
  const controls = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; left: number } | null>(null);
  const seen = useRef<string | null>(null);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const key = sel?.id ?? null;
    if (seen.current !== key) {
      seen.current = key;
      if (sel) {
        const a = sel.apart ?? [0, 0, 0];
        const target = new THREE.Vector3(sel.tag[0] + a[0] * k.current, sel.tag[1] + a[1] * k.current, sel.tag[2] + a[2] * k.current);
        const dir = new THREE.Vector3(...scene.camera.pos).sub(new THREE.Vector3(...scene.camera.target));
        const dist = sel.zoom ?? dir.length() * 0.55;
        goal.current = { target, pos: target.clone().addScaledVector(dir.normalize(), dist), left: 1.4 };
      } else goal.current = { target: new THREE.Vector3(...scene.camera.target), pos: new THREE.Vector3(...scene.camera.pos), left: 1.4 };
    }
    const g = goal.current;
    if (g) {
      const s = 1 - Math.exp(-dt * 5);
      camera.position.lerp(g.pos, s);
      c.target.lerp(g.target, s);
      c.update();
      g.left -= dt;
      if (g.left <= 0) goal.current = null;
    }
  });
  return <OrbitControls ref={controls} makeDefault target={scene.camera.target} onStart={() => { goal.current = null; }} maxPolarAngle={Math.PI / 2 - 0.02} minDistance={0.8} maxDistance={260} />;
}

function Contents({ scene, sel, isolate, labels, apart, onPick }: { scene: EquipScene; sel: EquipPart | null; isolate: boolean; labels: boolean; apart: number; onPick: (id: string) => void }) {
  const k = useRef(0);
  useFrame((_, dt) => { k.current += (apart - k.current) * Math.min(1, dt * 6); });
  return (
    <>
      <Outdoor shadowSize={scene.shadow ?? 30} />
      {scene.ground !== null && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, scene.ground ?? 0, 0]} material={groundMaterial()} receiveShadow dispose={null}><GroundPlane /></mesh>}
      {scene.parts.map((p) => <Selectable key={p.id} part={p} k={k} look={sel ? (p.id === sel.id ? 'selected' : isolate ? 'ghost' : 'normal') : 'normal'} onPick={() => onPick(p.id)} />)}
      {labels && scene.parts.filter((p) => !p.ownTag).map((p) => <Tag3 key={p.id} part={p} k={k} active={p.id === sel?.id} onPick={() => onPick(p.id)} />)}
      {scene.extras}
      <Rig scene={scene} sel={sel} k={k} />
    </>
  );
}

/** Equipment viewer shared by every department: pick a part, follow the guided tour, or take the assembly apart. */
export function EquipmentView({ title, scenes, active, onScene, tag }: { title: string; scenes: EquipScene[]; active: string; onScene: (id: string) => void; tag?: ReactNode }) {
  const scene = scenes.find((s) => s.id === active) ?? scenes[0];
  const [selId, setSelId] = useState<string | null>(null);
  const [isolate, setIsolate] = useState(false);
  const [labels, setLabels] = useState(true);
  const [apart, setApart] = useState(0);
  const sel = scene.parts.find((p) => p.id === selId) ?? null;
  const idx = sel ? scene.parts.indexOf(sel) : -1;
  const canApart = useMemo(() => scene.parts.some((p) => p.apart), [scene]);
  const go = (d: number) => setSelId(scene.parts[(idx + d + scene.parts.length) % scene.parts.length].id);
  const change = (id: string) => { setSelId(null); setApart(0); onScene(id); };

  return (
    <section className="panel" aria-label={title}>
      <h2>
        <span>{title} {tag}</span>
        {scenes.length > 1 && <span className="controls" role="tablist">{scenes.map((s) => <button key={s.id} role="tab" aria-selected={s.id === scene.id} className={`small ${s.id === scene.id ? 'on' : ''}`} onClick={() => change(s.id)}>{s.name}</button>)}</span>}
      </h2>
      <div className="equip">
        <div className="equip-view">
          <div className="controls" style={{ marginBottom: 8 }}>
            {scene.toolbar}
            {canApart && <label className="apart">Take apart<input type="range" min={0} max={1} step={0.01} value={apart} onChange={(e) => setApart(Number(e.target.value))} /></label>}
            <button className={`small ${labels ? 'on' : ''}`} aria-pressed={labels} onClick={() => setLabels(!labels)}>Labels</button>
            <button className={`small ${isolate ? 'on' : ''}`} aria-pressed={isolate} onClick={() => setIsolate(!isolate)}>Isolate selected</button>
            <button className="small" onClick={() => setSelId(null)}>Whole view</button>
          </div>
          <Stage key={scene.id} label={`${scene.name}, 3D model`} height="min(58vh, 500px)" camera={{ pos: scene.camera.pos, fov: scene.camera.fov ?? 38 }} overlay={scene.overlay}>
            <Contents scene={scene} sel={sel} isolate={isolate} labels={labels} apart={apart} onPick={setSelId} />
          </Stage>
        </div>
        <div className="equip-info">
          {scene.story}
          <div className="tour">
            <button className="small" onClick={() => go(idx < 0 ? 0 : -1)} aria-label="Previous part">‹</button>
            <span>{sel ? `${idx + 1} of ${scene.parts.length}` : `Guided tour, ${scene.parts.length} parts`}</span>
            <button className="small on" onClick={() => (idx < 0 ? setSelId(scene.parts[0].id) : go(1))} aria-label="Next part">{sel ? '›' : 'Start'}</button>
          </div>
          {sel ? (
            <div className="equip-text" aria-live="polite">
              <h3>{sel.name}</h3>
              <p>{sel.what}</p>
              {sel.how && <p><strong>How it works.</strong> {sel.how}</p>}
              {sel.live && <div>{sel.live}</div>}
            </div>
          ) : (
            <ol className="partlist">{scene.parts.map((p) => <li key={p.id}><button onClick={() => setSelId(p.id)}>{p.name}</button></li>)}</ol>
          )}
        </div>
      </div>
      {scene.note && <div className="hint" style={{ marginTop: 8 }}>{scene.note}</div>}
    </section>
  );
}
