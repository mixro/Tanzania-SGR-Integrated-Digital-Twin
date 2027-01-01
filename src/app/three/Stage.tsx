import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/** Sun height for a time of day (seconds). Tanzania is close to the equator: about 06:15 to 18:30 all year. */
export function sunAt(tod: number) {
  const f = ((tod % 86400) - 22500) / (66600 - 22500);
  const elev = Math.sin(f * Math.PI);
  return { elev: f > -0.15 && f < 1.15 ? elev : -1, az: (f - 0.5) * Math.PI };
}

const vert = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.0); gl_Position = p.xyww; }`;
const frag = `
varying vec3 vDir; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uCloud;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uTop, pow(y, 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.16);
  if (d.y > 0.02) { vec2 uv = d.xz / (d.y + 0.18) * 1.1; float k = smoothstep(0.5, 0.85, fbm(uv + 3.0)) * smoothstep(0.02, 0.22, d.y); c = mix(c, uHorizon * 0.35 + uSunCol * 0.75, k * uCloud); }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

interface Light { top: string; horizon: string; sun: string; sunI: number; hemi: number; env: number; cloud: number; dir: THREE.Vector3 }

function lightFor(tod: number | null): Light {
  if (tod === null) return { top: '#3c78b8', horizon: '#c3d6e2', sun: '#fff1d8', sunI: 3.4, hemi: 0.5, env: 0.55, cloud: 0.75, dir: new THREE.Vector3(0.45, 0.72, 0.62).normalize() };
  const { elev, az } = sunAt(tod);
  const day = THREE.MathUtils.smoothstep(elev, -0.15, 0.35);
  const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
  const dusk = Math.max(0, 1 - Math.abs(elev - 0.08) / 0.2);
  return {
    top: mix('#0a1224', '#3c78b8', day),
    horizon: mix(mix('#1b2740', '#c3d6e2', day), '#e6a06a', dusk * 0.5),
    sun: elev < 0 ? mix('#6d86b8', '#ff9a55', THREE.MathUtils.smoothstep(elev, -0.2, 0)) : mix('#ff9a55', '#fff1d8', THREE.MathUtils.smoothstep(elev, 0, 0.5)),
    sunI: 0.3 + 3.1 * day, hemi: 0.18 + 0.32 * day, env: 0.12 + 0.43 * day, cloud: 0.75 * day,
    dir: new THREE.Vector3(Math.sin(az) * 0.9, Math.max(0.22, elev), 0.5).normalize(),
  };
}

/** Sky, sun with shadows and matching reflections. Without a time of day it is a clear morning. */
export function Outdoor({ tod = null, shadowSize = 45, fog = [250, 2200], follow }: { tod?: number | null; shadowSize?: number; fog?: [number, number]; follow?: React.RefObject<THREE.Vector3> }) {
  const { gl, scene } = useThree();
  // Re-light in 5-minute steps of simulated time
  const step = tod === null ? null : Math.round(tod / 300) * 300;
  const L = useMemo(() => lightFor(step), [step]);
  const sky = useMemo(() => new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uCloud: { value: 1 } },
  })), []);
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const u = (sky.material as THREE.ShaderMaterial).uniforms;
    u.uTop.value.set(L.top); u.uHorizon.value.set(L.horizon); u.uSunCol.value.set(L.sun); u.uSunDir.value.copy(L.dir); u.uCloud.value = L.cloud;
    const pm = new THREE.PMREMGenerator(gl);
    const tmp = new THREE.Scene();
    const dome = new THREE.Mesh(sky.geometry, sky.material);
    dome.scale.setScalar(50);
    dome.frustumCulled = false;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(49, 24), new THREE.MeshBasicMaterial({ color: '#77704f' }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -4;
    tmp.add(dome, floor);
    const rt = pm.fromScene(tmp, 0.02, 0.1, 200);
    scene.environment = rt.texture;
    scene.environmentIntensity = L.env;
    scene.fog = new THREE.Fog(L.horizon, fog[0], fog[1]);
    pm.dispose();
    return () => { scene.environment = null; scene.fog = null; rt.dispose(); };
  }, [L, gl, scene, sky, fog[0], fog[1]]);
  useFrame(() => {
    const s = sun.current;
    if (!s) return;
    const c = follow?.current;
    s.target.position.set(c?.x ?? 0, c?.y ?? 0, c?.z ?? 0);
    s.position.copy(s.target.position).addScaledVector(L.dir, 120);
    s.target.updateMatrixWorld();
  });
  const m = shadowSize;
  return (
    <>
      <primitive object={sky} frustumCulled={false} renderOrder={-10} />
      <hemisphereLight args={[L.horizon, '#6b5f45', L.hemi]} />
      <directionalLight ref={sun} color={L.sun} intensity={L.sunI} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}
        shadow-camera-left={-m} shadow-camera-right={m} shadow-camera-top={m} shadow-camera-bottom={-m} shadow-camera-near={1} shadow-camera-far={300} />
    </>
  );
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <div className="stage-msg">This browser cannot show 3D graphics (WebGL is unavailable). The tables and values on this page still work.</div> : this.props.children;
  }
}

/** Framed 3D view. Rendering stops while the view is scrolled off screen. */
export function Stage({ children, camera, height = 460, label, onMiss, overlay }: {
  children: ReactNode; camera: { pos: [number, number, number]; fov?: number }; height?: number | string; label: string; onMiss?: () => void; overlay?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '80px' });
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);
  return (
    <div className="stage" ref={box} style={{ height }} role="group" aria-label={label}>
      <Guard>
        <Canvas shadows="percentage" frameloop={visible ? 'always' : 'never'} dpr={[1, 1.75]} camera={{ position: camera.pos, fov: camera.fov ?? 40, near: 0.1, far: 6000 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }} onPointerMissed={onMiss}>
          {children}
        </Canvas>
      </Guard>
      {overlay}
    </div>
  );
}
