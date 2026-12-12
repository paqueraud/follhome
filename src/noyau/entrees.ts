// Données d'entrée modifiables depuis l'application (décision de l'utilisateur, 13/12/2026) :
// valeurs du bloc « 1. DONNÉES D'ENTRÉE » de « Synthèse » et « HYPOTHÈSES DE CALENDRIER »
// de « Jalons ». Le classeur recalcule tout le reste. Jamais une cellule à formule ;
// le sous-bloc « Revenus et charges » seulement si les revenus sont affichés.
// Partagé par le script (contrôle avant écriture) et l'application (formulaire, affichage immédiat).
import { enDate, enNombre, estVide, type Cellule, type Grille } from './cellules.ts';
import { commencePar, memeLibelle, normaliser } from './libelles.ts';
import type { ReponseLire } from './modele.ts';
import { analyserSynthese, colonneLibelles } from './synthese.ts';

/** Ce que le script sait d'une cellule de saisie et que les valeurs seules ne disent pas. */
export interface MetaSaisie {
  onglet: string;
  /** Ligne et colonne, base 1. */
  ligne: number;
  colonne: number;
  formule: boolean;
  /** Format de nombre de la cellule (« 0.00% », « dd/mm/yyyy », « # ##0 € »…). */
  format: string | null;
  /** Valeurs permises par une liste déroulante de la cellule. */
  choix: string[] | null;
}

export type GenreEntree = 'montant' | 'pourcent' | 'date' | 'nombre' | 'texte' | 'choix';

export interface Entree {
  /** Clé stable : onglet + libellé + colonne (indépendante du numéro de ligne). */
  cle: string;
  onglet: string;
  groupe: 'donnees' | 'calendrier';
  sousBloc: string | null;
  libelle: string;
  /** « b » (salaires uniquement), « c » (tous revenus) ou « valeur » (calendrier). */
  variante: 'b' | 'c' | 'valeur';
  ligne: number;
  colonne: number;
  valeur: Cellule;
  genre: GenreEntree;
  choix: string[] | null;
  modifiable: boolean;
  /** Raison du refus : formule dans la cellule. */
  formule: boolean;
  /** Ligne qui révèle les revenus du foyer. */
  sensible: boolean;
}

export const ONGLET_SYNTHESE = 'Synthèse';
export const ONGLET_JALONS = 'Jalons';
const TITRE_DONNEES = 'DONNÉES D’ENTRÉE';
const TITRE_CALENDRIER = 'HYPOTHÈSES DE CALENDRIER';

function trouverNom(onglets: Record<string, Grille>, nom: string): string | undefined {
  return Object.keys(onglets).find((k) => memeLibelle(k, nom));
}

function estBlocDonnees(bloc: string | null): boolean {
  if (!bloc) return false;
  const n = normaliser(bloc).replace(/^\d+\.\s*/, '');
  return n.startsWith(normaliser(TITRE_DONNEES));
}

/** Genre d'une saisie : d'abord le format de la cellule, puis la valeur, puis le libellé. */
export function genreEntree(libelle: string, valeur: Cellule, meta?: MetaSaisie): GenreEntree {
  if (meta?.choix && meta.choix.length > 0) return 'choix';
  const f = meta?.format ?? '';
  if (f.includes('%')) return 'pourcent';
  if (/[dj].*[m].*[ya]|[ya].*[m].*[dj]/i.test(f) && !f.includes('#') && !f.includes('0')) return 'date';
  if (f.includes('€') || /eur/i.test(f)) return 'montant';
  if (typeof valeur === 'string' && enDate(valeur)) return 'date';
  const n = normaliser(libelle);
  if (typeof valeur === 'number' || enNombre(valeur) !== null || estVide(valeur)) {
    if (/\btaux\b|%|pourcentage/.test(n) && (valeur === null || Math.abs(Number(enNombre(valeur))) < 1)) {
      return 'pourcent';
    }
    if (/\bdate\b/.test(n)) return 'date';
    if (/durée|duree|\bmois\b|\bans?\b|années|annees|jours|semaines|nombre|\bnb\b|âge|age\b/.test(n)) {
      return 'nombre';
    }
    return 'montant';
  }
  return 'texte';
}

