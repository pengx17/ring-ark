import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, SWAY, TRANSLUCENT } from './common.js';
import rock_07 from '../models/rock_07.glb';
import rock_09 from '../models/rock_09.glb';
import rock_face_02 from '../models/rock_face_02.glb';
import rock_moss_set_01 from '../models/rock_moss_set_01.glb';
import rock_moss_set_02 from '../models/rock_moss_set_02.glb';
import stone_01 from '../models/stone_01.glb';
import fern_02 from '../models/fern_02.glb';
import shrub_03 from '../models/shrub_03.glb';
import shrub_sorrel_01 from '../models/shrub_sorrel_01.glb';
import barrel_03 from '../models/barrel_03.glb';
import ceramic_vase_03 from '../models/ceramic_vase_03.glb';
import dead_tree_trunk from '../models/dead_tree_trunk.glb';
import chinese_tea_table from '../models/chinese_tea_table.glb';
import chinese_stool from '../models/chinese_stool.glb';
import brass_pot_01 from '../models/brass_pot_01.glb';

// scanned CC0 models (Poly Haven): baked to one geometry each, base on the ground, normalised to unit size
const SRC = { rock_07, rock_09, rock_face_02, rock_moss_set_01, rock_moss_set_02, stone_01, fern_02, shrub_03, shrub_sorrel_01, barrel_03, ceramic_vase_03, dead_tree_trunk, chinese_tea_table, chinese_stool, brass_pot_01 };
const PLANT = ['fern_02', 'shrub_03', 'shrub_sorrel_01'], PROP = ['barrel_03', 'ceramic_vase_03', 'chinese_tea_table', 'chinese_stool', 'brass_pot_01'];

export async function loadModels() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), out = {}, v = new T.Vector3();
  await Promise.all(Object.entries(SRC).map(async ([name, url]) => {
    const gltf = await loader.loadAsync(url), geos = []; let mat = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => {
      if (!o.isMesh) return; mat = mat || o.material;
      const g = new T.BufferGeometry(), src = o.geometry;
      for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const a = src.attributes[k]; if (!a) return; const f = new Float32Array(a.count * n);
        for (let i = 0; i < a.count; i++) { f[i * n] = a.getX(i); f[i * n + 1] = a.getY(i); if (n == 3) f[i * n + 2] = a.getZ(i); }
        g.setAttribute(k, new T.BufferAttribute(f, n));
      }
      if (src.index) g.setIndex(new T.BufferAttribute(new Uint32Array(src.index.array), 1));
      g.applyMatrix4(o.matrixWorld); geos.push(g);
    });
    const g = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    g.computeBoundingBox(); const b = g.boundingBox, plant = PLANT.includes(name), prop = PROP.includes(name);
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, s = plant || prop ? 1 / (b.max.y - b.min.y) : 2 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    g.translate(-cx, -b.min.y, -cz); g.scale(s, s, s); g.computeBoundingSphere();
    mat.vertexColors = false;
    if (plant) { mat.side = T.DoubleSide; mat.alphaTest = Math.max(mat.alphaTest, 0.4); mat.transparent = false; patch(mat, { key: 'mplant', vert: SWAY('.05'), light: TRANSLUCENT }); }
    else { if (!prop && name != 'dead_tree_trunk') mat.color.setRGB(0.72, 0.8, 0.76); patch(mat, { key: 'mrock' }); }
    out[name] = { geo: g, mat };
  }));
  return out;
}
