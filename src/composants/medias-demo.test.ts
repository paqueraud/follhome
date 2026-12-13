import { describe, expect, it } from 'vitest';
import { creerGlbDemo, PHOTOS_DEMO } from '../../fixtures/medias-demo.ts';

interface Gltf {
  asset: { version: string };
  scenes: { nodes: number[] }[];
  nodes: { mesh: number }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  materials: { pbrMetallicRoughness: { baseColorFactor: number[] } }[];
  accessors: {
    bufferView: number;
    componentType: number;
    count: number;
    type: string;
    min?: number[];
    max?: number[];
  }[];
  bufferViews: { buffer: number; byteOffset: number; byteLength: number; target: number }[];
  buffers: { byteLength: number }[];
}

const TAILLE_COMPOSANTE: Record<number, number> = { 5126: 4, 5123: 2 };
const NB_COMPOSANTES: Record<string, number> = { SCALAR: 1, VEC3: 3 };

function lire(glb: ArrayBuffer) {
  const dv = new DataView(glb);
  const tailleJson = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, tailleJson))) as Gltf;
  const debutBin = 20 + tailleJson;
  return { dv, tailleJson, json, debutBin, tailleBin: dv.getUint32(debutBin, true) };
}

describe('creerGlbDemo', () => {
  const glb = creerGlbDemo();
  const { dv, tailleJson, json, debutBin, tailleBin } = lire(glb);

  it('a un en-tête GLB 2.0 cohérent', () => {
    expect(new TextDecoder().decode(new Uint8Array(glb, 0, 4))).toBe('glTF');
    expect(dv.getUint32(4, true)).toBe(2);
    expect(dv.getUint32(8, true)).toBe(glb.byteLength);
    expect(glb.byteLength % 4).toBe(0);
  });

  it('a un chunk JSON puis un chunk BIN alignés sur 4 octets', () => {
    expect(dv.getUint32(16, true)).toBe(0x4e4f534a);
    expect(tailleJson % 4).toBe(0);
    expect(dv.getUint32(debutBin + 4, true)).toBe(0x004e4942);
    expect(tailleBin % 4).toBe(0);
    expect(debutBin + 8 + tailleBin).toBe(glb.byteLength);
  });

  it('décrit une scène glTF 2.0 dont les accesseurs tiennent dans le tampon', () => {
    expect(json.asset.version).toBe('2.0');
    expect(json.buffers[0]?.byteLength).toBe(tailleBin);
    expect(json.materials.length).toBeGreaterThanOrEqual(3);
    expect(json.scenes[0]?.nodes.length).toBe(json.nodes.length);

    for (const vue of json.bufferViews) {
      expect(vue.byteOffset % 4).toBe(0);
      expect(vue.byteOffset + vue.byteLength).toBeLessThanOrEqual(tailleBin);
    }
    for (const acc of json.accessors) {
      const vue = json.bufferViews[acc.bufferView];
      expect(vue).toBeDefined();
      const octets =
        acc.count * (NB_COMPOSANTES[acc.type] ?? 0) * (TAILLE_COMPOSANTE[acc.componentType] ?? 0);
      expect(octets).toBe(vue?.byteLength);
    }
  });

  it('a des primitives valides : indices dans les bornes, normales unitaires, min/max exacts', () => {
    for (const mesh of json.meshes) {
      for (const prim of mesh.primitives) {
        const pos = json.accessors[prim.attributes.POSITION ?? -1];
        const nor = json.accessors[prim.attributes.NORMAL ?? -1];
        const ind = json.accessors[prim.indices];
        expect(pos && nor && ind).toBeTruthy();
        if (!pos || !nor || !ind) continue;
        expect(nor.count).toBe(pos.count);
        expect(ind.count % 3).toBe(0);
        expect(json.materials[prim.material]).toBeDefined();

        const vueInd = json.bufferViews[ind.bufferView]!;
        for (let k = 0; k < ind.count; k++) {
          expect(dv.getUint16(debutBin + 8 + vueInd.byteOffset + k * 2, true)).toBeLessThan(pos.count);
        }
        const vueNor = json.bufferViews[nor.bufferView]!;
        for (let k = 0; k < nor.count; k++) {
          const o = debutBin + 8 + vueNor.byteOffset + k * 12;
          const l = Math.hypot(
            dv.getFloat32(o, true),
            dv.getFloat32(o + 4, true),
            dv.getFloat32(o + 8, true),
          );
          expect(l).toBeCloseTo(1, 5);
        }
        const vuePos = json.bufferViews[pos.bufferView]!;
        const min = [Infinity, Infinity, Infinity];
        const max = [-Infinity, -Infinity, -Infinity];
        for (let k = 0; k < pos.count * 3; k++) {
          const v = dv.getFloat32(debutBin + 8 + vuePos.byteOffset + k * 4, true);
          min[k % 3] = Math.min(min[k % 3]!, v);
          max[k % 3] = Math.max(max[k % 3]!, v);
        }
        expect(pos.min).toEqual(min);
        expect(pos.max).toEqual(max);
      }
    }
  });
});

describe('PHOTOS_DEMO', () => {
  it('fournit des illustrations « avant » et des idées de travaux', () => {
    expect(PHOTOS_DEMO['photos-avant']).toHaveLength(4);
    expect(PHOTOS_DEMO['photos-travaux']).toHaveLength(3);
  });

  it('contient des SVG bien formés, sans texte, aux identifiants uniques', () => {
    const toutes = [...PHOTOS_DEMO['photos-avant'], ...PHOTOS_DEMO['photos-travaux']];
    const ids = new Set<string>();
    for (const { nom, svg } of toutes) {
      expect(nom).toMatch(/^[a-z0-9-]+\.svg$/);
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
      expect(doc.documentElement.tagName).toBe('svg');
      expect(doc.getElementsByTagName('text')).toHaveLength(0);
      for (const el of Array.from(doc.querySelectorAll('[id]'))) {
        expect(ids.has(el.id)).toBe(false);
        ids.add(el.id);
      }
      for (const ref of svg.matchAll(/url\(#([^)]+)\)/g)) {
        expect(doc.getElementById(ref[1]!)).not.toBeNull();
      }
    }
  });
});
