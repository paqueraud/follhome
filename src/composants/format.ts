// Mise en forme française : dates jj/mm/aaaa, montants en euros, pourcentages.
import type { Cellule } from '../noyau/cellules.ts';
import { enDate, enNombre } from '../noyau/cellules.ts';
import { jourSemaine } from '../noyau/dates.ts';

const EUROS = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const EUROS_CENTIMES = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const POURCENT = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const NOMBRE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** 2027-03-17 → 17/03/2027 */
export function date(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [a, m, j] = iso.split('-');
  return `${j}/${m}/${a}`;
}

/** 2027-03-17 → mercredi 17/03 */
export function dateCourte(iso: string): string {
  const [, m, j] = iso.split('-');
  return `${JOURS[jourSemaine(iso)]} ${j}/${m}`;
}

/** 2027-03 → mars 2027 */
export function moisAnnee(iso: string): string {
  const [a, m] = iso.split('-');
  return `${MOIS[Number(m) - 1]} ${a}`;
}

export function euros(n: number | null | undefined, centimes = false): string {
  if (n === null || n === undefined) return '—';
  return (centimes ? EUROS_CENTIMES : EUROS).format(n);
}

export function pourcent(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return POURCENT.format(n);
}

/** « aujourd'hui », « demain », « dans 3 jours », « hier », « en retard de 4 jours ». */
export function ecartEnClair(ecart: number): string {
  if (ecart === 0) return 'aujourd’hui';
  if (ecart === 1) return 'demain';
  if (ecart === -1) return 'hier';
  if (ecart > 1) return `dans ${ecart} jours`;
  return `en retard de ${-ecart} jours`;
}

/** Affiche une cellule quelconque : date, nombre ou texte. */
export function cellule(c: Cellule): string {
  if (c === null) return '—';
  const d = enDate(c);
  if (d) return date(d);
  if (typeof c === 'number') return NOMBRE.format(c);
  if (typeof c === 'boolean') return c ? 'oui' : 'non';
  return c;
}

/** Montant si c'est un nombre, sinon la cellule telle quelle. */
export function montant(c: Cellule | undefined): string {
  const n = typeof c === 'number' ? c : enNombre(c ?? null);
  // Les centimes s'affichent quand il y en a (mensualités, frais).
  return n === null ? cellule(c ?? null) : euros(n, !Number.isInteger(Math.round(n * 100) / 100));
}
