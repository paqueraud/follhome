// Écritures : contrôle de la liste fermée et des valeurs, et application d'une écriture
// à une réponse « lire » (pour l'affichage immédiat, la file hors connexion et la démonstration).
// Le script refait les mêmes contrôles avant d'écrire dans le classeur.
import {
  enDate,
  enNombre,
  enStatut,
  enStatutTravaux,
  estVide,
  type Cellule,
  type Grille,
} from './cellules.ts';
import { normaliser } from './libelles.ts';
import type { ReponseLire } from './modele.ts';
import { estMaison, SCHEMAS, type Classeur, type Maison, type NomTableau } from './schemas.ts';
import { lireTableau, trouverLigne } from './tableaux.ts';

export interface DemandeEcriture {
  /** Tableau visé (clé de SCHEMAS). */
  tableau: NomTableau;
  /** Clés de la ligne : { n } ou { lot, poste }. */
  cle: Record<string, string>;
  /** Libellé attendu de la ligne, vérifié avant d'écrire. */
  libelle: string;
  /** Colonne visée (clé du schéma). */
  colonne: string;
  valeur: Cellule;
  /** Tableaux du classeur des travaux : maison visée (achetée par défaut). */
  maison?: Maison;
}

export type ResultatValidation = { ok: true; valeur: Cellule } | { ok: false; erreur: string };

const LONGUEUR_TEXTE_MAX = 2000;
const COLONNES_DATE = new Set(['faitLe', 'datePrevue']);
const COLONNES_MONTANT = new Set(['devis', 'facture', 'paye', 'puFourniture']);
/** Nombres positifs sans arrondi au centime. */
const COLONNES_NOMBRE = new Set(['quantite', 'heuresParUnite']);

/** Onglets d'une réponse « lire » pour un classeur et une maison (null si absents). */
export function ongletsDe(
  reponse: Pick<ReponseLire, 'principal' | 'travaux' | 'travauxVente'>,
  classeur: Classeur,
  maison: Maison = 'achat',
): Record<string, Grille> | null {
  if (classeur === 'principal') return reponse.principal;
  return maison === 'vente' ? (reponse.travauxVente ?? null) : reponse.travaux;
}

export function estTableauConnu(t: unknown): t is NomTableau {
  return typeof t === 'string' && Object.prototype.hasOwnProperty.call(SCHEMAS, t);
}

/** Vérifie qu'une écriture est autorisée et normalise sa valeur. */
export function validerEcriture(d: Partial<DemandeEcriture>): ResultatValidation {
  if (!estTableauConnu(d.tableau)) return { ok: false, erreur: 'tableau_interdit' };
  const schema = SCHEMAS[d.tableau];
  if (typeof d.colonne !== 'string' || !(schema.modifiables as string[]).includes(d.colonne)) {
    return { ok: false, erreur: 'colonne_interdite' };
  }
  if (!d.cle || typeof d.cle !== 'object' || schema.cles.some((k) => estVide(d.cle?.[k] ?? null))) {
    return { ok: false, erreur: 'cle_manquante' };
  }
  if (typeof d.libelle !== 'string') return { ok: false, erreur: 'libelle_manquant' };
  if (d.maison !== undefined && (!estMaison(d.maison) || schema.classeur !== 'travaux'))
    return { ok: false, erreur: 'maison_invalide' };
  const v = d.valeur ?? null;
  if (d.colonne === 'statut') {
    const s = d.tableau === 'detail' ? enStatutTravaux(v) : enStatut(v);
    return s ? { ok: true, valeur: s } : { ok: false, erreur: 'statut_invalide' };
  }
  if (estVide(v)) return { ok: true, valeur: null };
  if (COLONNES_DATE.has(d.colonne)) {
    const date = enDate(v);
    return date ? { ok: true, valeur: date } : { ok: false, erreur: 'date_invalide' };
  }
  if (COLONNES_MONTANT.has(d.colonne)) {
    const n = enNombre(v);
    return n !== null && n >= 0 && n < 1e9
      ? { ok: true, valeur: Math.round(n * 100) / 100 }
      : { ok: false, erreur: 'montant_invalide' };
  }
  if (COLONNES_NOMBRE.has(d.colonne)) {
    const n = enNombre(v);
    return n !== null && n >= 0 && n < 1e7
      ? { ok: true, valeur: Math.round(n * 1000) / 1000 }
      : { ok: false, erreur: 'nombre_invalide' };
  }
  if (d.colonne === 'tva') {
    const n = enTva(v);
    return n !== null ? { ok: true, valeur: n } : { ok: false, erreur: 'tva_invalide' };
  }
  return { ok: true, valeur: String(v).slice(0, LONGUEUR_TEXTE_MAX) };
}

/** Taux de TVA en fraction : 0,1, « 10 », « 10 % » et « 5,5 % » sont acceptés. */
export function enTva(v: Cellule): number | null {
  const texte = typeof v === 'string' ? v.replace('%', '').trim() : v;
  const n = enNombre(texte);
  if (n === null || n < 0) return null;
  const fraction = n > 1 ? n / 100 : n;
  return fraction <= 0.3 ? Math.round(fraction * 10000) / 10000 : null;
}

/**
 * Écritures à faire réellement pour une demande, règles métier comprises :
 * passer une démarche à « Fait » renseigne « Fait le » avec la date du jour,
 * la repasser à un autre statut vide « Fait le ».
 */
export function ecrituresDerivees(d: DemandeEcriture, aujourdhui: string): DemandeEcriture[] {
  const liste = [d];
  if (d.tableau === 'aFaire' && d.colonne === 'statut') {
    liste.push({ ...d, colonne: 'faitLe', valeur: d.valeur === 'Fait' ? aujourdhui : null });
  }
  return liste;
}

function copierGrille(g: Grille): Grille {
  return g.map((l) => [...l]);
}

/**
 * Applique des écritures à une réponse « lire », sans la modifier.
 * Renvoie null si la ligne est introuvable ou si son libellé a changé.
 */
export function appliquerEcritures(reponse: ReponseLire, ecritures: DemandeEcriture[]): ReponseLire | null {
  const suivante: ReponseLire = {
    ...reponse,
    principal: { ...reponse.principal },
    travaux: { ...reponse.travaux },
    ...(reponse.travauxVente ? { travauxVente: { ...reponse.travauxVente } } : {}),
  };
  for (const e of ecritures) {
    const schema = SCHEMAS[e.tableau];
    const onglets = ongletsDe(suivante, schema.classeur, e.maison);
    if (!onglets) return null;
    const nomOnglet = Object.keys(onglets).find((k) => normaliser(k) === normaliser(schema.onglet));
    if (nomOnglet === undefined) return null;
    const grille = copierGrille(onglets[nomOnglet] ?? []);
    const tableau = lireTableau(grille, schema);
    if (!tableau) return null;
    const ligne = trouverLigne(tableau, e.cle);
    if (!ligne || normaliser(ligne.valeurs[schema.colonneLibelle]) !== normaliser(e.libelle)) return null;
    const k = tableau.colonnes[e.colonne];
    if (k === undefined) continue; // colonne absente du classeur : rien à afficher
    const rangee = grille[ligne.ligne - 1] ?? [];
    while (rangee.length <= k) rangee.push(null);
    rangee[k] = e.valeur;
    grille[ligne.ligne - 1] = rangee;
    onglets[nomOnglet] = grille;
  }
  return suivante;
}
