// Genre d'une valeur du simulateur (montant, pourcentage, durée, date…), pour l'afficher
// et la saisir correctement. Une seule règle pour tous les écrans.
// Ordre : liste déroulante, puis format de la cellule (fourni par le script), puis la valeur,
// puis le libellé. Deux sortes de pourcentages coexistent dans les classeurs :
// « pourcent » = fraction (0,0365 affiché 3,65 %, format % dans Sheets) ;
// « points »   = nombre déjà en pourcent (3,15 dans une colonne « % annuel », affiché 3,15 %).
import { enDate, enNombre, estVide, type Cellule } from './cellules.ts';
import { normaliser } from './libelles.ts';

export type GenreValeur = 'montant' | 'pourcent' | 'points' | 'date' | 'nombre' | 'texte' | 'choix';

/** Indices de format, tels que les renvoie getNumberFormats(). */
export interface IndicesFormat {
  format?: string | null;
  choix?: string[] | null;
}

const RE_POURCENT = /%|\btaux\b|\btva\b|pourcentage|\bpart\b|quotit[ée]|endettement|proportion|\bratio\b/;
/** Libellés de parts ou de ratios : 1 veut dire 100 %. */
const RE_PART = /\bpart\b|\btva\b|quotit[ée]|proportion|endettement|\bratio\b/;
const RE_EUROS = /€|\beuros?\b|taux horaire|\bht\b|\bttc\b|\bprix\b|montant|co[uû]t\b|mensualit[ée]/;
const RE_NOMBRE =
  /dur[ée]e|\bmois\b|\bans?\b|ann[ée]es?|\bjours?\b|semaines?|nombre|\bnb\b|\b[âa]ge\b|trimestres?|\bn°|heures?|quantit[ée]|surface|\bm[²2]\b|unit[ée]s?\b/;

function estFormatDate(f: string): boolean {
  return /[dj]/i.test(f) && /m/i.test(f) && /[ya]/i.test(f) && !/[#0]/.test(f);
}

export function genreValeur(
  libelle: string,
  valeur: Cellule | undefined,
  indices: IndicesFormat = {},
): GenreValeur {
  if (indices.choix && indices.choix.length > 0) return 'choix';
  const f = indices.format ?? '';
  if (f.includes('%')) return 'pourcent';
  if (f && estFormatDate(f)) return 'date';
  if (f.includes('€') || /\[\$?eur/i.test(f)) return 'montant';

  const v = valeur ?? null;
  if (typeof v === 'string' && enDate(v)) return 'date';
  if (typeof v === 'boolean') return 'texte';
  const n = enNombre(v);
  if (typeof v === 'string' && n === null && !estVide(v)) return 'texte';

  const l = normaliser(libelle);
  // Un libellé qui annonce des euros l'emporte (« Remboursement anticipé (€ par an) »).
  if (RE_EUROS.test(l)) return 'montant';
  if (RE_POURCENT.test(l)) {
    if (n === null) return l.includes('%') && !RE_PART.test(l) ? 'points' : 'pourcent';
    const a = Math.abs(n);
    if (a > 1) return 'points';
    if (a === 1) return RE_PART.test(l) ? 'pourcent' : 'points';
    // Entre 0 et 1 : une fraction, sauf un « % » explicite avec une valeur qui ne peut pas
    // être un taux en fraction (0,35 « % annuel » = 0,35 %, pas 35 %).
    if (l.includes('%') && !RE_PART.test(l) && a >= 0.2) return 'points';
    return 'pourcent';
  }
  if (/\bdate\b/.test(l) && n === null) return 'date';
  if (RE_NOMBRE.test(l)) return 'nombre';
  return 'montant';
}

const NOMBRE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const NOMBRE_TAUX = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

/** 3,6 → « 3,60 % » (un taux garde ses deux décimales), 100 → « 100 % ». */
function enPourcent(points: number): string {
  const p = Math.round(points * 1e6) / 1e6;
  return `${Number.isInteger(p) ? NOMBRE.format(p) : NOMBRE_TAUX.format(p)} %`;
}
const EUROS = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const EUROS_CENTIMES = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** Affiche une valeur selon son genre : rien n'est arrondi au point de perdre une décimale utile. */
export function afficherValeur(genre: GenreValeur, valeur: Cellule | undefined): string {
  const v = valeur ?? null;
  if (v === null || estVide(v)) return '—';
  if (genre === 'date') {
    const d = enDate(v);
    if (d) {
      const [a, m, j] = d.split('-');
      return `${j}/${m}/${a}`;
    }
  }
  const n = typeof v === 'number' ? v : null;
  if (n === null) return String(v);
  switch (genre) {
    case 'pourcent':
      return enPourcent(n * 100);
    case 'points':
      return enPourcent(n);
    case 'montant':
      return (Number.isInteger(Math.round(n * 100) / 100) ? EUROS : EUROS_CENTIMES).format(n);
    default:
      return NOMBRE.format(n);
  }
}

/** Raccourci : affiche une cellule d'après le libellé qui la décrit. */
export function valeurSelonLibelle(
  libelle: string,
  valeur: Cellule | undefined,
  indices?: IndicesFormat,
): string {
  return afficherValeur(genreValeur(libelle, valeur, indices), valeur);
}
