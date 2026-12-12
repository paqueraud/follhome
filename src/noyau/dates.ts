// Calculs de dates sans heure, sur des chaînes aaaa-mm-jj.
// Aucune dépendance au fuseau du téléphone : « aujourd'hui » est fourni par l'appelant,
// calculé à l'heure de Paris (voir aujourdhuiParis côté application, Utilities.formatDate côté script).

const JOUR_MS = 86_400_000;

/** Nombre de jours depuis le 01/01/1970 (UTC), pour une date aaaa-mm-jj. */
export function versJour(iso: string): number {
  const [a, m, j] = iso.split('-').map(Number);
  return Math.round(Date.UTC(a ?? 1970, (m ?? 1) - 1, j ?? 1) / JOUR_MS);
}

export function depuisJour(jour: number): string {
  const d = new Date(jour * JOUR_MS);
  const a = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const j = String(d.getUTCDate()).padStart(2, '0');
  return `${a}-${m}-${j}`;
}

export function ajouterJours(iso: string, n: number): string {
  return depuisJour(versJour(iso) + n);
}

/** b − a, en jours entiers. */
export function ecartJours(a: string, b: string): number {
  return versJour(b) - versJour(a);
}

/** 0 = dimanche … 6 = samedi. */
export function jourSemaine(iso: string): number {
  return (((versJour(iso) + 4) % 7) + 7) % 7; // le 01/01/1970 était un jeudi
}

/** Dimanche de Pâques (algorithme de Meeus, calendrier grégorien). */
export function paques(annee: number): string {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return `${annee}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
}

const cacheFeries = new Map<number, Map<string, string>>();

/** Jours fériés français (métropole) d'une année, avec leur nom. */
export function joursFeries(annee: number): Map<string, string> {
  const enCache = cacheFeries.get(annee);
  if (enCache) return enCache;
  const p = paques(annee);
  const f = (mmjj: string) => `${annee}-${mmjj}`;
  const feries = new Map<string, string>([
    [f('01-01'), 'Jour de l’an'],
    [ajouterJours(p, 1), 'Lundi de Pâques'],
    [f('05-01'), 'Fête du travail'],
    [f('05-08'), 'Victoire 1945'],
    [ajouterJours(p, 39), 'Ascension'],
    [ajouterJours(p, 50), 'Lundi de Pentecôte'],
    [f('07-14'), 'Fête nationale'],
    [f('08-15'), 'Assomption'],
    [f('11-01'), 'Toussaint'],
    [f('11-11'), 'Armistice 1918'],
    [f('12-25'), 'Noël'],
  ]);
  cacheFeries.set(annee, feries);
  return feries;
}

export function nomFerie(iso: string): string | null {
  return joursFeries(Number(iso.slice(0, 4))).get(iso) ?? null;
}

export function estOuvre(iso: string): boolean {
  const js = jourSemaine(iso);
  return js !== 0 && js !== 6 && nomFerie(iso) === null;
}

/** La date elle-même si elle est ouvrée, sinon le dernier jour ouvré qui la précède. */
export function dernierJourOuvre(iso: string): string {
  let d = iso;
  while (!estOuvre(d)) d = ajouterJours(d, -1);
  return d;
}

/** Pourquoi une date n'est pas ouvrée : « samedi », « dimanche » ou le nom du jour férié. */
export function raisonNonOuvre(iso: string): string | null {
  const ferie = nomFerie(iso);
  if (ferie) return ferie;
  const js = jourSemaine(iso);
  if (js === 6) return 'samedi';
  if (js === 0) return 'dimanche';
  return null;
}
