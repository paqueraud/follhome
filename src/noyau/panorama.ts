// Géométrie des panoramas : calculs purs, partagés par la visionneuse (le shader reprend les mêmes
// formules) et testés en Node.
//
// Repère de la caméra : x vers la droite, y vers le haut, z droit devant (regard initial).
// Lacet positif = regard vers la droite ; tangage positif = regard vers le haut. Angles de vue en degrés.
// Coordonnées de texture : u de 0 (bord gauche) à 1 (bord droit), v de 0 (haut) à 1 (bas).
//
// Deux géométries :
// - « sphere » : image équirectangulaire (360° × 180°, rapport 2:1). La longitude est linéaire en u,
//   l'élévation linéaire en v.
// - « cylindre » : panorama de téléphone, projeté sur un cylindre vertical. La largeur couvre un angle
//   horizontal H (champH), linéaire en u. Le cylindre a pour rayon R = largeur / H (H en radians) ; un point
//   d'élévation φ y tombe à la hauteur R·tan φ. D'où, avec rapport = largeur / hauteur :
//     v = 0,5 − tan φ · rapport / H
//   et l'angle vertical couvert V vérifie tan(V/2) = (hauteur / 2) / R = H / (2 · rapport).

export type Geometrie = 'sphere' | 'cylindre';

export interface ReglagePanorama {
  geometrie: Geometrie;
  /** Angle horizontal couvert par la largeur de l'image, en degrés (30 à 360). Toujours 360 en sphère. */
  champH: number;
}

export interface Vue {
  /** Degrés ; positif vers la droite. */
  lacet: number;
  /** Degrés ; positif vers le haut. */
  tangage: number;
  /** Champ de vision vertical de l'écran, en degrés. */
  fov: number;
}

export interface Direction {
  x: number;
  y: number;
  z: number;
}

export const CHAMP_H_MIN = 30;
export const CHAMP_H_MAX = 360;
export const FOV_MIN = 30;
export const FOV_MAX = 100;
export const FOV_INITIAL = 75;

/**
 * Angle vertical supposé de l'objectif pour un panorama de téléphone : en mode Panorama, le téléphone est
 * tenu en portrait et balayé horizontalement ; l'angle vertical est alors celui du grand côté du capteur
 * de l'objectif principal, environ 65°.
 */
export const ANGLE_VERTICAL_TELEPHONE = 65;

const RAD = Math.PI / 180;

