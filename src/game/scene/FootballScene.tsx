import { Suspense, useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { AnimationMixer, Box3, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, InstancedMesh, LoopRepeat, Mesh, MeshStandardMaterial, Object3D, SRGBColorSpace, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import model from "@/assets/models/football-player.glb.asset.json";
import { controlledPlayer, FootballSimulation, type Input, type MatchState } from "../sim/football";
import type { FootballAudio } from "../audio/mixer";
import type { Kit, Palette } from "./palette";

type Avatar = { group: Group; mixer: AnimationMixer; object: Object3D; walk: ReturnType<AnimationMixer["clipAction"]> | null; idle: ReturnType<AnimationMixer["clipAction"]> | null; leg: Object3D | null; moving: boolean };
type SceneProps = { sim: FootballSimulation; input: MutableRefObject<Input>; paused: MutableRefObject<boolean>;
  online: boolean; side: 0 | 1; palette: Palette; kits: [Kit, Kit]; audio: FootballAudio;
  onHud: (s: MatchState) => void; onReady: () => void; preview?: boolean; view?: "large" | "proche" };

function pitchTexture(palette: Palette) {
  const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 672;
  const c = canvas.getContext("2d"); if (!c) return new CanvasTexture(canvas);
  c.fillStyle = palette.grass; c.fillRect(0, 0, 1024, 672);
  for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? palette.grass : palette['grass-light']; c.fillRect(i * 1024 / 12, 0, 1024 / 12, 672); }
  for (let i = 0; i < 18000; i++) {
    c.globalAlpha = .08; c.fillStyle = i % 2 ? palette.ink : palette.lines;
    c.fillRect((i * 113.27) % 1024, (i * 67.13) % 672, 1, 3);
  }
  c.globalAlpha = 1; c.strokeStyle = palette.lines; c.lineWidth = 3;
  const x = (v: number) => (v + 35) / 70 * 1024; const y = (v: number) => (v + 24) / 48 * 672;
  c.strokeRect(x(-32), y(-21), x(32) - x(-32), y(21) - y(-21));
  c.beginPath(); c.moveTo(x(0), y(-21)); c.lineTo(x(0), y(21)); c.stroke();
  c.beginPath(); c.ellipse(x(0), y(0), 5 * 1024 / 70, 5 * 672 / 48, 0, 0, Math.PI * 2); c.stroke();
  for (const side of [-1, 1]) {
    c.strokeRect(x(side < 0 ? -32 : 22), y(-10), 10 * 1024 / 70, 20 * 672 / 48);
    c.strokeRect(x(side < 0 ? -32 : 28), y(-6), 4 * 1024 / 70, 12 * 672 / 48);
    c.beginPath(); c.arc(x(side * 24), y(0), 3, 0, Math.PI * 2); c.fillStyle = palette.lines; c.fill();
  }
  c.beginPath(); c.arc(x(0), y(0), 3, 0, Math.PI * 2); c.fill();
  const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

function Goal({ x, palette }: { x: number; palette: Palette }) {
  const sign = Math.sign(x);
  const net = useMemo(() => {
    const vertices: number[] = [];
    for (let z = -4.5; z <= 4.5; z += .5) vertices.push(x + sign * 2, 0, z, x + sign * 2, 2.8, z, x, 2.8, z, x + sign * 2, 2.8, z);
    for (let y = 0; y <= 2.8; y += .4) vertices.push(x + sign * 2, y, -4.5, x + sign * 2, y, 4.5);
    for (const z of [-4.5, 4.5]) for (let y = 0; y <= 2.8; y += .4) vertices.push(x, y, z, x + sign * 2, y, z);
    const geometry = new BufferGeometry(); geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3)); return geometry;
  }, [x, sign]);
  return <group>
    {[-4.5, 4.5].map(z => <mesh key={z} position={[x, 1.4, z]} castShadow><cylinderGeometry args={[.11, .11, 2.8, 8]} /><meshStandardMaterial color={palette.lines} /></mesh>)}
    <mesh position={[x, 2.8, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[.11, .11, 9, 8]} /><meshStandardMaterial color={palette.lines} /></mesh>
    <lineSegments geometry={net}><lineBasicMaterial color={palette.net} transparent opacity={.65} /></lineSegments>
  </group>;
}

function Crowd({ palette }: { palette: Palette }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current; if (!mesh) return;
    const dummy = new Object3D(); let count = 0;
    const colors = [palette.violet, palette.coral, palette.mint, palette.gold, palette.lines];
    for (const side of [-1, 1]) for (let row = 0; row < 4; row++) for (let col = 0; col < 80; col++) {
      dummy.position.set(-39 + col, 1.7 + row * 1.05, side * (27 + row * 1.5));
      dummy.scale.set(.4, .75 + (col % 3) * .08, .4); dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix); mesh.setColorAt(count, new Color(colors[count % colors.length] ?? palette.lines)); count++;
    }
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [palette]);
  return <instancedMesh ref={ref} args={[undefined, undefined, 640]}><capsuleGeometry args={[.5, 1, 2, 4]} /><meshStandardMaterial roughness={.9} /></instancedMesh>;
}

