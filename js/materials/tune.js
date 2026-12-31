// Stops depth fighting and specular sparkle, and takes the plastic sheen off matte surfaces.
const DECAL = /^(linePaint|curbRed)$/;
const MATTE = /^(road|verge|pine|bark|stone|circuitMat)/;

export function tuneMaterials(scene) {
  const tune = (m) => {
    if (m.getClassName() !== 'PBRMaterial' || m.metadata?.grass) return;
    m.enableSpecularAntiAliasing = true;
    const flat = m.metallic === 0 && m.roughness >= 0.55;
    if (MATTE.test(m.name) && (flat || m.metallicTexture && m.name !== 'circuitMat')) m.metallicF0Factor = 0.5;
    if (DECAL.test(m.name) || m.metadata?.decal) { m.zOffset = -1; m.zOffsetUnits = -4; }
  };
  // Deferred a tick so the creator has finished setting the material up.
  scene.onNewMaterialAddedObservable.add((m) => setTimeout(() => tune(m)));
  scene.materials.forEach(tune);
}
