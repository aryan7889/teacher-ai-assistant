// Shrinks the exported avatar for the web: node optimize.mjs in.glb out.glb
// Needs: npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample, simplifyPrimitive, sparse, textureCompress, weld, weldPrimitive } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const [input, output] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input);

const keepRatio = { Hair: 0.5, Bands: 0.6, Teeth: 0.4, Trousers: 0.3, Buttons: 0.6 };
await doc.transform(dedup(), weld(), resample());
for (const mesh of doc.getRoot().listMeshes()) {
  const ratio = keepRatio[mesh.getName()] ?? keepRatio[mesh.getName().split(".")[0]];
  for (const prim of mesh.listPrimitives()) {
    // Only the hair shader reads tangents (they follow the strands).
    if (!mesh.getName().startsWith("Hair")) prim.setAttribute("TANGENT", null);
    // Morph normals and unused tangents are dead weight at this size.
    for (const target of prim.listTargets()) target.setAttribute("NORMAL", null);
    if (ratio && !prim.listTargets().length) {
      weldPrimitive(prim);
      simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: 0.002 });
    }
  }
}
await doc.transform(
  prune({ keepAttributes: false }),
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 86, slots: /^(?!normal)/ }),
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 92, slots: /^normal/ }),
  sparse(),
  meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 10 }),
);
await io.write(output, doc);
