import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, prune, meshopt, listTextureSlots } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import { encodeToKTX2 } from "ktx2-encoder";
import sharp from "sharp"; import fs from "node:fs";
const [src, out, cs = "2048", ns = "1024", q = "200"] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const doc = await io.read(src);
await doc.transform(dedup({ propertyTypes: ["Accessor", "Texture", "Skin"] }), prune({ keepLeaves: true }));
doc.createExtension(KHRTextureBasisu).setRequired(true);
for (const t of doc.getRoot().listTextures()) {
  const nrm = listTextureSlots(t).includes("normalTexture"); const src = sharp(Buffer.from(t.getImage())); const size = Math.min(+(nrm ? ns : cs), (await src.metadata()).width);
  const png = await src.resize(size, size, { kernel: "lanczos3" }).png().toBuffer();
  const k = await encodeToKTX2(new Uint8Array(png), { isUASTC: false, generateMipmap: true, isNormalMap: nrm, isPerceptual: !nrm, isSetKTX2SRGBTransferFunc: !nrm, qualityLevel: +q, compressionLevel: 3,
    imageDecoder: async (b) => { const { data, info } = await sharp(Buffer.from(b)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { width: info.width, height: info.height, data: new Uint8Array(data) }; } });
  t.setImage(k).setMimeType("image/ktx2"); console.log(nrm ? "normal" : "color", size, (k.length / 1024).toFixed(0), "KB");
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }));
await io.write(out, doc); console.log(out, (fs.statSync(out).size / 1024).toFixed(0), "KB", doc.getRoot().listSkins().length, "skin", doc.getRoot().listMeshes().map((m) => m.getName() + ":" + m.listPrimitives().length + "/" + m.listPrimitives()[0].listTargets().length).join(" "));
