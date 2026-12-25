/**
 * Drives the teacher's skeleton and blendshapes. Framework-free: give it the
 * loaded model, set a mood, and call `update` once a frame.
 */
import { Euler, MathUtils, Quaternion, Vector3, type Mesh, type Object3D } from "three";
import { energyAt, sampleTrack, type SpeechTrack } from "./lip-sync";
import type { Viseme } from "./visemes";

export type Mood = "idle" | "greeting" | "listening" | "thinking" | "speaking";
export type Speech = { track: SpeechTrack; time: () => number };

type Vec = [number, number, number];
/** Directions in body space for her left arm: +x outward, +y up, +z toward the viewer. */
type ArmPose = { upper: Vec; fore: Vec; hand: Vec; palm: Vec; curl: number };

const ARMS = {
  rest: { upper: [0.24, -1, 0.02], fore: [-0.42, -0.62, 0.62], hand: [-0.75, -0.5, 0.42], palm: [-0.35, -0.2, -0.9], curl: 0.35 },
  open: { upper: [0.34, -0.95, 0.2], fore: [0.02, 0.36, 0.9], hand: [0.18, 0.42, 0.85], palm: [-0.5, 0.75, 0.1], curl: 0.22 },
  offer: { upper: [0.42, -0.92, 0.16], fore: [0.34, 0.2, 0.9], hand: [0.5, 0.18, 0.8], palm: [-0.2, 0.95, -0.1], curl: 0.15 },
  heart: { upper: [0.34, -0.9, 0.24], fore: [-0.8, 0.34, 0.5], hand: [-0.95, 0.24, 0.08], palm: [-0.05, -0.1, -1], curl: 0.12 },
  wave: { upper: [0.5, -0.82, 0.3], fore: [0.3, 0.92, 0.3], hand: [0.12, 1, 0.08], palm: [-0.1, -0.05, 1], curl: 0.08 },
  chin: { upper: [0.08, -0.62, 0.76], fore: [-0.56, 0.83, 0.02], hand: [-0.42, 0.9, -0.12], palm: [-0.3, 0.1, -0.95], curl: 1.0 },
} satisfies Record<string, ArmPose>;
type ArmName = keyof typeof ARMS;

const FACES: Record<Mood, Record<string, number>> = {
  idle: { smile: 0.1, cheekSquint: 0.12, browInnerUp: 0.06 },
  greeting: { smile: 0.24, cheekSquint: 0.26, browInnerUp: 0.22, browOuterUp: 0.18 },
  listening: { smile: 0.06, cheekSquint: 0.08, browInnerUp: 0.26, browOuterUp: 0.1, eyeWide: 0.1 },
  thinking: { browInnerUp: 0.18, browDownLeft: 0.28, mouthPress: 0.22, mouthLeft: 0.18, eyeSquint: 0.12 },
  speaking: { smile: 0.04, cheekSquint: 0.12, browInnerUp: 0.12 },
};
const PAIRED = ["smile", "cheekSquint", "browOuterUp", "eyeWide", "eyeSquint", "mouthPress"];
const SHAPE = { smile: "mouthSmile" } as Record<string, string>;

/** Animated-film proportions: a slightly larger head on the same shoulders. */
const HEAD_SIZE = 1.07;

const approach = (from: number, to: number, rate: number, dt: number) => MathUtils.lerp(from, to, 1 - Math.exp(-rate * dt));
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** Smooth, non-repeating drift in about -1..1. */
const drift = (t: number, seed: number) =>
  (Math.sin(t * 0.61 + seed) + Math.sin(t * 0.37 + seed * 2.3) * 0.8 + Math.sin(t * 1.13 + seed * 4.1) * 0.4) / 2.2;

type Bone = { node: Object3D; local: Quaternion; world: Quaternion; parentWorld: Quaternion };
type Arm = {
  side: 1 | -1;
  bones: [Bone, Bone, Bone];
  dirs: [Vector3, Vector3, Vector3];
  palm: Vector3;
  fingers: { bone: Bone; axis: Vector3; amount: number }[];
  pose: { upper: Vector3; fore: Vector3; hand: Vector3; palm: Vector3; curl: number };
  target: ArmName;
};

const q1 = new Quaternion();
const q2 = new Quaternion();
const q3 = new Quaternion();
const v1 = new Vector3();
const v2 = new Vector3();
const euler = new Euler();

