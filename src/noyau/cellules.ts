// Valeurs de cellules telles que renvoyées par le script :
// dates en aaaa-mm-jj, nombres bruts, pourcentages en fraction, vides à null.
import { normaliser } from './libelles.ts';

export type Cellule = string | number | boolean | null;
export type Grille = Cellule[][];

export const STATUTS = ['À faire', 'En cours', 'Fait', 'Sans objet'] as const;
export type Statut = (typeof STATUTS)[number];

export const STATUTS_TRAVAUX = [
  'À chiffrer',
  'Devis demandé',
  'Devis signé',
  'En cours',
  'Terminé',
  'Abandonné',
] as const;
export type StatutTravaux = (typeof STATUTS_TRAVAUX)[number];

const ISO = /^(\d{4})-(\d{2})-(\d{2})/;
const FR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

export function estVide(c: Cellule | undefined): boolean {
  return c === null || c === undefined || (typeof c === 'string' && c.trim() === '');
}

export function enTexte(c: Cellule | undefined): string | null {
  if (estVide(c)) return null;
  return String(c).trim();
}

export function enNombre(c: Cellule | undefined): number | null {
  if (estVide(c)) return null;
  if (typeof c === 'number') return Number.isFinite(c) ? c : null;
  if (typeof c === 'boolean') return null;
  // Texte du type « 1 234,56 € » ou « 33,79 % »
  const texte = String(c).replace(/[\s\u00A0\u202F\u20AC]/g, '');
  const pourcent = texte.endsWith('%');
  const n = Number(texte.replace('%', '').replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  return pourcent ? n / 100 : n;
}

function dateValide(a: number, m: number, j: number): string | null {
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return `${String(a).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
}

/** Renvoie une date aaaa-mm-jj, ou null si la cellule n'est pas une date. */
export function enDate(c: Cellule | undefined): string | null {
  if (estVide(c) || typeof c !== 'string') return null;
  const t = c.trim();
  let m = ISO.exec(t);
  if (m) return dateValide(Number(m[1]), Number(m[2]), Number(m[3]));
  m = FR.exec(t);
  if (m) return dateValide(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

function depuisListe<T extends string>(liste: readonly T[], c: Cellule | undefined): T | null {
  const n = normaliser(c);
  if (!n) return null;
  return liste.find((s) => normaliser(s) === n) ?? null;
}

export function enStatut(c: Cellule | undefined): Statut | null {
  return depuisListe(STATUTS, c);
}

export function enStatutTravaux(c: Cellule | undefined): StatutTravaux | null {
  return depuisListe(STATUTS_TRAVAUX, c);
}

/** Un élément est ouvert tant qu'il n'est ni « Fait » ni « Sans objet ». Sans statut : ouvert. */
export function estOuvert(statut: Statut | null): boolean {
  return statut !== 'Fait' && statut !== 'Sans objet';
}