const cleEntree = (onglet: string, libelle: string, variante: string) =>
  `${normaliser(onglet)}|${normaliser(libelle)}|${variante}`;

/** Liste les données d'entrée des onglets fournis, avec ce qui est modifiable. */
export function entreesModifiables(
  principal: Record<string, Grille>,
  saisies: MetaSaisie[] | undefined,
): Entree[] {
  const meta = (onglet: string, ligne: number, colonne: number) =>
    saisies?.find((m) => memeLibelle(m.onglet, onglet) && m.ligne === ligne && m.colonne === colonne);
  const entrees: Entree[] = [];

  const nomSynthese = trouverNom(principal, ONGLET_SYNTHESE);
  const grilleSynthese = nomSynthese ? principal[nomSynthese] : undefined;
  if (nomSynthese && grilleSynthese) {
    const col = colonneLibelles(grilleSynthese);
    for (const l of analyserSynthese(grilleSynthese)) {
      if (l.genre !== 'valeur' || !l.libelle || !estBlocDonnees(l.bloc)) continue;
      for (const variante of ['b', 'c'] as const) {
        const valeur = l[variante];
        // La colonne « tous revenus » n'est proposée que si elle est remplie.
        if (variante === 'c' && estVide(valeur)) continue;
        const colonne = col + (variante === 'b' ? 2 : 3);
        const m = meta(nomSynthese, l.ligne, colonne);
        const genre = genreEntree(l.libelle, valeur, m);
        entrees.push({
          cle: cleEntree(nomSynthese, l.libelle, variante),
          onglet: nomSynthese,
          groupe: 'donnees',
          sousBloc: l.sousBloc,
          libelle: l.libelle,
          variante,
          ligne: l.ligne,
          colonne,
          valeur,
          genre,
          choix: m?.choix ?? null,
          modifiable: !m?.formule,
          formule: !!m?.formule,
          sensible: l.sensible,
        });
      }
    }
  }

  const nomJalons = trouverNom(principal, ONGLET_JALONS);
  const grilleJalons = nomJalons ? principal[nomJalons] : undefined;
  if (nomJalons && grilleJalons) {
    const iTitre = grilleJalons.findIndex((l) => l.some((c) => commencePar(c, TITRE_CALENDRIER)));
    for (let i = iTitre < 0 ? grilleJalons.length : iTitre + 1; i < grilleJalons.length; i++) {
      const ligne = grilleJalons[i] ?? [];
      if (ligne.every((c) => estVide(c))) break;
      if (ligne.some((c) => memeLibelle(c, 'N°'))) break;
      const kValeur = ligne.findIndex((c) => typeof c === 'number' || enDate(c) !== null);
      const kLibelle = ligne.findIndex(
        (c, k) => k !== kValeur && typeof c === 'string' && enDate(c) === null && /\p{L}/u.test(c),
      );
      if (kValeur < 0 || kLibelle < 0) continue;
      const libelle = String(ligne[kLibelle]).trim();
      const valeur = ligne[kValeur] ?? null;
      const m = meta(nomJalons, i + 1, kValeur + 1);
      entrees.push({
        cle: cleEntree(nomJalons, libelle, 'valeur'),
        onglet: nomJalons,
        groupe: 'calendrier',
        sousBloc: 'Hypothèses de calendrier',
        libelle,
        variante: 'valeur',
        ligne: i + 1,
        colonne: kValeur + 1,
        valeur,
        genre: genreEntree(libelle, valeur, m),
        choix: m?.choix ?? null,
        modifiable: !m?.formule,
        formule: !!m?.formule,
        sensible: false,
      });
    }
  }
  return entrees;
}

