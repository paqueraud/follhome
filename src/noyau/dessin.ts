// Dessin à main levée sur une photo : modèle pur (sans DOM), historique, format d'enregistrement
// et rendu sur un contexte 2D.
//
// Principes :
// - Toutes les coordonnées sont en pixels de l'IMAGE d'origine (pas de l'écran) : le dessin reste
//   juste quel que soit le zoom ou la taille d'affichage.
// - L'image d'origine n'est jamais modifiée : le dessin vit sur un calque séparé. La gomme y efface
//   au pixel (globalCompositeOperation « destination-out ») sans jamais toucher la photo.
// - L'historique est une suite d'opérations : annuler retire la dernière, rétablir la remet.
//   Modifier ou supprimer un texte ajoute une opération « texte » qui en remplace une autre
//   (champ `remplace`) ; « Tout effacer » ajoute une opération « effacer ». Les deux s'annulent
//   donc comme un trait ordinaire.
// - Ce module n'est pas exporté par src/noyau/index.ts : il ne part pas dans le script Apps Script.

export interface Point {
  x: number;
  y: number;
}

interface AvecTrait {
  id: string;
  /** Couleur au format #rrggbb. */
  couleur: string;
  /** Épaisseur du trait, en pixels de l'image. */
  epaisseur: number;
}

/** Tracé libre. */
export interface OpCrayon extends AvecTrait {
  type: 'crayon';
  points: Point[];
}
/** Segment de droite entre deux points. */
export interface OpDroite extends AvecTrait {
  type: 'droite';
  de: Point;
  a: Point;
}
/** Flèche : segment de `de` vers `a`, la pointe est en `a`. */
export interface OpFleche extends AvecTrait {
  type: 'fleche';
  de: Point;
  a: Point;
}
/** Rectangle défini par deux coins opposés. */
export interface OpRectangle extends AvecTrait {
  type: 'rectangle';
  de: Point;
  a: Point;
}
/**
 * Cercle ou ellipse INSCRITE dans le rectangle de coins `de` et `a` (comme dans les logiciels de
 * dessin courants : on tire la diagonale de la boîte englobante).
 */
export interface OpCercle extends AvecTrait {
  type: 'cercle';
  de: Point;
  a: Point;
}
/** Texte sur une ligne ; `position` est le coin haut gauche. */
export interface OpTexte {
  type: 'texte';
  id: string;
  couleur: string;
  position: Point;
  contenu: string;
  /** Taille de police, en pixels de l'image. */
  taille: number;
  /**
   * Identifiant du texte que cette opération remplace (modification). Contenu vide + `remplace` :
   * suppression du texte. Absent dans un fichier enregistré (le dessin y est déjà résolu).
   */
  remplace?: string;
}
/** Gomme : efface le calque de dessin le long du tracé (jamais l'image). */
export interface OpGomme {
  type: 'gomme';
  id: string;
  points: Point[];
  epaisseur: number;
}
/** Efface tout ce qui précède (annulable). */
export interface OpEffacer {
  type: 'effacer';
  id: string;
}

export type Operation =
  OpCrayon | OpDroite | OpFleche | OpRectangle | OpCercle | OpTexte | OpGomme | OpEffacer;
export type TypeOperation = Operation['type'];
export type OpForme = OpDroite | OpFleche | OpRectangle | OpCercle;

// ---------------------------------------------------------------------------------------------
// Historique

export interface EtatDessin {
  /** Opérations appliquées, dans l'ordre. */
  readonly operations: readonly Operation[];
  /** Opérations annulées, la plus récente en dernier (pile de « rétablir »). */
  readonly annulees: readonly Operation[];
  /** Nombre d'opérations de départ (dessin repris) qui ne peuvent pas être annulées. */
  readonly socle: number;
}

/** État de départ ; `initial` (dessin repris pour correction) ne peut pas être annulé. */
export function etatInitial(initial: readonly Operation[] = []): EtatDessin {
  return { operations: [...initial], annulees: [], socle: initial.length };
}

/** Ajoute une opération ; la pile « rétablir » est vidée. */
export function ajouter(etat: EtatDessin, op: Operation): EtatDessin {
  return { operations: [...etat.operations, op], annulees: [], socle: etat.socle };
}

export function peutAnnuler(etat: EtatDessin): boolean {
  return etat.operations.length > etat.socle;
}

export function peutRetablir(etat: EtatDessin): boolean {
  return etat.annulees.length > 0;
}

export function annuler(etat: EtatDessin): EtatDessin {
  if (!peutAnnuler(etat)) return etat;
  const derniere = etat.operations[etat.operations.length - 1];
  if (!derniere) return etat;
  return {
    operations: etat.operations.slice(0, -1),
    annulees: [...etat.annulees, derniere],
    socle: etat.socle,
  };
}