function Stadium({ palette }: { palette: Palette }) {
  const texture = useMemo(() => pitchTexture(palette), [palette]);
  const banner = useMemo(() => {
    const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 128;
    const c = canvas.getContext("2d"); if (c) {
      c.fillStyle = palette.ink; c.fillRect(0, 0, 1024, 128); c.fillStyle = palette.lines;
      c.font = "bold 52px sans-serif"; c.textAlign = "center"; c.fillText("BARRY GAINS  •  FOOTBALL", 512, 83);
    }
    const t = new CanvasTexture(canvas); t.colorSpace = SRGBColorSpace; return t;
  }, [palette]);
  useLayoutEffect(() => () => { texture.dispose(); banner.dispose(); }, [texture, banner]);
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[70, 48]} /><meshStandardMaterial map={texture} roughness={1} /></mesh>
    <mesh position={[0, -.2, 0]} receiveShadow><boxGeometry args={[95, .3, 80]} /><meshStandardMaterial color={palette.concrete} /></mesh>
    {[-1, 1].map(side => <group key={side}>
      {[0, 1, 2, 3].map(tier => <mesh key={tier} position={[0, .7 + tier * .55, side * (28 + tier * 1.5)]} receiveShadow><boxGeometry args={[84, 1.2 + tier * 1.1, 1.5]} /><meshStandardMaterial color={tier % 2 ? palette.seat : palette.concrete} /></mesh>)}
      <mesh position={[0, .65, side * 24.7]} rotation={[0, side === 1 ? Math.PI : 0, 0]}><planeGeometry args={[64, 1.2]} /><meshStandardMaterial map={banner} /></mesh>
      {[-39, 39].map(x => <group key={x} position={[x, 0, side * 25]}>
        <mesh position={[0, 7, 0]}><cylinderGeometry args={[.15, .25, 14, 6]} /><meshStandardMaterial color={palette.concrete} /></mesh>
        <mesh position={[0, 14, 0]} rotation={[-.3 * side, 0, 0]}><boxGeometry args={[4, .8, .5]} /><meshStandardMaterial color={palette.lines} emissive={palette.sun} emissiveIntensity={.5} /></mesh>
      </group>)}
    </group>)}
    <Crowd palette={palette} /><Goal x={-32} palette={palette} /><Goal x={32} palette={palette} />
  </group>;
}

function PlayerModel({ id, palette, kit, keeper, avatars }: { id: number; palette: Palette; kit: Kit; keeper: boolean; avatars: Map<number, Avatar> }) {
  const { scene, animations } = useGLTF(model.url);
  const group = useRef<Group>(null);
  const avatar = useMemo(() => {
    const object = clone(scene); const box = new Box3().setFromObject(object); const size = box.getSize(new Vector3()); const center = box.getCenter(new Vector3());
    const scale = 1.8 / Math.max(.01, size.y); object.scale.setScalar(scale);
    object.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    object.traverse(node => {
      if (node.name === "antenna") node.visible = false;
      if (node instanceof Mesh) {
        node.castShadow = true; node.receiveShadow = true;
        node.material = new MeshStandardMaterial({ color: node.name.includes("torso") ? palette[keeper ? "gold" : kit] : node.name.includes("leg") ? palette.ink : palette.skin, roughness: .85 });
      }
    });
    const mixer = new AnimationMixer(object);
    const walkClip = animations.find(a => a.name === "walk"); const idleClip = animations.find(a => a.name === "idle");
    const walk = walkClip ? mixer.clipAction(walkClip) : null; const idle = idleClip ? mixer.clipAction(idleClip) : null;
    walk?.setLoop(LoopRepeat, Infinity); idle?.play();
    return { object, mixer, walk, idle, leg: object.getObjectByName("leg-right") ?? null };
  }, [scene, animations, palette, kit, keeper]);
  useLayoutEffect(() => {
    if (!group.current) return;
    avatars.set(id, { ...avatar, group: group.current, moving: false });
    return () => { avatars.delete(id); avatar.mixer.stopAllAction(); avatar.object.traverse(n => { if (n instanceof Mesh && n.material instanceof MeshStandardMaterial) n.material.dispose(); }); };
  }, [avatar, avatars, id]);
  return <group ref={group}><primitive object={avatar.object} /></group>;
}

