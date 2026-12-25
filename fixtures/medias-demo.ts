// Médias de démonstration, entièrement générés par du code (aucun fichier binaire dans le dépôt).
// - creerGlbDemo() : petite maison stylisée au format GLB 2.0 (glTF binaire), écrite à la main.
// - PHOTOS_DEMO : illustrations SVG fictives (formes simples, aucun texte, aucun lieu réel).

// ---------------------------------------------------------------------------
// Maquette 3D
// ---------------------------------------------------------------------------

type Vec3 = readonly [number, number, number];

/** Géométrie d'un matériau : sommets à normales plates (chaque face a ses propres sommets). */
class Geometrie {
  readonly positions: number[] = [];
  readonly normales: number[] = [];
  readonly indices: number[] = [];

  /**
   * Ajoute un polygone convexe plan. `exterieur` indique le côté visible :
   * l'ordre des sommets est corrigé pour que la face soit dans le sens direct vue de ce côté.
   */
  polygone(points: Vec3[], exterieur: Vec3): void {
    const [a, b, c] = points;
    if (!a || !b || !c) throw new Error('Un polygone demande au moins trois sommets.');
    let n = normaliser(produitVectoriel(soustraire(b, a), soustraire(c, a)));
    let pts = points;
    if (scalaire(n, exterieur) < 0) {
      pts = [...points].reverse();
      n = [-n[0], -n[1], -n[2]];
    }
    const base = this.positions.length / 3;
    for (const p of pts) {
      this.positions.push(p[0], p[1], p[2]);
      this.normales.push(n[0], n[1], n[2]);
    }
    for (let i = 1; i < pts.length - 1; i++) this.indices.push(base, base + i, base + i + 1);
  }

  /** Pavé aligné sur les axes, de coin minimal `min` à coin maximal `max`. */
  pave(min: Vec3, max: Vec3): void {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    this.polygone(
      [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      [0, 0, 1],
    );
    this.polygone(
      [
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y0, z0],
      ],
      [0, 0, -1],
    );
    this.polygone(
      [
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x1, y0, z1],
      ],
      [1, 0, 0],
    );
    this.polygone(
      [
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
      ],
      [-1, 0, 0],
    );
    this.polygone(
      [
        [x0, y1, z0],
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
      ],
      [0, 1, 0],
    );
    this.polygone(
      [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
      ],
      [0, -1, 0],
    );
  }
}