export function retablir(etat: EtatDessin): EtatDessin {
  const op = etat.annulees[etat.annulees.length - 1];
  if (!op) return etat;
  return {
    operations: [...etat.operations, op],
    annulees: etat.annulees.slice(0, -1),
    socle: etat.socle,
  };
}

/** Efface tout le dessin (annulable). Sans effet si rien n'est visible. */
export function toutEffacer(etat: EtatDessin, id: string = nouvelId()): EtatDessin {
  if (operationsVisibles(etat.operations).length === 0) return etat;
  return ajouter(etat, { type: 'effacer', id });
}

/**
 * Résout l'historique : applique les « effacer » et les remplacements de textes. Le résultat ne
 * contient ni « effacer » ni champ `remplace` ; c'est ce qui est dessiné et enregistré.
 */
export function operationsVisibles(operations: readonly Operation[]): Operation[] {
  let liste: Operation[] = [];
  for (const op of operations) {
    if (op.type === 'effacer') {
      liste = [];
      continue;
    }
    if (op.type === 'texte' && op.remplace !== undefined) {
      const cible = op.remplace;
      const i = liste.findIndex((o) => o.id === cible);
      if (i < 0) continue; // texte remplacé déjà effacé : rien à faire
      const { remplace: _ignore, ...reste } = op;
      void _ignore;
      if (reste.contenu === '') liste.splice(i, 1);
      else liste.splice(i, 1, reste);
      continue;
    }
    liste.push(op);
  }
  return liste;
}

// ---------------------------------------------------------------------------------------------
// Outils géométriques

/** Identifiant aléatoire court. */
export function nouvelId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Arrondit à 0,1 px : suffisant et bien plus compact en JSON. */
function arrondir(v: number): number {
  return Math.round(v * 10) / 10;
}

export function arrondirPoint(p: Point): Point {
  return { x: arrondir(p.x), y: arrondir(p.y) };
}

/**
 * Simplification légère d'un tracé : retire les points à moins de `distanceMin` du dernier point
 * gardé (le dernier point du tracé est toujours conservé) et arrondit à 0,1 px.
 */
export function simplifier(points: readonly Point[], distanceMin = 1.5): Point[] {
  const resultat: Point[] = [];
  const d2 = distanceMin * distanceMin;
  for (const p of points) {
    const dernier = resultat[resultat.length - 1];
    if (!dernier || (p.x - dernier.x) ** 2 + (p.y - dernier.y) ** 2 >= d2) resultat.push(arrondirPoint(p));
  }
  const fin = points[points.length - 1];
  const dernierGarde = resultat[resultat.length - 1];
  if (fin && dernierGarde) {
    const f = arrondirPoint(fin);
    if (f.x !== dernierGarde.x || f.y !== dernierGarde.y) resultat.push(f);
  }
  return resultat;
}

