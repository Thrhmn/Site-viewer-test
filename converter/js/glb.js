// IFC -> GLB: geometry via web-ifc, scene + export via Three.js. IFC properties go into node extras (userData).
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const val = p => { for (const k of ['NominalValue', 'LengthValue', 'AreaValue', 'VolumeValue', 'WeightValue', 'CountValue']) if (p[k] && p[k].value != null) return p[k].value; return null; };

export async function ifcToGlb({ WebIFC, data, excludeTypes, withProps, scale, log, tick, status, wasm }) {
  const api = new WebIFC.IfcAPI(); api.SetWasmPath(wasm); await api.Init();
  const id = api.OpenModel(new Uint8Array(data), { COORDINATE_TO_ORIGIN: true });
  const skip = new Set(excludeTypes.map(t => t.toUpperCase()));
  const root = new THREE.Group(); root.name = 'IFC'; root.rotation.x = -Math.PI / 2; root.scale.setScalar(scale); // IFC is Z-up, glTF is Y-up
  const mats = new Map(), groups = new Map(); let n = 0;
  try {
    api.StreamAllMeshes(id, mesh => {
      const eid = mesh.expressID, type = api.GetNameFromTypeCode(api.GetLineType(id, eid));
      if (skip.has(type.toUpperCase())) return;
      let g = groups.get(eid);
      if (!g) { g = new THREE.Group(); g.userData = { ifcType: type, expressID: eid }; groups.set(eid, g); root.add(g); }
      const geoms = mesh.geometries;
      for (let i = 0; i < geoms.size(); i++) {
        const pg = geoms.get(i), geo = api.GetGeometry(id, pg.geometryExpressID);
        const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), ix = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
        const cnt = v.length / 6, pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3);
        for (let k = 0; k < cnt; k++) { pos.set(v.subarray(k * 6, k * 6 + 3), k * 3); nor.set(v.subarray(k * 6 + 3, k * 6 + 6), k * 3); }
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        bg.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
        bg.applyMatrix4(new THREE.Matrix4().fromArray(pg.flatTransformation));
        const c = pg.color, key = [c.x, c.y, c.z, c.w].map(x => x.toFixed(3)).join();
        let m = mats.get(key);
        if (!m) { m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(c.x, c.y, c.z, THREE.SRGBColorSpace), opacity: c.w, transparent: c.w < 1, side: THREE.DoubleSide, metalness: 0, roughness: 0.8 }); m.name = 'mat' + mats.size; mats.set(key, m); }
        g.add(new THREE.Mesh(bg, m)); geo.delete();
      }
      if (++n % 500 === 0) log(`${n} elements read…`);
    });
    log(`${groups.size} elements with geometry. Reading names${withProps ? ' and properties' : ''}…`); status('Reading element data…'); await tick();
    if (!groups.size) throw new Error('No geometry found in this IFC (check "Exclude types").');
    let i = 0;
    for (const [eid, g] of groups) {
      try {
        const line = api.GetLine(id, eid);
        g.name = (line.Name && line.Name.value) || g.userData.ifcType;
        if (line.GlobalId) g.userData.GlobalId = line.GlobalId.value;
        if (withProps) {
          const sets = await api.properties.getPropertySets(id, eid, true), out = {};
          for (const ps of sets || []) {
            const items = ps.HasProperties || ps.Quantities || [], o = {};
            for (const p of items) { const v = val(p); if (p.Name && v != null) o[p.Name.value] = v; }
            if (Object.keys(o).length) out[(ps.Name && ps.Name.value) || 'Properties'] = o;
          }
          if (Object.keys(out).length) g.userData.properties = out;
        }
      } catch (e) { /* element without readable data: keep geometry and type */ }
      if (++i % 200 === 0) { log(`${i}/${groups.size} elements…`); await tick(); }
    }
  } finally { api.CloseModel(id); }
  status('Writing GLB…'); await tick();
  const glb = await new GLTFExporter().parseAsync(root, { binary: true });
  root.traverse(o => o.isMesh && o.geometry.dispose()); mats.forEach(m => m.dispose());
  return glb;
}
