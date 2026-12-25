"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { NeutralToneMapping, PCFShadowMap, type Group, type PerspectiveCamera } from "three";
import type { Mood, Speech } from "@/lib/teacher/animator";
import { disposeModel, TeacherModel } from "./teacher-model";

const MODEL_URL = "/teacher/teacher.glb";

export type StageStatus = { state: "loading"; progress: number } | { state: "ready" } | { state: "failed"; reason: string };

type Props = {
  mood: () => Mood;
  speech: () => Speech | null;
  /** Pixels covered by panels, so she stays centred in what is left. */
  inset: { right: number; bottom: number };
  still: boolean;
  onStatus: (status: StageStatus) => void;
};

/** A transparent canvas holding the realtime teacher. Position it over any background. */
export function AvatarStage({ mood, speech, inset, still, onStatus }: Props) {
  const [model, setModel] = useState<Group | null>(null);
  const report = useRef(onStatus);
  useEffect(() => {
    report.current = onStatus;
  });

  useEffect(() => {
    let live = true;
    let loaded: Group | null = null;
    report.current({ state: "loading", progress: 0 });
    void (async () => {
      try {
        if (!document.createElement("canvas").getContext("webgl2")) throw new Error("no-webgl");
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import("three/addons/loaders/GLTFLoader.js"),
          import("three/addons/libs/meshopt_decoder.module.js"),
        ]);
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.loadAsync(MODEL_URL, ({ loaded: got, total }) => {
          if (live && total) report.current({ state: "loading", progress: Math.min(1, got / total) });
        });
        loaded = gltf.scene;
        if (live) setModel(gltf.scene);
        else disposeModel(gltf.scene);
      } catch (error) {
        if (!live) return;
        const missing = error instanceof Error && error.message === "no-webgl";
        if (!missing) console.error(error);
        report.current({ state: "failed", reason: missing ? "This browser can't show 3D graphics (WebGL 2 is off)." : "The teacher couldn't be loaded." });
      }
    })();
    return () => {
      live = false;
      setModel(null);
      if (loaded) disposeModel(loaded);
    };
  }, []);

  if (!model) return null;
  return (
    <StageBoundary onError={() => onStatus({ state: "failed", reason: "The teacher couldn't be drawn on this device." })}>
      <Canvas
        className="animate-fade-in"
        aria-label="Your teacher, a friendly woman in round glasses and a mustard cardigan"
        role="img"
        dpr={[1, 2]}
        shadows={{ type: PCFShadowMap }}
        camera={{ fov: 22, near: 0.3, far: 12, position: [0, 1.6, 2.5] }}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance", toneMapping: NeutralToneMapping }}
        onCreated={({ gl }) =>
          gl.domElement.addEventListener("webglcontextlost", () => report.current({ state: "failed", reason: "The graphics card dropped the connection." }))
        }
      >
        <Rig inset={inset} still={still} />
        <Lights />
        <TeacherModel scene={model} mood={mood} speech={speech} still={still} />
        <Pace onFirstFrames={() => report.current({ state: "ready" })} />
      </Canvas>
    </StageBoundary>
  );
}

/** Sun from the windows on the right, sky from the left, and a rim from behind. */
export function Lights() {
  return (
    <>
      <directionalLight
        position={[1.5, 3.0, 2.3]}
        intensity={2.5}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.006}
        shadow-radius={5}
        shadow-camera-left={-0.75}
        shadow-camera-right={0.75}
        shadow-camera-top={0.75}
        shadow-camera-bottom={-0.75}
        shadow-camera-near={1.5}
        shadow-camera-far={5.5}
        target-position={[0, 1.42, 0]}
      />
      <directionalLight position={[-2, 1.9, 1.6]} intensity={0.55} color="#e6e4ff" />
      <directionalLight position={[1.6, 2.4, -2]} intensity={1.5} color="#ffe2b8" />
      <directionalLight position={[-1.8, 2.2, -1.8]} intensity={1.3} color="#cfd6ff" />
    </>
  );
}

/** Frames her from the waist up on wide screens and closer on phones, with a little parallax. */
function Rig({ inset, still }: Pick<Props, "inset" | "still">) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const look = useRef({ x: 0, y: 0 });
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (still || !matchMedia("(pointer: fine)").matches) return;
    const move = (event: PointerEvent) => {
      pointer.current = { x: event.clientX / innerWidth - 0.5, y: event.clientY / innerHeight - 0.5 };
    };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, [still]);

  useEffect(() => {
    camera.setViewOffset(size.width, size.height, inset.right / 2, inset.bottom / 2, size.width, size.height);
    return () => camera.clearViewOffset();
  }, [camera, size, inset.right, inset.bottom]);

  useFrame((_, delta) => {
    const k = 1 - Math.exp(-3 * delta);
    look.current.x += (pointer.current.x * 0.14 - look.current.x) * k;
    look.current.y += (pointer.current.y * 0.05 - look.current.y) * k;
    const aspect = (size.width - inset.right) / Math.max(1, size.height - inset.bottom);
    // Visible height at her position: enough width for the shoulders on narrow screens.
    const visible = Math.max(0.92, 0.6 / Math.max(aspect, 0.2)) * (size.height / Math.max(1, size.height - inset.bottom));
    const distance = visible / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.position.set(look.current.x, 1.56 - look.current.y, distance);
    camera.lookAt(0, 1.51, 0);
  });
  return null;
}

/** Signals once she is on screen, and lowers the resolution if the device cannot keep up. */
function Pace({ onFirstFrames }: { onFirstFrames: () => void }) {
  const setDpr = useThree((state) => state.setDpr);
  const count = useRef({ total: 0, slow: 0, dpr: 0 });
  useFrame((state, delta) => {
    const c = count.current;
    c.total++;
    if (c.total === 3) onFirstFrames();
    if (c.total < 30 || delta > 0.5) return;
    c.slow = delta > 1 / 38 ? c.slow + 1 : Math.max(0, c.slow - 1);
    if (c.slow > 45) {
      c.slow = 0;
      const current = c.dpr || state.gl.getPixelRatio();
      if (current > 0.75) setDpr((c.dpr = Math.max(0.75, current * 0.75)));
    }
  });
  return null;
}

class StageBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