/** Orthonormal frame whose z follows `forward` and whose y stays close to `up`. */
function frame(forward: Vector3, up: Vector3, out: Quaternion) {
  const z = v1.copy(forward).normalize();
  const x = v2.crossVectors(up, z).normalize();
  const y = new Vector3().crossVectors(z, x);
  const [m11, m12, m13, m21, m22, m23, m31, m32, m33] = [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z];
  const trace = m11 + m22 + m33;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return out.set((m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s);
  }
  if (m11 > m22 && m11 > m33) {
    const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
    return out.set(0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s);
  }
  if (m22 > m33) {
    const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
    return out.set((m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s);
  }
  const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
  return out.set((m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s);
}

export class TeacherAnimator {
  /** Multiplies body motion; 0 leaves only blinks and speech (reduced motion). */
  liveliness = 1;

  private mood: Mood = "idle";
  private speech: Speech | null = null;
  private time = Math.random() * 100;
  private moodTime = 0;
  private bones = new Map<string, Bone>();
  private morphs: { mesh: Mesh; index: Map<string, number> }[] = [];
  private shapes = new Map<string, number>();
  private arms: Arm[] = [];
  private blinkAt = 1.5;
  private blink = -1;
  private gaze = { x: 0, y: 0, tx: 0, ty: 0, next: 0 };
  private head = { x: 0, y: 0, z: 0 };
  private nod = { t: 10, size: 0, next: 3 };
  private gestureAt = 0;
  private brow = 0;
  private energy = 0;
  private smileBoost = 0;
  private smileAt = 5;

  constructor(root: Object3D) {
    root.updateWorldMatrix(true, true);
    const rootInverse = root.getWorldQuaternion(new Quaternion()).invert();
    const worldOf = (node: Object3D) => node.getWorldQuaternion(new Quaternion()).premultiply(rootInverse);
    root.traverse((node) => {
      const mesh = node as Mesh;
      if (mesh.isMesh && mesh.morphTargetDictionary) {
        this.morphs.push({ mesh, index: new Map(Object.entries(mesh.morphTargetDictionary)) });
      }
      this.bones.set(node.name, {
        node,
        local: node.quaternion.clone(),
        world: worldOf(node),
        parentWorld: node.parent ? worldOf(node.parent) : new Quaternion(),
      });
    });
    this.bone("Head").node.scale.setScalar(HEAD_SIZE);
    const at = (name: string) => root.worldToLocal(this.bone(name).node.getWorldPosition(new Vector3()));
    for (const [side, prefix] of [[1, "Left"], [-1, "Right"]] as const) {
      const [shoulder, elbow, wrist] = ["Arm", "ForeArm", "Hand"].map((n) => at(prefix + n));
      const [index, middle, pinky] = ["Index1", "Middle1", "Pinky1"].map((n) => at(`${prefix}Hand${n}`));
      const palm = new Vector3().crossVectors(index.clone().sub(wrist), pinky.clone().sub(wrist)).normalize();
      if (palm.x * side > 0) palm.negate(); // palms face the body in the rest pose
      const rest = ARMS.rest;
      const arm: Arm = {
        side,
        bones: [this.bone(`${prefix}Arm`), this.bone(`${prefix}ForeArm`), this.bone(`${prefix}Hand`)],
        dirs: [elbow.clone().sub(shoulder).normalize(), wrist.clone().sub(elbow).normalize(), middle.clone().sub(wrist).normalize()],
        palm,
        fingers: [],
        pose: {
          upper: this.toSide(rest.upper, side),
          fore: this.toSide(rest.fore, side),
          hand: this.toSide(rest.hand, side),
          palm: this.toSide(rest.palm, side),
          curl: rest.curl,
        },
        target: "rest",
      };
      for (const finger of ["Index", "Middle", "Ring", "Pinky"]) {
        for (const joint of [1, 2, 3]) {
          const bone = this.bone(`${prefix}Hand${finger}${joint}`);
          const from = at(`${prefix}Hand${finger}${Math.min(joint, 2)}`);
          const to = at(`${prefix}Hand${finger}${Math.min(joint, 2) + 1}`);
          const axis = new Vector3().crossVectors(to.sub(from).normalize(), palm).normalize();
          arm.fingers.push({ bone, axis: axis.applyQuaternion(q1.copy(bone.world).invert()), amount: joint === 1 ? 0.8 : 1 });
        }
      }
      this.arms.push(arm);
    }
  }

  setMood(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    this.moodTime = 0;
    this.gestureAt = mood === "speaking" ? 0.4 : 0;
    this.gaze.next = 0;
    if (mood === "listening") this.nod.next = between(1.6, 3);
  }

  setSpeech(speech: Speech | null) {
    this.speech = speech;
  }

  update(delta: number) {
    const dt = Math.min(delta, 0.1);
    this.time += dt;
    this.moodTime += dt;
    this.updateFace(dt);
    this.updateHead(dt);
    this.updateArms(dt);
    for (const { mesh, index } of this.morphs) {
      const influences = mesh.morphTargetInfluences!;
      for (const [name, i] of index) influences[i] = this.shapes.get(name) ?? 0;
    }
  }

  private bone(name: string): Bone {
    const bone = this.bones.get(name);
    if (!bone) throw new Error(`Avatar is missing the "${name}" bone`);
    return bone;
  }

  private toSide([x, y, z]: Vec, side: number) {
    return new Vector3(x * side, y, z).normalize();
  }

  private ease(name: string, to: number, rate: number, dt: number) {
    this.shapes.set(name, approach(this.shapes.get(name) ?? 0, to, rate, dt));
  }

  private updateFace(dt: number) {
    const visemes: Partial<Record<Viseme, number>> = {};
    let loud = 0;
    const talking = this.speech;
    if (talking) {
      const t = talking.time();
      if (t >= 0 && t <= talking.track.duration) {
        sampleTrack(talking.track, t, visemes);
        loud = energyAt(talking.track, t);
      }
    }
    this.energy = approach(this.energy, loud, 12, dt);

    // Closed lips win over the vowels on either side.
    const lips = Math.max(visemes.PP ?? 0, visemes.FF ?? 0);
    for (const name of Object.keys(visemes) as Viseme[]) if (name !== "PP" && name !== "FF") visemes[name]! *= 1 - 0.85 * lips;
    // Shapes that would stretch the lips past natural when they pile up are scaled together.
    const total = Object.values(visemes).reduce((a, b) => a + b, 0);
    const fit = total > 1 ? 1 / total : 1;
    for (const name of ["PP", "FF", "TH", "DD", "kk", "CH", "SS", "nn", "RR", "aa", "E", "I", "O", "U"] as const) {
      this.ease(`viseme_${name}`, (visemes[name] ?? 0) * fit * 0.95, name === "PP" || name === "FF" ? 70 : 40, dt);
    }
    const open = ((visemes.aa ?? 0) + (visemes.O ?? 0) * 0.6 + (visemes.E ?? 0) * 0.5) * fit;
    this.ease("jawOpen", open * loud * 0.2, 28, dt);

    // Expression.
    if (this.time > this.smileAt) {
      this.smileBoost = this.mood === "thinking" ? 0 : between(0.1, 0.22);
      if (this.time > this.smileAt + 1.8) {
        this.smileBoost = 0;
        this.smileAt = this.time + between(5, 11);
      }
    }
    const face = FACES[this.mood];
    const mouthBusy = 1 - 0.45 * Math.min(1, total);
    for (const name of PAIRED) {
      let value = face[name] ?? 0;
      if (name === "smile") value = (value + this.smileBoost) * mouthBusy;
      if (name === "cheekSquint") value += this.smileBoost * 0.6;
      if (name === "browOuterUp") value += this.brow * 0.35;
      const shape = SHAPE[name] ?? name;
      this.ease(`${shape}Left`, value, 6, dt);
      this.ease(`${shape}Right`, value * 0.94, 6, dt);
    }
    // Brows lift on stressed syllables.
    this.brow = approach(this.brow, talking && loud > 0.86 ? 1 : 0, 5, dt);
    this.ease("browInnerUp", (face.browInnerUp ?? 0) + this.brow * 0.22, 7, dt);
    this.ease("browDownLeft", face.browDownLeft ?? 0, 5, dt);
    this.ease("mouthLeft", face.mouthLeft ?? 0, 5, dt);

    // Blink: quick close, slower open, now and then a double.
    this.blinkAt -= dt;
    if (this.blinkAt <= 0 && this.blink < 0) this.blink = 0;
    let lid = 0;
    if (this.blink >= 0) {
      this.blink += dt;
      lid = this.blink < 0.075 ? this.blink / 0.075 : Math.max(0, 1 - (this.blink - 0.105) / 0.15);
      lid = Math.min(1, lid);
      if (this.blink > 0.26) {
        this.blink = -1;
        this.blinkAt = Math.random() < 0.14 ? 0.12 : between(2.2, this.mood === "listening" ? 5.5 : 4.4);
      }
    }
    const lowered = MathUtils.clamp(-this.gaze.y * 2.2, 0, 0.5);
    for (const side of ["Left", "Right"]) {
      this.shapes.set(`eyeBlink${side}`, lid);
      this.shapes.set(`eyeLookDown${side}`, lowered * (1 - lid));
      this.shapes.set(`eyeLookUp${side}`, MathUtils.clamp(this.gaze.y * 2.2, 0, 0.6) * (1 - lid));
    }
  }

  /** Rotates a bone from its rest pose by angles about the body's own axes. */
  private turn(name: string, pitch: number, yaw: number, roll: number) {
    const bone = this.bone(name);
    q1.setFromEuler(euler.set(pitch, yaw, roll, "YXZ"));
    q2.copy(bone.parentWorld).invert();
    bone.node.quaternion.copy(q2.multiply(q1).multiply(bone.parentWorld)).multiply(bone.local);
  }

  private updateHead(dt: number) {
    const t = this.time;
    const life = this.liveliness;
    let pitch = drift(t, 1) * 0.022;
    let yaw = drift(t * 0.8, 5) * 0.05;
    let roll = drift(t * 0.7, 9) * 0.022;

    this.nod.next -= dt;
    this.nod.t += dt;
    if (this.mood === "listening") {
      roll += 0.075;
      pitch += 0.02;
      if (this.nod.next <= 0) this.nod = { t: 0, size: between(0.05, 0.085), next: between(2.4, 5) };
    } else if (this.mood === "thinking") {
      roll -= 0.09;
      yaw += 0.13;
      pitch -= 0.05;
    } else if (this.mood === "speaking") {
      yaw += drift(t * 1.7, 3) * 0.07;
      roll += drift(t * 1.4, 7) * 0.04;
      pitch += (this.energy - 0.5) * 0.045;
      if (this.nod.next <= 0) this.nod = { t: 0, size: between(0.035, 0.07), next: between(2.2, 4.6) };
    } else if (this.mood === "greeting") {
      roll += 0.06 * Math.sin(Math.min(this.moodTime, 3) * 1.6);
      pitch += 0.05 * Math.exp(-((this.moodTime - 0.7) ** 2) * 6);
    }
    if (this.nod.t < 1.1) pitch += Math.sin((this.nod.t / 1.1) * Math.PI * 2) * this.nod.size * (1 - this.nod.t / 1.1) * 1.4;

    this.head.x = approach(this.head.x, pitch * life, 7, dt);
    this.head.y = approach(this.head.y, yaw * life, 4, dt);
    this.head.z = approach(this.head.z, roll * life, 4, dt);
    this.turn("Neck", this.head.x * 0.4, this.head.y * 0.4, this.head.z * 0.4);
    this.turn("Head", this.head.x * 0.6, this.head.y * 0.6, this.head.z * 0.6);

    // Breathing lifts the chest; the body sways a touch with the head.
    const breath = Math.sin(t * 1.45) * life;
    this.turn("Spine", 0, this.head.y * 0.12, drift(t * 0.5, 2) * 0.01 * life);
    this.turn("Spine1", -0.006 * breath, this.head.y * 0.1, 0);
    this.turn("Spine2", -0.012 * breath, 0, 0);
    this.turn("LeftShoulder", 0, 0, 0.014 * breath);
    this.turn("RightShoulder", 0, 0, -0.014 * breath);

    // Eyes hold the viewer's gaze, with small saccades; thinking looks up and away.
    this.gaze.next -= dt;
    if (this.gaze.next <= 0) {
      const away = this.mood === "thinking";
      const glance = !away && this.mood !== "listening" && Math.random() < 0.16;
      this.gaze.tx = away ? between(0.12, 0.3) : glance ? between(-0.16, 0.16) : between(-0.025, 0.025);
      this.gaze.ty = away ? between(0.1, 0.2) : glance ? between(-0.08, 0.05) : between(-0.018, 0.018);
      this.gaze.next = glance ? between(0.4, 0.8) : between(0.7, 2.4);
    }
    this.gaze.x = approach(this.gaze.x, this.gaze.tx, 26, dt);
    this.gaze.y = approach(this.gaze.y, this.gaze.ty, 26, dt);
    const eyeYaw = MathUtils.clamp(this.gaze.x - this.head.y * 0.9, -0.38, 0.38);
    const eyePitch = MathUtils.clamp(-this.gaze.y - this.head.x * 0.8, -0.28, 0.28);
    this.turn("EyeL", eyePitch, eyeYaw, 0);
    this.turn("EyeR", eyePitch, eyeYaw, 0);
  }

  private chooseGesture() {
    const [left, right] = this.arms;
    if (this.mood === "greeting") {
      right.target = this.moodTime < 2.6 ? "wave" : "rest";
      left.target = "rest";
    } else if (this.mood === "thinking") {
      right.target = "chin";
      left.target = "rest";
    } else if (this.mood === "speaking") {
      this.gestureAt -= 1;
      const roll = Math.random();
      left.target = roll < 0.34 ? "open" : roll < 0.52 ? "offer" : "rest";
      right.target = roll < 0.18 ? "open" : roll > 0.52 && roll < 0.78 ? "open" : roll > 0.9 ? "heart" : "rest";
    } else {
      left.target = right.target = "rest";
    }
  }

  private updateArms(dt: number) {
    this.gestureAt -= dt;
    if (this.mood !== "speaking") this.chooseGesture();
    else if (this.gestureAt <= 0) {
      this.chooseGesture();
      this.gestureAt = between(1.6, 3.4);
    }
    for (const arm of this.arms) {
      const name = this.liveliness > 0 ? arm.target : "rest";
      const goal = ARMS[name] as ArmPose;
      const rate = name === "rest" ? 3.2 : 4.6;
      const k = 1 - Math.exp(-rate * dt);
      for (const part of ["upper", "fore", "hand", "palm"] as const) arm.pose[part].lerp(this.toSide(goal[part], arm.side), k).normalize();
      arm.pose.curl = approach(arm.pose.curl, goal.curl, 5, dt);

      const fore = arm.pose.fore.clone();
      const hand = arm.pose.hand.clone();
      if (name === "wave") {
        const swing = Math.sin(this.moodTime * 9.5) * 0.24 * Math.min(1, this.moodTime * 1.5);
        fore.x += swing * 0.6;
        hand.x += swing * 1.5;
      } else if (name !== "rest" && this.mood === "speaking") {
        // Beats follow the voice, so hands punctuate what she says.
        const beat = (this.energy - 0.45) * 0.16;
        fore.y += beat;
        hand.y += beat * 1.4;
        fore.x += drift(this.time * 1.9, arm.side * 3) * 0.06;
      } else {
        fore.y += Math.sin(this.time * 1.45) * 0.008;
      }
      this.poseArm(arm, fore.normalize(), hand.normalize());
    }
  }

  private poseArm(arm: Arm, fore: Vector3, hand: Vector3) {
    const [upperBone, foreBone, handBone] = arm.bones;
    const shoulderWorld = this.bodyQuaternion(upperBone.node.parent!);
    // Upper arm and forearm swing the shortest way from rest; the hand matches direction and palm.
    q1.setFromUnitVectors(arm.dirs[0], arm.pose.upper);
    const upperWorld = q1.clone().multiply(upperBone.world);
    upperBone.node.quaternion.copy(shoulderWorld.invert()).multiply(upperWorld);

    q1.setFromUnitVectors(v1.copy(arm.dirs[1]).applyQuaternion(q1), fore).multiply(q2.setFromUnitVectors(arm.dirs[0], arm.pose.upper));
    const foreSwing = q1.clone();

    frame(arm.dirs[2], arm.palm, q2).invert();
    frame(hand, arm.pose.palm, q3);
    const handSwing = q3.clone().multiply(q2);
    // Share the wrist's twist with the forearm, as the radius and ulna do.
    const twist = q3.copy(foreSwing).invert().multiply(handSwing);
    const axis = arm.dirs[1];
    const along = twist.x * axis.x + twist.y * axis.y + twist.z * axis.z;
    const twistOnly = new Quaternion(axis.x * along, axis.y * along, axis.z * along, twist.w).normalize();
    foreSwing.multiply(q3.identity().slerp(twistOnly, 0.5));

    const foreWorld = foreSwing.multiply(foreBone.world);
    foreBone.node.quaternion.copy(q3.copy(upperWorld).invert()).multiply(foreWorld);
    const handWorld = handSwing.multiply(handBone.world);
    handBone.node.quaternion.copy(q3.copy(foreWorld).invert()).multiply(handWorld);
    for (const { bone, axis: bend, amount } of arm.fingers) {
      bone.node.quaternion.copy(bone.local).multiply(q3.setFromAxisAngle(bend, arm.pose.curl * amount));
    }
  }

  /** Current orientation of a node relative to the model root, following animated parents. */
  private bodyQuaternion(node: Object3D): Quaternion {
    const out = node.quaternion.clone();
    for (let p = node.parent; p && this.bones.has(p.name) && p.parent; p = p.parent) out.premultiply(p.quaternion);
    return out;
  }
}