function WorldScene(props: SceneProps) {
  const { sim, input, paused, online, side, palette, kits, audio, onHud, onReady, preview = false, view = "large" } = props;
  const avatars = useMemo(() => new Map<number, Avatar>(), []);
  const ball = useRef<Mesh>(null); const marker = useRef<Mesh>(null);
  const ready = useRef(false); const hudClock = useRef(0); const lastEvent = useRef(0);
  const desiredCamera = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }, rawDt) => {
    const dt = Math.min(rawDt, .05);
    if (!online && !paused.current && !preview) { sim.step(dt, input.current); input.current.action = null; }
    const s = sim.state;
    for (const p of s.players) {
      const a = avatars.get(p.id); if (!a) continue;
      const alpha = online ? 1 - Math.exp(-14 * dt) : 1;
      const goalY = s.phase === "goal" && p.side === (s.kickoff === 0 ? 1 : 0) ? Math.abs(Math.sin(s.restart * 8)) * .4 : 0;
      a.group.position.lerp(new Vector3(p.x, goalY, p.z), alpha);
      const yaw = p.heading - a.group.rotation.y;
      a.group.rotation.y += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * Math.min(1, dt * 14);
      const moving = Math.hypot(p.vx, p.vz) > .4;
      if (moving !== a.moving) {
        a.moving = moving;
        if (moving) { a.idle?.fadeOut(.15); a.walk?.reset().fadeIn(.15).play(); }
        else { a.walk?.fadeOut(.15); a.idle?.reset().fadeIn(.15).play(); }
      }
      if (a.walk) a.walk.timeScale = Math.max(.8, Math.hypot(p.vx, p.vz) / 3.5);
      a.mixer.update(dt);
      if (a.leg && p.animation > 0) a.leg.rotation.x += Math.sin(p.animation * 12) * .65;
    }
    if (ball.current) {
      ball.current.position.lerp(new Vector3(s.ball.x, s.ball.height, s.ball.z), online ? 1 - Math.exp(-16 * dt) : 1);
      ball.current.rotation.z -= (s.ball.vx + (s.owner !== null ? 3 : 0)) * dt;
      ball.current.rotation.x += s.ball.vz * dt;
    }
    const selected = controlledPlayer(s, side);
    if (marker.current && selected) marker.current.position.set(selected.x, .035, selected.z);
    const portrait = size.width < size.height;
    const x = preview ? 0 : Math.max(-17, Math.min(17, s.ball.x * .7));
    if (view === "proche" && !preview) {
      const cx = Math.max(-26, Math.min(26, s.ball.x)); const cz = s.ball.z;
      desiredCamera.set(cx, portrait ? 22 : 13, cz + (portrait ? 22 : 17));
      camera.position.lerp(desiredCamera, 1 - Math.exp(-4 * dt)); camera.lookAt(cx, 0, cz);
    } else {
      desiredCamera.set(x, portrait ? 54 : 38, portrait ? 49 : 36);
      camera.position.lerp(desiredCamera, 1 - Math.exp(-3 * dt)); camera.lookAt(x, 0, preview ? 0 : s.ball.z * .2);
    }
    if (!preview && s.event !== lastEvent.current) { lastEvent.current = s.event; audio.play(s.lastEvent); }
    if (selected && !paused.current && !preview) audio.step(Math.hypot(selected.vx, selected.vz) > .5);
    hudClock.current += rawDt;
    if (hudClock.current > .15) { hudClock.current = 0; onHud(s); }
    if (!ready.current && avatars.size === s.players.length) { ready.current = true; onReady(); }
  });
  return <>
    <color attach="background" args={[palette.sky]} />
    <hemisphereLight args={[palette.sky, palette.grass, 1.6]} />
    <directionalLight position={[-22, 35, 18]} intensity={2.3} color={palette.sun} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-45} shadow-camera-right={45} shadow-camera-top={35} shadow-camera-bottom={-35} shadow-bias={-.0008} />
    <Environment resolution={64}><Lightformer intensity={1.5} position={[0, 15, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[70, 50, 1]} color={palette.sky} /></Environment>
    <Stadium palette={palette} />
    <Suspense fallback={null}>{sim.state.players.map(p => <PlayerModel key={p.id} id={p.id} keeper={p.keeper} palette={palette} kit={kits[p.side]} avatars={avatars} />)}</Suspense>
    <mesh ref={ball} castShadow><sphereGeometry args={[.35, 12, 8]} /><meshStandardMaterial color={palette.lines} roughness={.4} /></mesh>
    <mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[.72, 1, 32]} /><meshBasicMaterial color={palette[kits[side]]} transparent opacity={.9} /></mesh>
  </>;
}

export default function FootballScene(props: SceneProps) {
  return <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 44, 40], fov: 55, near: .1, far: 200 }} gl={{ antialias: true, powerPreference: "high-performance" }}>
    <WorldScene {...props} />
  </Canvas>;
}