function soustraire(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function produitVectoriel(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function scalaire(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function normaliser(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

interface PartieMaison {
  nom: string;
  geometrie: Geometrie;
  materiau: {
    nom: string;
    couleur: [number, number, number, number];
    rugosite: number;
    doubleFace?: boolean;
  };
}

/** Construit les parties de la maison (unités en mètres, Y vers le haut, façade vers +Z). */
function construireMaison(): PartieMaison[] {
  const L = 3; // demi-largeur du corps
  const P = 2; // demi-profondeur du corps
  const H = 3; // hauteur des murs
  const faitage = 4.6; // hauteur du faîtage
  const debord = 0.35; // débord du toit
  const egout = 2.85; // hauteur de l'égout (bas du toit)

  const murs = new Geometrie();
  murs.pave([-L, 0, -P], [L, H, P]);
  // Pignons : triangles de mur entre le haut du corps et le toit.
  const sommetPignon = faitage - 0.08;
  murs.polygone(
    [
      [L, H, -P],
      [L, H, P],
      [L, sommetPignon, 0],
    ],
    [1, 0, 0],
  );
  murs.polygone(
    [
      [-L, H, -P],
      [-L, H, P],
      [-L, sommetPignon, 0],
    ],
    [-1, 0, 0],
  );
  // Soubassement légèrement plus large.
  murs.pave([-L - 0.08, 0, -P - 0.08], [L + 0.08, 0.3, P + 0.08]);

  const toit = new Geometrie();
  const xr = L + debord;
  const zr = P + debord + 0.05;
  // Deux pans (avant et arrière), visibles des deux côtés.
  toit.polygone(
    [
      [-xr, egout, zr],
      [xr, egout, zr],
      [xr, faitage, 0],
      [-xr, faitage, 0],
    ],
    [0, zr, faitage - egout],
  );
  toit.polygone(
    [
      [-xr, egout, -zr],
      [-xr, faitage, 0],
      [xr, faitage, 0],
      [xr, egout, -zr],
    ],
    [0, zr, -(faitage - egout)],
  );
  // Cheminée.
  toit.pave([1.4, 3.4, -1.3], [1.95, 5.1, -0.75]);

  const bois = new Geometrie();
  bois.pave([-0.5, 0.3, P], [0.5, 2.35, P + 0.07]); // porte
  bois.pave([-0.75, 0, P + 0.08], [0.75, 0.3, P + 0.7]); // marche

  const vitres = new Geometrie();
  vitres.pave([-2.35, 1.2, P], [-1.25, 2.3, P + 0.05]);
  vitres.pave([1.25, 1.2, P], [2.35, 2.3, P + 0.05]);
  vitres.pave([-0.6, 1.2, -P - 0.05], [0.6, 2.3, -P]);
  vitres.pave([L, 1.2, -0.6], [L + 0.05, 2.3, 0.6]);

  return [
    {
      nom: 'Murs',
      geometrie: murs,
      materiau: { nom: 'Enduit clair', couleur: [0.93, 0.89, 0.82, 1], rugosite: 0.9 },
    },
    {
      nom: 'Toit',
      geometrie: toit,
      materiau: { nom: 'Tuile terre cuite', couleur: [0.66, 0.27, 0.16, 1], rugosite: 0.7, doubleFace: true },
    },
    {
      nom: 'Menuiseries',
      geometrie: bois,
      materiau: { nom: 'Bois', couleur: [0.45, 0.29, 0.16, 1], rugosite: 0.6 },
    },
    {
      nom: 'Vitres',
      geometrie: vitres,
      materiau: { nom: 'Verre', couleur: [0.45, 0.62, 0.75, 1], rugosite: 0.15 },
    },
  ];
}

const aligner4 = (n: number) => (n + 3) & ~3;

const GLB_MAGIC = 0x46546c67; // « glTF »
const CHUNK_JSON = 0x4e4f534a; // « JSON »
const CHUNK_BIN = 0x004e4942; // « BIN\0 »
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;

/** Renvoie le contenu d'un fichier GLB 2.0 valide représentant une petite maison. */
export function creerGlbDemo(): ArrayBuffer {
  const parties = construireMaison();

  // 1. Disposition du tampon binaire : pour chaque partie, positions, normales, indices.
  const morceaux: { octets: Uint8Array; decalage: number }[] = [];
  let taille = 0;
  const ajouter = (octets: Uint8Array): number => {
    const decalage = taille;
    morceaux.push({ octets, decalage });
    taille = aligner4(taille + octets.byteLength);
    return decalage;
  };

  const bufferViews: Record<string, unknown>[] = [];
  const accessors: Record<string, unknown>[] = [];
  const meshes: Record<string, unknown>[] = [];
  const materials: Record<string, unknown>[] = [];
  const nodes: Record<string, unknown>[] = [];

  parties.forEach((partie, i) => {
    const g = partie.geometrie;
    const nbSommets = g.positions.length / 3;
    if (nbSommets > 0xffff) throw new Error('Trop de sommets pour des indices 16 bits.');

    const positions = new Float32Array(g.positions);
    const normales = new Float32Array(g.normales);
    const indices = new Uint16Array(g.indices);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < positions.length; k++) {
      const axe = k % 3;
      const v = positions[k] ?? 0;
      min[axe] = Math.min(min[axe] ?? Infinity, v);
      max[axe] = Math.max(max[axe] ?? -Infinity, v);
    }

    const vue = (octets: Uint8Array, cible: number) => {
      bufferViews.push({
        buffer: 0,
        byteOffset: ajouter(octets),
        byteLength: octets.byteLength,
        target: cible,
      });
      return bufferViews.length - 1;
    };
    const vuePos = vue(new Uint8Array(positions.buffer), ARRAY_BUFFER);
    const vueNorm = vue(new Uint8Array(normales.buffer), ARRAY_BUFFER);
    const vueInd = vue(new Uint8Array(indices.buffer), ELEMENT_ARRAY_BUFFER);

    accessors.push({ bufferView: vuePos, componentType: FLOAT, count: nbSommets, type: 'VEC3', min, max });
    accessors.push({ bufferView: vueNorm, componentType: FLOAT, count: nbSommets, type: 'VEC3' });
    accessors.push({
      bufferView: vueInd,
      componentType: UNSIGNED_SHORT,
      count: indices.length,
      type: 'SCALAR',
    });
    const a = accessors.length - 3;

    materials.push({
      name: partie.materiau.nom,
      pbrMetallicRoughness: {
        baseColorFactor: partie.materiau.couleur,
        metallicFactor: 0,
        roughnessFactor: partie.materiau.rugosite,
      },
      ...(partie.materiau.doubleFace ? { doubleSided: true } : {}),
    });
    meshes.push({
      name: partie.nom,
      primitives: [{ attributes: { POSITION: a, NORMAL: a + 1 }, indices: a + 2, material: i, mode: 4 }],
    });
    nodes.push({ name: partie.nom, mesh: i });
  });

  const gltf = {
    asset: { version: '2.0', generator: 'FollHome – maquette de démonstration générée' },
    scene: 0,
    scenes: [{ name: 'Maison de démonstration', nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: taille }],
  };

  // 2. Chunk JSON, complété par des espaces jusqu'à un multiple de 4 octets.
  const jsonBrut = new TextEncoder().encode(JSON.stringify(gltf));
  const tailleJson = aligner4(jsonBrut.byteLength);
  const tailleTotale = 12 + 8 + tailleJson + 8 + taille;

  const sortie = new ArrayBuffer(tailleTotale);
  const dv = new DataView(sortie);
  const octets = new Uint8Array(sortie);

  dv.setUint32(0, GLB_MAGIC, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, tailleTotale, true);

  dv.setUint32(12, tailleJson, true);
  dv.setUint32(16, CHUNK_JSON, true);
  octets.fill(0x20, 20, 20 + tailleJson);
  octets.set(jsonBrut, 20);

  // 3. Chunk binaire, complété par des zéros (le tampon est déjà à zéro).
  const debutBin = 20 + tailleJson;
  dv.setUint32(debutBin, taille, true);
  dv.setUint32(debutBin + 4, CHUNK_BIN, true);
  for (const m of morceaux) octets.set(m.octets, debutBin + 8 + m.decalage);

  return sortie;
}

// ---------------------------------------------------------------------------
// Illustrations SVG
// ---------------------------------------------------------------------------

export interface PhotoDemo {
  nom: string;
  svg: string;
}

/** Enveloppe commune ; `p` préfixe les identifiants de dégradés pour éviter les collisions. */
function svg(p: string, defs: string, corps: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">` +
    `<defs>${defs.replaceAll('#P', `#${p}`).replaceAll('id="P', `id="${p}`)}</defs>` +
    corps.replaceAll('url(#P', `url(#${p}`) +
    `</svg>`
  );
}

const ciel = (haut: string, bas: string) =>
  `<linearGradient id="Pciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${haut}"/><stop offset="1" stop-color="${bas}"/></linearGradient>`;

const facade = svg(
  'fa',
  ciel('#7fb3e0', '#e4f1fb') +
    `<linearGradient id="Pherbe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc277"/><stop offset="1" stop-color="#5b9a4a"/></linearGradient>` +
    `<linearGradient id="Ptoit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c0583a"/><stop offset="1" stop-color="#94402a"/></linearGradient>`,
  `<rect width="400" height="300" fill="url(#Pciel)"/>` +
    `<circle cx="330" cy="60" r="26" fill="#fff4c2"/>` +
    `<rect y="220" width="400" height="80" fill="url(#Pherbe)"/>` +
    `<rect x="110" y="120" width="180" height="110" fill="#efe6d6"/>` +
    `<polygon points="95,125 200,60 305,125" fill="url(#Ptoit)"/>` +
    `<rect x="245" y="70" width="18" height="32" fill="#8a3b26"/>` +
    `<rect x="182" y="165" width="36" height="65" rx="3" fill="#7a4e2c"/>` +
    `<rect x="128" y="145" width="38" height="34" fill="#8fb4cf" stroke="#fff" stroke-width="3"/>` +
    `<rect x="234" y="145" width="38" height="34" fill="#8fb4cf" stroke="#fff" stroke-width="3"/>` +
    `<ellipse cx="60" cy="215" rx="34" ry="40" fill="#4f8a3f"/><rect x="56" y="230" width="8" height="25" fill="#6b4a2e"/>`,
);

const jardin = svg(
  'ja',
  ciel('#a5cdee', '#f2f8fc') +
    `<linearGradient id="Pherbe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd07f"/><stop offset="1" stop-color="#4f8f3d"/></linearGradient>`,
  `<rect width="400" height="300" fill="url(#Pciel)"/>` +
    `<path d="M0 170 Q100 140 200 165 T400 155 V300 H0Z" fill="url(#Pherbe)"/>` +
    `<path d="M170 300 Q200 230 215 170 L228 170 Q225 240 250 300Z" fill="#d9c7a3"/>` +
    `<ellipse cx="90" cy="150" rx="45" ry="55" fill="#3f7d34"/><rect x="85" y="185" width="10" height="35" fill="#6b4a2e"/>` +
    `<ellipse cx="320" cy="140" rx="38" ry="48" fill="#4c8c3c"/><rect x="315" y="172" width="10" height="35" fill="#6b4a2e"/>` +
    `<g fill="#f2a7c3"><circle cx="60" cy="250" r="7"/><circle cx="80" cy="262" r="6"/><circle cx="45" cy="268" r="6"/></g>` +
    `<g fill="#f6d55c"><circle cx="330" cy="255" r="7"/><circle cx="350" cy="268" r="6"/><circle cx="312" cy="270" r="6"/></g>` +
    `<rect x="0" y="178" width="400" height="6" fill="#c9b18a" opacity="0.7"/>`,
);

const salon = svg(
  'sa',
  `<linearGradient id="Pmur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4ede2"/><stop offset="1" stop-color="#e6dac6"/></linearGradient>` +
    `<linearGradient id="Pjour" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe6f7"/><stop offset="1" stop-color="#9cc6e6"/></linearGradient>`,
  `<rect width="400" height="300" fill="url(#Pmur)"/>` +
    `<rect y="225" width="400" height="75" fill="#b98e62"/>` +
    `<rect x="240" y="50" width="110" height="120" fill="url(#Pjour)" stroke="#fff" stroke-width="6"/>` +
    `<line x1="295" y1="50" x2="295" y2="170" stroke="#fff" stroke-width="4"/>` +
    `<rect x="40" y="160" width="170" height="55" rx="14" fill="#5f7f95"/>` +
    `<rect x="50" y="130" width="150" height="45" rx="12" fill="#6e90a7"/>` +
    `<rect x="40" y="210" width="10" height="16" fill="#4a3a2a"/><rect x="200" y="210" width="10" height="16" fill="#4a3a2a"/>` +
    `<ellipse cx="130" cy="262" rx="70" ry="12" fill="#d8c3a0"/>` +
    `<rect x="255" y="190" width="70" height="40" rx="4" fill="#8a6440"/>` +
    `<path d="M370 225 V140 M370 140 Q350 120 360 100 M370 140 Q390 118 382 98" stroke="#3f7d34" stroke-width="6" fill="none"/>` +
    `<rect x="357" y="205" width="26" height="22" rx="3" fill="#c46f4b"/>`,
);

const cuisine = svg(
  'cu',
  `<linearGradient id="Pmur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efe9dc"/><stop offset="1" stop-color="#ddd3c0"/></linearGradient>`,
  `<rect width="400" height="300" fill="url(#Pmur)"/>` +
    `<rect y="240" width="400" height="60" fill="#a7a39b"/>` +
    `<rect x="30" y="40" width="340" height="60" fill="#c9b79a"/>` +
    `<g stroke="#a8946f" stroke-width="2"><line x1="115" y1="40" x2="115" y2="100"/><line x1="200" y1="40" x2="200" y2="100"/><line x1="285" y1="40" x2="285" y2="100"/></g>` +
    `<rect x="30" y="160" width="340" height="80" fill="#c9b79a"/>` +
    `<rect x="25" y="150" width="350" height="12" fill="#8b7f6e"/>` +
    `<rect x="160" y="168" width="80" height="66" fill="#3e3e3e"/><rect x="168" y="182" width="64" height="40" fill="#5a5a5a"/>` +
    `<rect x="60" y="120" width="60" height="30" rx="4" fill="#bfc7cc"/>` +
    `<circle cx="300" cy="138" r="12" fill="#d0d6da"/>`,
);

const cuisineRenovee = svg(
  'cr',
  `<linearGradient id="Pmur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfaf7"/><stop offset="1" stop-color="#ece8e0"/></linearGradient>` +
    `<linearGradient id="Plot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f5d62"/><stop offset="1" stop-color="#3f7a80"/></linearGradient>`,
  `<rect width="400" height="300" fill="url(#Pmur)"/>` +
    `<rect y="245" width="400" height="55" fill="#c8b296"/>` +
    `<rect x="30" y="45" width="200" height="55" rx="4" fill="url(#Plot)"/>` +
    `<rect x="250" y="40" width="120" height="70" fill="#d7ecf8" stroke="#2f5d62" stroke-width="5"/>` +
    `<rect x="30" y="165" width="340" height="80" rx="4" fill="url(#Plot)"/>` +
    `<rect x="25" y="155" width="350" height="12" rx="3" fill="#f1efe9" stroke="#d5d0c5"/>` +
    `<g fill="#e0b25c"><rect x="70" y="190" width="30" height="4" rx="2"/><rect x="160" y="190" width="30" height="4" rx="2"/><rect x="250" y="190" width="30" height="4" rx="2"/></g>` +
    `<g stroke="#e0b25c" stroke-width="3"><line x1="120" y1="0" x2="120" y2="125"/><line x1="280" y1="0" x2="280" y2="125"/></g>` +
    `<circle cx="120" cy="132" r="10" fill="#f6dd9b"/><circle cx="280" cy="132" r="10" fill="#f6dd9b"/>` +
    `<path d="M330 155 V120 Q345 100 340 85" stroke="#4f8a3f" stroke-width="5" fill="none"/>`,
);

const salleDeBain = svg(
  'sb',
  `<linearGradient id="Pmur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef5f7"/><stop offset="1" stop-color="#d6e6ea"/></linearGradient>` +
    `<linearGradient id="Pverre" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.7"/><stop offset="1" stop-color="#bfe0ea" stop-opacity="0.4"/></linearGradient>`,
  `<rect width="400" height="300" fill="url(#Pmur)"/>` +
    `<g stroke="#c4d8de" stroke-width="1.5">` +
    Array.from({ length: 9 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="250"/>`).join('') +
    Array.from({ length: 5 }, (_, i) => `<line x1="0" y1="${i * 50}" x2="400" y2="${i * 50}"/>`).join('') +
    `</g>` +
    `<rect y="250" width="400" height="50" fill="#9aa6ab"/>` +
    `<rect x="240" y="40" width="130" height="210" fill="url(#Pverre)" stroke="#9fb7bf" stroke-width="3"/>` +
    `<rect x="300" y="55" width="8" height="30" fill="#8a949a"/><circle cx="304" cy="92" r="14" fill="#8a949a"/>` +
    `<rect x="40" y="170" width="150" height="45" rx="6" fill="#ffffff" stroke="#c8d3d7"/>` +
    `<rect x="45" y="215" width="140" height="35" fill="#7d6247"/>` +
    `<ellipse cx="115" cy="80" rx="45" ry="55" fill="#dcecf2" stroke="#b9a07e" stroke-width="5"/>`,
);

const terrasse = svg(
  'te',
  ciel('#f6c38b', '#fbe9d2') +
    `<linearGradient id="Plame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8875a"/><stop offset="1" stop-color="#8f6340"/></linearGradient>`,
  `<rect width="400" height="300" fill="url(#Pciel)"/>` +
    `<circle cx="300" cy="110" r="34" fill="#fff0c9"/>` +
    `<path d="M0 170 Q120 150 230 168 T400 160 V200 H0Z" fill="#6ea35b"/>` +
    `<polygon points="0,200 400,200 400,300 0,300" fill="url(#Plame)"/>` +
    `<g stroke="#7a5233" stroke-width="2">` +
    Array.from(
      { length: 6 },
      (_, i) => `<line x1="0" y1="${210 + i * 16}" x2="400" y2="${210 + i * 16}"/>`,
    ).join('') +
    `</g>` +
    `<path d="M110 120 L190 120 L150 95Z" fill="#e8e1d4"/><rect x="148" y="120" width="4" height="100" fill="#6b6b6b"/>` +
    `<ellipse cx="150" cy="222" rx="42" ry="8" fill="#ece6da"/><rect x="146" y="222" width="8" height="30" fill="#6b6b6b"/>` +
    `<rect x="70" y="225" width="30" height="35" rx="4" fill="#3f6c7a"/><rect x="200" y="225" width="30" height="35" rx="4" fill="#3f6c7a"/>` +
    `<rect x="330" y="210" width="34" height="40" rx="4" fill="#c46f4b"/><ellipse cx="347" cy="200" rx="22" ry="26" fill="#4f8a3f"/>`,
);

export const PHOTOS_DEMO: Record<'photos-avant' | 'photos-travaux', PhotoDemo[]> = {
  'photos-avant': [
    { nom: 'facade.svg', svg: facade },
    { nom: 'jardin.svg', svg: jardin },
    { nom: 'salon.svg', svg: salon },
    { nom: 'cuisine.svg', svg: cuisine },
  ],
  'photos-travaux': [
    { nom: 'idee-cuisine-renovee.svg', svg: cuisineRenovee },
    { nom: 'idee-salle-de-bain.svg', svg: salleDeBain },
    { nom: 'idee-terrasse.svg', svg: terrasse },
  ],
};

/** Panorama fictif (4:1) : une pièce vue sur toute sa largeur. */
const panorama =
  `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="400" viewBox="0 0 1600 400">` +
  `<defs><linearGradient id="Nmur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4ede1"/><stop offset="1" stop-color="#e2d6c3"/></linearGradient></defs>` +
  `<rect width="1600" height="400" fill="url(#Nmur)"/>` +
  `<rect y="300" width="1600" height="100" fill="#a77b52"/>` +
  `<g stroke="#8c6340" stroke-width="2">` +
  Array.from({ length: 33 }, (_, i) => `<line x1="${i * 50}" y1="300" x2="${i * 50 - 30}" y2="400"/>`).join(
    '',
  ) +
  `</g>` +
  [200, 600, 1000, 1400]
    .map(
      (x, i) =>
        `<rect x="${x - 70}" y="70" width="140" height="170" fill="#9cc6e0" stroke="#fff" stroke-width="10"/>` +
        `<line x1="${x}" y1="70" x2="${x}" y2="240" stroke="#fff" stroke-width="6"/>` +
        `<text x="${x}" y="280" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#6b5a45">${
          ['Nord', 'Est', 'Sud', 'Ouest'][i]
        }</text>`,
    )
    .join('') +
  `<rect x="760" y="210" width="80" height="90" fill="#7a5a3c"/>` +
  `</svg>`;

/** Médias fictifs de la rubrique « Visite ». */
export const VISITE_DEMO: PhotoDemo[] = [
  { nom: 'Panorama 2026-01-10 10-15-00 – séjour.svg', svg: panorama },
  { nom: 'Visite 2026-01-10 10-20-00 – photo.svg', svg: facade },
  { nom: 'Visite 2026-01-17 15-02-00 – photo.svg', svg: jardin },
];

// ---------------------------------------------------------------------------
// Rubrique générique fictive : « photos-plans » (dossier créé à la main dans Drive)
// ---------------------------------------------------------------------------

/** Plan de rez-de-chaussée fictif : pièces en traits, cotes inventées. */
const planRdc =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">` +
  `<rect width="400" height="300" fill="#f7f9fb"/>` +
  `<g stroke="#c9d5df" stroke-width="1">` +
  Array.from({ length: 21 }, (_, i) => `<line x1="${i * 20}" y1="0" x2="${i * 20}" y2="300"/>`).join('') +
  Array.from({ length: 16 }, (_, i) => `<line x1="0" y1="${i * 20}" x2="400" y2="${i * 20}"/>`).join('') +
  `</g>` +
  `<g fill="none" stroke="#1f3b57" stroke-width="6">` +
  `<rect x="40" y="40" width="320" height="220"/>` +
  `<line x1="200" y1="40" x2="200" y2="170"/><line x1="40" y1="170" x2="160" y2="170"/>` +
  `<line x1="240" y1="170" x2="360" y2="170"/><line x1="280" y1="170" x2="280" y2="260"/>` +
  `</g>` +
  `<g fill="#f7f9fb"><rect x="160" y="166" width="80" height="8"/><rect x="180" y="256" width="40" height="8"/></g>` +
  `<g font-family="sans-serif" font-size="14" fill="#1f3b57" text-anchor="middle">` +
  `<text x="120" y="110">Séjour</text><text x="280" y="110">Cuisine</text>` +
  `<text x="160" y="220">Entrée</text><text x="320" y="220">Bain</text>` +
  `</g>` +
  `<text x="200" y="290" font-family="sans-serif" font-size="11" fill="#5b7186" text-anchor="middle">Plan fictif de démonstration</text>` +
  `</svg>`;

/** Médias fictifs de la rubrique générique « photos-plans ». */
export const PLANS_DEMO: PhotoDemo[] = [{ nom: 'plan-rez-de-chaussee.svg', svg: planRdc }];

/** Dossier de la rubrique générique de démonstration. */
export const DOSSIER_PLANS_DEMO = 'photos-plans';

/**
 * Petit PDF fictif d'une page (PDF 1.4, texte en Helvetica), écrit à la main :
 * la table des renvois (xref) est calculée à partir des longueurs réelles.
 */
export function creerPdfDemo(): string {
  const flux =
    'BT /F1 20 Tf 72 760 Td (Plan de demonstration) Tj ET\n' +
    'BT /F1 12 Tf 72 730 Td (Document fictif genere par le code de FollHome.) Tj ET\n' +
    '6 w 72 300 450 380 re S\n' +
    '3 w 297 300 m 297 680 l S 72 490 m 297 490 l S\n';
  const objets = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${flux.length} >>\nstream\n${flux}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const positions: number[] = [];
  objets.forEach((o, i) => {
    positions.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  for (const p of positions) pdf += `${String(p).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}