function borner(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

/** Ramène un angle en degrés dans ]−180 ; 180]. */
export function normaliserAngle(a: number): number {
  const r = ((((a + 180) % 360) + 360) % 360) - 180;
  return r === -180 ? 180 : r;
}

/**
 * Réglage proposé d'après les dimensions de l'image :
 * - rapport de 1,9 à 2,1 : photo sphérique 360° × 180° ;
 * - sinon panorama de téléphone (cylindre), dont l'angle horizontal se déduit du rapport en supposant
 *   un angle vertical de 65° : H = rapport × 2·tan(65°/2) (formule cylindrique exacte, soit ≈ rapport × 73°),
 *   arrondi au degré, borné de 30° à 360°.
 */
export function reglageParDefaut(largeur: number, hauteur: number): ReglagePanorama {
  const rapport = largeur > 0 && hauteur > 0 ? largeur / hauteur : 2;
  if (rapport >= 1.9 && rapport <= 2.1) return { geometrie: 'sphere', champH: 360 };
  return { geometrie: 'cylindre', champH: champHTelephone(rapport) };
}

/** Angle horizontal estimé d'un panorama de téléphone de rapport donné (cf. reglageParDefaut). */
export function champHTelephone(rapport: number): number {
  const h = (rapport * 2 * Math.tan((ANGLE_VERTICAL_TELEPHONE / 2) * RAD)) / RAD;
  return borner(Math.round(h), CHAMP_H_MIN, CHAMP_H_MAX);
}

/**
 * Direction visée par le dos du téléphone, d'après l'événement deviceorientation (angles en degrés,
 * rotations Z-X'-Y'' du repère terrestre x est, y nord, z haut). Renvoie le cap (degrés, positif en
 * tournant vers la droite, origine arbitraire) et l'élévation (degrés, positif vers le haut).
 * Indépendant de l'orientation de l'écran (portrait ou paysage).
 */
export function regardAppareil(
  alpha: number,
  beta: number,
  gamma: number,
): { cap: number; elevation: number } {
  const ca = Math.cos(alpha * RAD);
  const sa = Math.sin(alpha * RAD);
  const cb = Math.cos(beta * RAD);
  const sb = Math.sin(beta * RAD);
  const cg = Math.cos(gamma * RAD);
  const sg = Math.sin(gamma * RAD);
  // Opposé de la 3e colonne de Rz(α)·Rx(β)·Ry(γ) : l'axe −z de l'appareil (sortant du dos).
  const x = -ca * sg - sa * sb * cg;
  const y = -sa * sg + ca * sb * cg;
  const z = -cb * cg;
  return { cap: Math.atan2(x, y) / RAD, elevation: Math.asin(borner(z, -1, 1)) / RAD };
}

/** Angle vertical couvert par l'image, en degrés : 180 en sphère ; 2·atan(H / (2·rapport)) en cylindre. */
export function champVertical(reglage: ReglagePanorama, largeur: number, hauteur: number): number {
  if (reglage.geometrie === 'sphere') return 180;
  const rapport = largeur > 0 && hauteur > 0 ? largeur / hauteur : 2;
  return (2 * Math.atan((reglage.champH * RAD) / (2 * rapport))) / RAD;
}

/**
 * Coordonnées de texture vues dans une direction (repère du monde, regard initial = +z), ou null si la
 * direction sort de l'image. Même calcul que le shader de la visionneuse.
 * `rapport` = largeur / hauteur de l'image (sert au cylindre).
 */
export function versTexture(
  d: Direction,
  reglage: ReglagePanorama,
  rapport: number,
): { u: number; v: number } | null {
  const lon = Math.atan2(d.x, d.z);
  const rho = Math.hypot(d.x, d.z);
  let u: number;
  let v: number;
  if (reglage.geometrie === 'sphere') {
    u = 0.5 + lon / (2 * Math.PI);
    u = u - Math.floor(u);
    v = 0.5 - Math.atan2(d.y, rho) / Math.PI;
  } else {
    const h = reglage.champH * RAD;
    u = 0.5 + lon / h;
    if (reglage.champH >= 360) u = u - Math.floor(u);
    v = 0.5 - ((d.y / Math.max(rho, 1e-9)) * rapport) / h;
  }
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return { u, v };
}

/**
 * Direction du rayon passant par un point de l'écran.
 * sx, sy : position normalisée de −1 à 1 (sy positif vers le haut) ; rapportEcran = largeur / hauteur.
 */
export function directionRayon(sx: number, sy: number, vue: Vue, rapportEcran: number): Direction {
  const f = Math.tan((vue.fov / 2) * RAD);
  const x0 = sx * f * rapportEcran;
  const y0 = sy * f;
  const t = vue.tangage * RAD;
  const l = vue.lacet * RAD;
  // Tangage (rotation autour de x), puis lacet (rotation autour de y).
  const y1 = y0 * Math.cos(t) + Math.sin(t);
  const z1 = -y0 * Math.sin(t) + Math.cos(t);
  return { x: x0 * Math.cos(l) + z1 * Math.sin(l), y: y1, z: -x0 * Math.sin(l) + z1 * Math.cos(l) };
}

/**
 * Borne la vue pour rester dans l'image :
 * - FOV vertical de 30° à 100°, sans dépasser l'angle vertical couvert par l'image ;
 * - tangage tel que le haut et le bas de l'écran restent dans l'image (sphère : pas au-delà des pôles) ;
 * - lacet : libre (ramené dans ]−180 ; 180]) si l'image fait 360°, sinon borné pour que les bords de
 *   l'écran (coins compris) restent dans l'image ; si l'écran est plus large que l'image, lacet nul.
 * `rapportImage` = largeur / hauteur de l'image (sert au cylindre).
 */
export function bornerVue(vue: Vue, reglage: ReglagePanorama, rapportEcran: number, rapportImage = 2): Vue {
  const ecran = rapportEcran > 0 && Number.isFinite(rapportEcran) ? rapportEcran : 1;
  const champV = champVertical(reglage, rapportImage, 1);
  const fovMax = Math.min(FOV_MAX, champV);
  const fovMin = Math.min(FOV_MIN, fovMax);
  const fov = borner(Number.isFinite(vue.fov) ? vue.fov : FOV_INITIAL, fovMin, fovMax);
  const tMax = Math.max(0, (champV - fov) / 2);
  const tangage = borner(Number.isFinite(vue.tangage) ? vue.tangage : 0, -tMax, tMax);
  const lacetBrut = Number.isFinite(vue.lacet) ? vue.lacet : 0;

  const champH = reglage.geometrie === 'sphere' ? 360 : reglage.champH;
  if (champH >= 360) return { lacet: normaliserAngle(lacetBrut), tangage, fov };

  // Demi-angle horizontal maximal visible à l'écran, atteint aux coins quand on lève ou baisse le regard.
  const f = Math.tan((fov / 2) * RAD);
  const t = Math.abs(tangage) * RAD;
  const denom = Math.cos(t) - f * Math.sin(t);
  const demiEcran = denom > 1e-6 ? Math.atan2(f * ecran, denom) / RAD : 90;
  const marge = champH / 2 - demiEcran;
  const lacet = marge > 0 ? borner(lacetBrut, -marge, marge) : 0;
  return { lacet, tangage, fov };
}

/** Lit un réglage mémorisé (texte JSON) ; null s'il est absent ou invalide. */
export function lireReglage(texte: string | null): ReglagePanorama | null {
  if (!texte) return null;
  try {
    const brut = JSON.parse(texte) as unknown;
    if (typeof brut !== 'object' || brut === null) return null;
    const { geometrie, champH } = brut as Record<string, unknown>;
    if (geometrie === 'sphere') return { geometrie, champH: 360 };
    if (geometrie === 'cylindre' && typeof champH === 'number' && Number.isFinite(champH))
      return { geometrie, champH: borner(Math.round(champH), CHAMP_H_MIN, CHAMP_H_MAX) };
    return null;
  } catch {
    return null;
  }
}
