import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, reorder, simplify } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [surfaceSource, atlasSource, output] = process.argv.slice(2);
if (!surfaceSource || !atlasSource || !output) {
  throw new Error('Usage: node export-body-model.mjs <anatomy-male.glb> <ecorche.glb> <output-directory>');
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

await mkdir(output, { recursive: true });
for (const layer of [
  { input: surfaceSource, file: 'body-aligned.glb', keep: (node) => node.getName() === 'skin' },
  { input: atlasSource, file: 'skeleton-ecorche.glb', keep: (node) => node.getExtras().layer === 'skeleton' },
  { input: atlasSource, file: 'muscles-ecorche.glb', keep: (node) => node.getExtras().layer?.endsWith('muscles') },
]) {
  const model = await io.read(layer.input);
  for (const node of model.getRoot().listNodes()) {
    if (node.getMesh() && !layer.keep(node)) node.dispose();
  }
  if (layer.input === atlasSource) {
    await model.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.006 }));
  }
  await model.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }));
  model.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(join(output, layer.file), model);
}
