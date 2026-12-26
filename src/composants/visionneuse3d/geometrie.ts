// Calculs sans three.js pour la visionneuse 3D : sections (plans de coupe), cotes,
// choix du point aimanté et enregistrement sur l'appareil. Testés sous Vitest.

export type Point3 = [number, number, number];

export type Axe = 'y' | 'x' | 'z';

/** Plan de coupe enregistré. `position` est la coordonnée absolue (en mètres) sur l'axe. */
export interface Section {
  id: string;
  axe: Axe;
  position: number;
  /** Faux : on garde ce qui est sous le plan (ou avant, pour une coupe verticale). */
  inverse: boolean;
  active: boolean;
}

/** Cote entre deux points de la maquette (coordonnées en mètres). */
export interface Cote {
  id: string;
  a: Point3;
  b: Point3;
}

export interface Annotations {
  sections: Section[];
  cotes: Cote[];
}

export interface Bornes {
  min: Point3;
  max: Point3;
}

export const INDICE: Record<Axe, number> = { x: 0, y: 1, z: 2 };

/** Coordonnée d'un point sur un axe. */
export function coord(p: Point3, axe: Axe): number {
  return axe === 'x' ? p[0] : axe === 'y' ? p[1] : p[2];
}

export const NOMS_AXES: Record<Axe, string> = {
  y: 'Horizontale',
  x: 'Verticale X',
  z: 'Verticale Z',
};

const nombre = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 3.4219 → « 3,42 m ». */
export function formaterLongueur(metres: number): string {
  return `${nombre.format(Math.abs(metres) < 0.005 ? 0 : metres)} m`;
}

export function distance(a: Point3, b: Point3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** Composantes horizontale (plan XZ) et verticale (Y) d'une cote. */
export function composantes(a: Point3, b: Point3): { horizontale: number; verticale: number } {
  return {
    horizontale: Math.hypot(b[0] - a[0], b[2] - a[2]),
    verticale: Math.abs(b[1] - a[1]),
  };
}

/**
 * Plan de coupe au sens de three.js : on garde les points p tels que normale·p + constante ≥ 0.
 * Sans inversion, on garde le côté « moins » de l'axe (sous la hauteur choisie).
 */
export function planDeSection(s: Pick<Section, 'axe' | 'position' | 'inverse'>): {
  normale: Point3;
  constante: number;
} {
  const normale: Point3 = [0, 0, 0];
  const signe = s.inverse ? 1 : -1;
  normale[INDICE[s.axe]] = signe;
  return { normale, constante: -signe * s.position };
}

/** Vrai si le point est gardé par toutes les sections actives. */
export function pointVisible(p: Point3, sections: Section[], tolerance = 1e-4): boolean {
  return sections.every((s) => {
    if (!s.active) return true;
    const { normale, constante } = planDeSection(s);
    return normale[0] * p[0] + normale[1] * p[1] + normale[2] * p[2] + constante >= -tolerance;
  });
}

/** Libellé d'une section : « Horizontale · 1,20 m » (distance depuis le bas ou le bord de la maquette). */
export function libelleSection(s: Section, bornes: Bornes | null): string {
  const origine = bornes ? coord(bornes.min, s.axe) : 0;
  return `${NOMS_AXES[s.axe]} · ${formaterLongueur(s.position - origine)}`;
}

/** Position par défaut d'une nouvelle coupe : 1,20 m au-dessus du bas, ou le milieu pour une verticale. */
export function positionInitiale(axe: Axe, bornes: Bornes): number {
  const min = coord(bornes.min, axe);
  const max = coord(bornes.max, axe);
  if (axe === 'y') return Math.min(max, min + Math.min(1.2, (max - min) / 2));
  return (min + max) / 2;
}

export function borner(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

// --- Aimantation --------------------------------------------------------------------------

export type TypeAimant = 'sommet' | 'arete' | 'surface';

export interface Candidat {
  type: 'sommet' | 'arete';
  point: Point3;
  /** Distance à l'écran entre le pointeur et le candidat, en pixels. */
  ecart: number;
}

export interface PointVise {
  point: Point3;
  type: TypeAimant;
}

export const RAYON_SOMMET = 26;
export const RAYON_ARETE = 16;

/**
 * Choisit le point aimanté : le sommet le plus proche s'il est dans le rayon des sommets,
 * sinon l'arête la plus proche dans le sien, sinon le point de la surface touchée (s'il y en a un).
 */
export function choisirAimant(
  candidats: Candidat[],
  surface: Point3 | null,
  rayons: { sommet: number; arete: number } = { sommet: RAYON_SOMMET, arete: RAYON_ARETE },
): PointVise | null {
  let meilleur: Candidat | null = null;
  for (const c of candidats) {
    if (c.type !== 'sommet' || c.ecart > rayons.sommet) continue;
    if (!meilleur || c.ecart < meilleur.ecart) meilleur = c;
  }
  if (!meilleur) {
    for (const c of candidats) {
      if (c.type !== 'arete' || c.ecart > rayons.arete) continue;
      if (!meilleur || c.ecart < meilleur.ecart) meilleur = c;
    }
  }
  if (meilleur) return { point: meilleur.point, type: meilleur.type };
  return surface ? { point: surface, type: 'surface' } : null;
}

// --- Enregistrement sur l'appareil -----------------------------------------------------------

const PREFIXE = 'follhome:maquette:';

export function nouvelId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function estNombre(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function estPoint(v: unknown): v is Point3 {
  return Array.isArray(v) && v.length === 3 && v.every(estNombre);
}

function estSection(v: unknown): v is Section {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    (s.axe === 'x' || s.axe === 'y' || s.axe === 'z') &&
    estNombre(s.position) &&
    typeof s.inverse === 'boolean' &&
    typeof s.active === 'boolean'
  );
}

function estCote(v: unknown): v is Cote {
  if (!v || typeof v !== 'object') return false;
  const c = v as Record<string, unknown>;
  return typeof c.id === 'string' && estPoint(c.a) && estPoint(c.b);
}

/** Lit les sections et cotes d'une maquette ; ignore ce qui est illisible. */
export function chargerAnnotations(cle: string): Annotations {
  try {
    const brut = localStorage.getItem(PREFIXE + cle);
    if (!brut) return { sections: [], cotes: [] };
    const v = JSON.parse(brut) as { sections?: unknown; cotes?: unknown };
    return {
      sections: Array.isArray(v.sections) ? v.sections.filter(estSection) : [],
      cotes: Array.isArray(v.cotes) ? v.cotes.filter(estCote) : [],
    };
  } catch {
    return { sections: [], cotes: [] };
  }
}

export function enregistrerAnnotations(cle: string, a: Annotations): void {
  try {
    if (a.sections.length === 0 && a.cotes.length === 0) localStorage.removeItem(PREFIXE + cle);
    else localStorage.setItem(PREFIXE + cle, JSON.stringify({ version: 1, ...a }));
  } catch {
    // Stockage plein ou interdit (navigation privée) : les annotations restent pour la séance.
  }
}