export interface DemandeEntree {
  cle: string;
  libelle: string;
  valeur: Cellule;
}

export type ResultatEntree = { ok: true; valeur: Cellule } | { ok: false; erreur: string };

/**
 * Contrôle une valeur pour une entrée. Les pourcentages s'échangent en fraction (0,0365),
 * comme le classeur les stocke ; la saisie « 3,65 » est convertie par `depuisSaisie`.
 */
export function validerEntree(e: Entree, brut: Cellule, revenusAutorises: boolean): ResultatEntree {
  if (e.formule) return { ok: false, erreur: 'cellule_formule' };
  if (!e.modifiable) return { ok: false, erreur: 'colonne_interdite' };
  if (e.sensible && !revenusAutorises) return { ok: false, erreur: 'revenus_bloques' };
  if (estVide(brut)) return { ok: true, valeur: null };
  switch (e.genre) {
    case 'montant':
    case 'nombre':
    case 'pourcent': {
      const n = enNombre(brut);
      if (n === null || !Number.isFinite(n) || Math.abs(n) >= 1e10)
        return { ok: false, erreur: 'nombre_invalide' };
      if (e.genre === 'pourcent' && (n < -1 || n > 1)) return { ok: false, erreur: 'nombre_invalide' };
      return { ok: true, valeur: Math.round(n * 1e8) / 1e8 };
    }
    case 'date': {
      const d = enDate(brut);
      return d ? { ok: true, valeur: d } : { ok: false, erreur: 'date_invalide' };
    }
    case 'choix': {
      const v = (e.choix ?? []).find((c) => memeLibelle(c, brut));
      if (v === undefined) return { ok: false, erreur: 'choix_invalide' };
      // Une liste de nombres (« 15 », « 20 », « 25 ») garde des nombres dans le classeur.
      const n = enNombre(v);
      return { ok: true, valeur: typeof e.valeur === 'number' && n !== null ? n : v };
    }
    default:
      return { ok: true, valeur: String(brut).slice(0, 500) };
  }
}

/** Texte tapé → valeur du classeur (« 3,65 » pour un pourcentage → 0,0365). */
export function depuisSaisie(genre: GenreEntree, texte: string): Cellule {
  const t = texte.trim();
  if (!t) return null;
  if (genre === 'pourcent') {
    const n = enNombre(t.replace('%', ''));
    return n === null ? t : Math.round((n / 100) * 1e8) / 1e8;
  }
  if (genre === 'montant' || genre === 'nombre') {
    const n = enNombre(t.replace('€', ''));
    return n === null ? t : n;
  }
  return t;
}

/** Valeur du classeur → texte pour le champ de saisie. */
export function versSaisie(genre: GenreEntree, v: Cellule): string {
  if (v === null) return '';
  if (genre === 'pourcent' && typeof v === 'number') {
    return String(Math.round(v * 100 * 1e6) / 1e6).replace('.', ',');
  }
  if (genre === 'date') return enDate(v) ?? String(v);
  if (typeof v === 'number') return String(v).replace('.', ',');
  return String(v);
}

/** Applique une saisie à une réponse « lire » (affichage immédiat ; le classeur recalcule le reste). */
export function appliquerEntree(reponse: ReponseLire, d: DemandeEntree): ReponseLire | null {
  const e = entreesModifiables(reponse.principal, reponse.saisies).find((x) => x.cle === d.cle);
  if (!e || !memeLibelle(e.libelle, d.libelle)) return null;
  const grille = (reponse.principal[e.onglet] ?? []).map((l) => [...l]);
  const ligne = grille[e.ligne - 1];
  if (!ligne) return null;
  while (ligne.length < e.colonne) ligne.push(null);
  ligne[e.colonne - 1] = d.valeur;
  return { ...reponse, principal: { ...reponse.principal, [e.onglet]: grille } };
}