/** Police utilisée pour les textes (taille en pixels de l'image). */
export function policeTexte(taille: number): string {
  return `bold ${taille}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
}

/** Boîte approximative d'un texte (sans mesure réelle), pour le toucher. */
export function boiteTexte(op: OpTexte): { x: number; y: number; largeur: number; hauteur: number } {
  return {
    x: op.position.x,
    y: op.position.y,
    largeur: Math.max(op.taille, op.contenu.length * op.taille * 0.62),
    hauteur: op.taille * 1.2,
  };
}

/** Dernier texte visible sous le point (le plus au-dessus d'abord), avec une marge en px image. */
export function texteSous(operations: readonly Operation[], p: Point, marge = 0): OpTexte | null {
  const visibles = operationsVisibles(operations);
  for (let i = visibles.length - 1; i >= 0; i--) {
    const op = visibles[i];
    if (op?.type !== 'texte') continue;
    const b = boiteTexte(op);
    if (
      p.x >= b.x - marge &&
      p.x <= b.x + b.largeur + marge &&
      p.y >= b.y - marge &&
      p.y <= b.y + b.hauteur + marge
    )
      return op;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Rendu

/** Partie du contexte 2D utilisée pour le rendu (un faux contexte suffit pour les tests). */
export type Contexte2D = Pick<
  CanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'closePath'
  | 'stroke'
  | 'fill'
  | 'arc'
  | 'ellipse'
  | 'rect'
  | 'fillText'
  | 'strokeText'
  | 'strokeStyle'
  | 'fillStyle'
  | 'lineWidth'
  | 'lineCap'
  | 'lineJoin'
  | 'globalCompositeOperation'
  | 'font'
  | 'textBaseline'
>;

function clair(couleur: string): boolean {
  const n = Number.parseInt(couleur.slice(1), 16);
  if (!Number.isFinite(n)) return false;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

function tracerPoints(ctx: Contexte2D, points: readonly Point[], epaisseur: number) {
  const [premier, ...suite] = points;
  if (!premier) return;
  if (suite.length === 0) {
    // Simple toucher : un point rond.
    ctx.beginPath();
    ctx.arc(premier.x, premier.y, epaisseur / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(premier.x, premier.y);
  for (const p of suite) ctx.lineTo(p.x, p.y);
  ctx.stroke();
}

function dessinerUne(ctx: Contexte2D, op: Operation) {
  if (op.type === 'effacer') return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'source-over';
  switch (op.type) {
    case 'gomme':
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = op.epaisseur;
      tracerPoints(ctx, op.points, op.epaisseur);
      break;
    case 'crayon':
      ctx.strokeStyle = op.couleur;
      ctx.fillStyle = op.couleur;
      ctx.lineWidth = op.epaisseur;
      tracerPoints(ctx, op.points, op.epaisseur);
      break;
    case 'droite':
      ctx.strokeStyle = op.couleur;
      ctx.lineWidth = op.epaisseur;
      ctx.beginPath();
      ctx.moveTo(op.de.x, op.de.y);
      ctx.lineTo(op.a.x, op.a.y);
      ctx.stroke();
      break;
    case 'fleche': {
      ctx.strokeStyle = op.couleur;
      ctx.fillStyle = op.couleur;
      ctx.lineWidth = op.epaisseur;
      const angle = Math.atan2(op.a.y - op.de.y, op.a.x - op.de.x);
      const longueur = Math.hypot(op.a.x - op.de.x, op.a.y - op.de.y);
      const pointe = Math.min(Math.max(op.epaisseur * 4, 12), longueur * 0.6 || 12);
      // Le trait s'arrête à la base de la pointe pour que celle-ci reste nette.
      const fin = {
        x: op.a.x - Math.cos(angle) * pointe * 0.8,
        y: op.a.y - Math.sin(angle) * pointe * 0.8,
      };
      ctx.beginPath();
      ctx.moveTo(op.de.x, op.de.y);
      ctx.lineTo(fin.x, fin.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(op.a.x, op.a.y);
      ctx.lineTo(op.a.x - pointe * Math.cos(angle - 0.45), op.a.y - pointe * Math.sin(angle - 0.45));
      ctx.lineTo(op.a.x - pointe * Math.cos(angle + 0.45), op.a.y - pointe * Math.sin(angle + 0.45));
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'rectangle':
      ctx.strokeStyle = op.couleur;
      ctx.lineWidth = op.epaisseur;
      ctx.beginPath();
      ctx.rect(
        Math.min(op.de.x, op.a.x),
        Math.min(op.de.y, op.a.y),
        Math.abs(op.a.x - op.de.x),
        Math.abs(op.a.y - op.de.y),
      );
      ctx.stroke();
      break;
    case 'cercle':
      ctx.strokeStyle = op.couleur;
      ctx.lineWidth = op.epaisseur;
      ctx.beginPath();
      ctx.ellipse(
        (op.de.x + op.a.x) / 2,
        (op.de.y + op.a.y) / 2,
        Math.abs(op.a.x - op.de.x) / 2,
        Math.abs(op.a.y - op.de.y) / 2,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      break;
    case 'texte':
      ctx.font = policeTexte(op.taille);
      ctx.textBaseline = 'top';
      // Contour contrasté pour rester lisible sur n'importe quelle photo.
      ctx.strokeStyle = clair(op.couleur) ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(2, op.taille / 7);
      ctx.strokeText(op.contenu, op.position.x, op.position.y);
      ctx.fillStyle = op.couleur;
      ctx.fillText(op.contenu, op.position.x, op.position.y);
      break;
  }
  ctx.restore();
}

/**
 * Dessine les opérations (historique brut ou déjà résolu) sur le contexte du CALQUE de dessin.
 * Le contexte est supposé déjà transformé (repère = pixels de l'image).
 */
export function dessinerOperations(ctx: Contexte2D, operations: readonly Operation[]): void {
  for (const op of operationsVisibles(operations)) dessinerUne(ctx, op);
}

// ---------------------------------------------------------------------------------------------
// Fichier d'enregistrement

export interface FichierDessin {
  format: 'follhome-dessin';
  version: 1;
  original: { id: string; nom: string };
  largeur: number;
  hauteur: number;
  operations: Operation[];
  modifieLe: string;
}

export const LIMITES_DESSIN = {
  operations: 5000,
  pointsParTrace: 20_000,
  pointsTotal: 300_000,
  cote: 50_000,
  coordonnee: 1_000_000,
  epaisseurMin: 0.1,
  epaisseurMax: 2000,
  tailleMin: 1,
  tailleMax: 5000,
  texte: 1000,
  identifiant: 200,
  nom: 500,
} as const;

/** Construit le fichier à enregistrer : le dessin y est résolu (ni « effacer » ni remplacement). */
export function creerFichierDessin(p: {
  original: { id: string; nom: string };
  largeur: number;
  hauteur: number;
  operations: readonly Operation[];
  maintenant?: Date;
}): FichierDessin {
  return {
    format: 'follhome-dessin',
    version: 1,
    original: { id: p.original.id, nom: p.original.nom },
    largeur: Math.round(p.largeur),
    hauteur: Math.round(p.hauteur),
    operations: operationsVisibles(p.operations),
    modifieLe: (p.maintenant ?? new Date()).toISOString(),
  };
}

/** Texte JSON du fichier (compact). */
export function serialiser(fichier: FichierDessin): string {
  return JSON.stringify(fichier);
}

// Validation stricte : on reconstruit des objets propres et on rejette tout écart.

class Invalide extends Error {}

function objet(v: unknown): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Invalide();
  return v as Record<string, unknown>;
}

function chaine(v: unknown, max: number, vide = false): string {
  if (typeof v !== 'string' || v.length > max || (!vide && v.length === 0)) throw new Invalide();
  return v;
}

function nombre(v: unknown, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Invalide();
  return v;
}

const RE_COULEUR = /^#[0-9a-fA-F]{6}$/;
function couleur(v: unknown): string {
  if (typeof v !== 'string' || !RE_COULEUR.test(v)) throw new Invalide();
  return v.toLowerCase();
}

function point(v: unknown): Point {
  const o = objet(v);
  const L = LIMITES_DESSIN.coordonnee;
  return { x: nombre(o.x, -L, L), y: nombre(o.y, -L, L) };
}

function points(v: unknown, compteur: { total: number }): Point[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > LIMITES_DESSIN.pointsParTrace) throw new Invalide();
  compteur.total += v.length;
  if (compteur.total > LIMITES_DESSIN.pointsTotal) throw new Invalide();
  return v.map(point);
}

function epaisseur(v: unknown): number {
  return nombre(v, LIMITES_DESSIN.epaisseurMin, LIMITES_DESSIN.epaisseurMax);
}

function operation(v: unknown, compteur: { total: number }): Operation {
  const o = objet(v);
  const id = chaine(o.id, LIMITES_DESSIN.identifiant);
  switch (o.type) {
    case 'crayon':
      return {
        type: 'crayon',
        id,
        couleur: couleur(o.couleur),
        epaisseur: epaisseur(o.epaisseur),
        points: points(o.points, compteur),
      };
    case 'gomme':
      return { type: 'gomme', id, epaisseur: epaisseur(o.epaisseur), points: points(o.points, compteur) };
    case 'droite':
    case 'fleche':
    case 'rectangle':
    case 'cercle':
      return {
        type: o.type,
        id,
        couleur: couleur(o.couleur),
        epaisseur: epaisseur(o.epaisseur),
        de: point(o.de),
        a: point(o.a),
      };
    case 'texte': {
      const op: OpTexte = {
        type: 'texte',
        id,
        couleur: couleur(o.couleur),
        position: point(o.position),
        contenu: chaine(o.contenu, LIMITES_DESSIN.texte, o.remplace !== undefined),
        taille: nombre(o.taille, LIMITES_DESSIN.tailleMin, LIMITES_DESSIN.tailleMax),
      };
      if (o.remplace !== undefined) op.remplace = chaine(o.remplace, LIMITES_DESSIN.identifiant);
      return op;
    }
    case 'effacer':
      return { type: 'effacer', id };
    default:
      throw new Invalide();
  }
}

/** Lit et valide strictement un fichier de dessin ; null s'il est invalide. */
export function lireFichierDessin(texte: string): FichierDessin | null {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    return null;
  }
  try {
    const o = objet(brut);
    if (o.format !== 'follhome-dessin' || o.version !== 1) return null;
    const original = objet(o.original);
    const modifieLe = chaine(o.modifieLe, 40);
    if (Number.isNaN(Date.parse(modifieLe))) return null;
    const largeur = nombre(o.largeur, 1, LIMITES_DESSIN.cote);
    const hauteur = nombre(o.hauteur, 1, LIMITES_DESSIN.cote);
    if (!Number.isInteger(largeur) || !Number.isInteger(hauteur)) return null;
    if (!Array.isArray(o.operations) || o.operations.length > LIMITES_DESSIN.operations) return null;
    const compteur = { total: 0 };
    const operations = o.operations.map((op) => operation(op, compteur));
    const ids = new Set(operations.map((op) => op.id));
    if (ids.size !== operations.length) return null;
    return {
      format: 'follhome-dessin',
      version: 1,
      original: {
        id: chaine(original.id, LIMITES_DESSIN.identifiant),
        nom: chaine(original.nom, LIMITES_DESSIN.nom),
      },
      largeur,
      hauteur,
      operations,
      modifieLe,
    };
  } catch (e) {
    if (e instanceof Invalide) return null;
    throw e;
  }
}
