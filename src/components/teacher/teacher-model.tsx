"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BackSide, BoxGeometry, Color, FrontSide, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PMREMGenerator, Scene,
  SRGBColorSpace, type Group, type Material, type Side, type Texture,
} from "three";
import { TeacherAnimator, type Mood, type Speech } from "@/lib/teacher/animator";

type Props = {
  scene: Group;
  mood: () => Mood;
  speech: () => Speech | null;
  still: boolean;
};

/** The teacher herself: materials, soft classroom light and the animation loop. */
export function TeacherModel({ scene, mood, speech, still }: Props) {
  const gl = useThree((state) => state.gl);
  const root = useThree((state) => state.scene);

  useEffect(() => {
    const environment = classroomLight(gl);
    root.environment = environment.texture;
    root.environmentIntensity = 0.5;
    return () => {
      root.environment = null;
      environment.dispose();
    };
  }, [gl, root]);

  const animator = useMemo(() => {
    dressUp(scene, gl.capabilities.getMaxAnisotropy());
    return new TeacherAnimator(scene);
  }, [scene, gl]);

  useEffect(() => {
    animator.liveliness = still ? 0 : 1;
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __teacher: { animator, scene } });
  }, [animator, scene, still]);

  useFrame((_, delta) => {
    animator.setMood(mood());
    animator.setSpeech(speech());
    animator.update(delta);
  });

  return <primitive object={scene} />;
}

function dressUp(scene: Group, anisotropy: number) {
  const made = new Map<Material, MeshPhysicalMaterial>();
  scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false; // bounds do not follow the skeleton, and she is always in view
    const base = mesh.material as MeshStandardMaterial;
    let material = made.get(base);
    if (!material) {
      material = new MeshPhysicalMaterial();
      MeshStandardMaterial.prototype.copy.call(material, base);
      material.defines = { STANDARD: "", PHYSICAL: "" };
      finish(material);
      for (const map of [material.map, material.normalMap]) if (map) map.anisotropy = Math.min(8, anisotropy);
      made.set(base, material);
      base.dispose();
    }
    mesh.material = material;
    const clear = material.name === "Lens";
    mesh.castShadow = !clear && material.name !== "Lash" && material.name !== "Eye";
    mesh.receiveShadow = !clear && material.name !== "Eye";
    if (clear) mesh.renderOrder = 2;
  });
}

function finish(material: MeshPhysicalMaterial) {
  switch (material.name) {
    case "Face":
    case "Skin":
      material.roughness = 0.46;
      material.sheen = 0.1;
      material.sheenRoughness = 0.5;
      material.sheenColor = new Color("#ff9d7a");
      softenSkin(material);
      break;
    case "Teeth":
      // Drawn as one clean row, the way animated characters have them.
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\n normal = normalize( mix( normal, vec3( 0.1, 0.35, 0.93 ), 0.85 ) );",
        );
      };
      break;
    case "Eye":
      material.roughness = 0.22;
      material.clearcoat = 1;
      material.clearcoatRoughness = 0.02;
      material.envMapIntensity = 1.5;
      break;
    case "Hair":
      material.roughness = 0.62;
      material.envMapIntensity = 0.6;
      combLight(material);
      break;
    case "Cotton":
      material.normalScale.setScalar(0.08);
      break;
    case "Knit":
    case "Rib":
      material.normalScale.setScalar(material.name === "Rib" ? 0.7 : 0.2);
      material.sheen = 0.45;
      material.sheenRoughness = 0.65;
      material.sheenColor = new Color("#ffe9b8");
      break;
    case "Lens":
      material.transparent = true;
      material.opacity = 0.05;
      material.roughness = 0.02;
      material.depthWrite = false;
      material.envMapIntensity = 2.2;
      break;
    case "Pearl":
      material.clearcoat = 1;
      material.iridescence = 0.4;
      break;
  }
}

/** Light seeps through skin: warm the band where it turns away from the lamp. */
function softenSkin(material: MeshPhysicalMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float facing = dot( normal, directionalLights[ 0 ].direction );
        float wrap = smoothstep( -0.55, 0.25, facing ) * ( 1.0 - smoothstep( 0.1, 0.6, facing ) );
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * vec3( 0.105, 0.035, 0.022 ) * wrap;
      #endif`,
    );
  };
}

/** Hair shines in bands across the strands, not in round spots (Kajiya-Kay). */
function combLight(material: MeshPhysicalMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0 && defined( USE_TANGENT )
      {
        vec3 along = normalize( vBitangent );
        float strand = dot( texture2D( map, vMapUv * vec2( 1.0, 0.12 ) ).rgb, vec3( 1.0 ) ) - 0.45;
        vec3 shiny = vec3( 0.0 );
        for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
          vec3 l = directionalLights[ i ].direction;
          vec3 h = normalize( l + geometryViewDir );
          float lit = smoothstep( -0.15, 0.5, dot( normal, l ) );
          float a = dot( normalize( along + normal * ( strand * 0.5 - 0.06 ) ), h );
          float b = dot( normalize( along + normal * ( strand * 0.7 + 0.14 ) ), h );
          float tight = pow( max( 0.0, 1.0 - a * a ), 70.0 ), wide = pow( max( 0.0, 1.0 - b * b ), 14.0 );
          shiny += directionalLights[ i ].color * lit * ( tight * vec3( 0.075, 0.062, 0.05 ) + wide * diffuseColor.rgb * 0.34 );
        }
        reflectedLight.directSpecular += shiny * smoothstep( 0.1, 0.8, vColor.g );
      }
      #endif`,
    );
  };
}

/** A small room of glowing panels, blurred into an environment map: windows for the eyes and glasses to catch. */
function classroomLight(gl: ConstructorParameters<typeof PMREMGenerator>[0]) {
  const scene = new Scene();
  const box = new BoxGeometry();
  const materials: MeshBasicMaterial[] = [];
  const panel = (color: string, power: number, position: [number, number, number], scale: [number, number, number], side: Side = FrontSide) => {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side });
    materials.push(material);
    const mesh = new Mesh(box, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    scene.add(mesh);
  };
  panel("#ece0cf", 0.85, [0, 0, 0], [12, 7, 12], BackSide);
  panel("#c9a684", 0.6, [0, -3.4, 0], [11.8, 0.1, 11.8]);
  for (const z of [-1.2, 1, 3.2]) panel("#fff4df", 9, [5.8, 1.2, z], [0.1, 3, 1.6]);
  panel("#dcebff", 3, [-5.8, 1, 2.5], [0.1, 2.4, 2.6]);
  panel("#fff1da", 2.4, [0, 3.4, 1.5], [4, 0.1, 3]);
  const generator = new PMREMGenerator(gl);
  const target = generator.fromScene(scene, 0.015);
  generator.dispose();
  box.dispose();
  materials.forEach((material) => material.dispose());
  return target;
}

export function disposeModel(scene: Group) {
  scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const material = mesh.material as MeshStandardMaterial;
    for (const map of [material.map, material.normalMap] as (Texture | null)[]) {
      if (!map) continue;
      map.dispose();
      if (map.colorSpace === SRGBColorSpace && map.image instanceof ImageBitmap) map.image.close();
    }
    material.dispose();
  });
}
