// Ajout d'un poste (ligne « lot » des onglets « Synthèse » et « Suivi ») ou d'une tâche
// (ligne de l'onglet « Détail ») dans le classeur des travaux d'une maison.
// Règles partagées par le script (insertion réelle) et l'application (affichage immédiat,
// file hors connexion, mode démonstration).
//
// Vocabulaire : dans l'application, un « poste » est un lot du classeur (« 05 Cuisine ») et une
// « tâche » est une ligne de « Détail » (colonne « Poste » du classeur).
//
// Principe, sans jamais modifier une formule existante :
// - tâche : une ligne est insérée dans « Détail » après la dernière tâche du même poste, par copie
//   de la ligne voisine (formules de chiffrage, listes, mises en forme), puis remplie ;
// - poste : dans « Synthèse » puis dans « Suivi », une ligne est insérée AVANT le dernier poste
//   (pour que les plages des totaux s'agrandissent d'elles-mêmes), copiée depuis ce dernier poste,
//   puis la ligne du bas reçoit le nouveau poste : l'ordre des postes est conservé.
import {
  enDate,
  enNombre,
  enStatutTravaux,
  enTexte,
  type Cellule,
  type Grille,
  type StatutTravaux,
} from './cellules.ts';
import { genreLot, trouverOnglet } from './analyse.ts';
import { enTva, ongletsDe } from './ecriture.ts';
import { memeLibelle, normaliser } from './libelles.ts';
import type { ReponseLire } from './modele.ts';
import { estMaison, SCHEMAS, type Maison } from './schemas.ts';
import { lireTableau, type TableauLu } from './tableaux.ts';

export interface DemandeAjoutLot {
  sorte: 'lot';
  maison: Maison;
  /** Nom du poste, par exemple « 11 Garage ». */
  nom: string;
  /** Enveloppe de 1re passe, en euros TTC. */
  enveloppe: number | null;
}

export interface DemandeAjoutPoste {
  sorte: 'poste';
  maison: Maison;
  /** Poste (lot) existant. */
  lot: string;
  /** Libellé de la tâche. */
  poste: string;
  quantite: number | null;
  unite: string;
  puFourniture: number | null;
  heuresParUnite: number | null;
  metier: string;
  /** Fraction : 0,1 pour 10 %. */
  tva: number | null;
  hypothese: string;
  statut: StatutTravaux;
  entreprise: string;
  devis: number | null;
  datePrevue: string | null;
  notes: string;
}

export type DemandeAjoutTravaux = DemandeAjoutLot | DemandeAjoutPoste;

export interface ContexteAjoutTravaux {
  /** Postes du suivi (lots ordinaires), dans l'ordre. */
  lots: string[];
  /** Tous les postes qui peuvent recevoir une tâche (lots et « Option »). */
  lotsTaches: string[];
  /** Métiers de l'onglet « Taux » (vide : métier libre). */
  metiers: string[];
  /** Tâches existantes, « poste|tâche » normalisés (une tâche est identifiée par ce couple). */
  taches: Set<string>;
}

/** Dernière ligne de « Détail » couverte par les formules des totaux ('Détail'!$A$2:$A$300). */
export const LIGNE_MAX_DETAIL = 300;
const LONGUEUR_NOM_MAX = 120;
const LONGUEUR_TEXTE_MAX = 2000;

const cleTache = (lot: string, poste: string) => `${normaliser(lot)}|${normaliser(poste)}`;

function tableau(onglets: Record<string, Grille>, nom: 'suiviLots' | 'detail'): TableauLu | null {
  const g = trouverOnglet(onglets, SCHEMAS[nom].onglet);
  return g ? lireTableau(g, SCHEMAS[nom]) : null;
}

export function contexteAjoutTravaux(onglets: Record<string, Grille>): ContexteAjoutTravaux {
  const tSuivi = tableau(onglets, 'suiviLots');
  const tDetail = tableau(onglets, 'detail');
  const lots: string[] = [];
  for (const l of tSuivi?.lignes ?? []) {
    const nom = enTexte(l.valeurs.lot ?? null);
    if (nom && genreLot(nom) === 'lot' && !lots.some((x) => memeLibelle(x, nom))) lots.push(nom);
  }
  const lotsTaches = [...lots];
  const taches = new Set<string>();
  for (const l of tDetail?.lignes ?? []) {
    const lot = enTexte(l.valeurs.lot ?? null);
    const poste = enTexte(l.valeurs.poste ?? null);
    if (!lot) continue;
    if (!lotsTaches.some((x) => memeLibelle(x, lot))) lotsTaches.push(lot);
    if (poste) taches.add(cleTache(lot, poste));
  }
  const grilleTaux = trouverOnglet(onglets, 'Taux') ?? [];
  const iMetier = grilleTaux.findIndex((l) => memeLibelle(l[0] ?? null, 'Métier'));
  const metiers: string[] = [];
  if (iMetier >= 0) {
    for (const l of grilleTaux.slice(iMetier + 1)) {
      const t = enTexte(l[0] ?? null);
      if (!t) break;
      metiers.push(t);
    }
  }
  return { lots, lotsTaches, metiers, taches };
}

/** Numéro proposé pour un nouveau poste : plus grand numéro en tête de nom + 1, sur deux chiffres. */
export function prochainNumeroLot(lots: string[]): string {
  let max = -1;
  for (const l of lots) {
    const m = /^\s*(\d{1,3})\b/.exec(l);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return String(max + 1).padStart(2, '0');
}

export type ResultatAjoutTravaux = { ok: true; demande: DemandeAjoutTravaux } | { ok: false; erreur: string };

const texte = (v: unknown, max = LONGUEUR_TEXTE_MAX): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

/** Nombre positif facultatif ; undefined si la valeur est invalide. */
function nombre(v: unknown, max: number): number | null | undefined {
  if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null;
  const n = enNombre(v as Cellule);
  if (n === null || n < 0 || n >= max) return undefined;
  return Math.round(n * 1000) / 1000;
}

/** Vérifie et normalise une demande d'ajout. */
export function validerAjoutTravaux(brut: unknown, c: ContexteAjoutTravaux): ResultatAjoutTravaux {
  const d = (brut ?? {}) as Record<string, unknown>;
  if (!estMaison(d.maison)) return { ok: false, erreur: 'maison_invalide' };
  const maison = d.maison;
  if (d.sorte === 'lot') {
    const nom = texte(d.nom, LONGUEUR_NOM_MAX).replace(/\s+/g, ' ');
    // Un numéro seul (« 11 ») n'est pas un nom.
    if (!nom || /^\d+$/.test(nom)) return { ok: false, erreur: 'libelle_manquant' };
    if (genreLot(nom) !== 'lot') return { ok: false, erreur: 'nom_reserve' };
    if (c.lotsTaches.some((x) => memeLibelle(x, nom))) return { ok: false, erreur: 'lot_existant' };
    const enveloppe = nombre(d.enveloppe, 1e8);
    if (enveloppe === undefined) return { ok: false, erreur: 'montant_invalide' };
    return { ok: true, demande: { sorte: 'lot', maison, nom, enveloppe } };
  }
  if (d.sorte !== 'poste') return { ok: false, erreur: 'type_invalide' };
  const lot = c.lotsTaches.find((x) => memeLibelle(x, d.lot as string));
  if (!lot) return { ok: false, erreur: 'lot_inconnu' };
  const poste = texte(d.poste, 300).replace(/\s+/g, ' ');
  if (!poste) return { ok: false, erreur: 'libelle_manquant' };
  if (c.taches.has(cleTache(lot, poste))) return { ok: false, erreur: 'poste_existant' };
  const quantite = nombre(d.quantite, 1e7);
  const heuresParUnite = nombre(d.heuresParUnite, 1e5);
  if (quantite === undefined || heuresParUnite === undefined) return { ok: false, erreur: 'nombre_invalide' };
  const puFourniture = nombre(d.puFourniture, 1e8);
  const devis = nombre(d.devis, 1e9);
  if (puFourniture === undefined || devis === undefined) return { ok: false, erreur: 'montant_invalide' };
  let tva: number | null = null;
  if (!(d.tva === null || d.tva === undefined || d.tva === '')) {
    tva = enTva(d.tva as Cellule);
    if (tva === null) return { ok: false, erreur: 'tva_invalide' };
  }
  let metier = texte(d.metier, 100);
  if (metier && c.metiers.length > 0) {
    const connu = c.metiers.find((x) => memeLibelle(x, metier));
    // Un métier absent de « Taux » ferait échouer la recherche du taux horaire.
    if (!connu) return { ok: false, erreur: 'metier_inconnu' };
    metier = connu;
  }
  const statut = enStatutTravaux((d.statut ?? 'À chiffrer') as Cellule);
  if (!statut) return { ok: false, erreur: 'statut_invalide' };
  let datePrevue: string | null = null;
  if (typeof d.datePrevue === 'string' && d.datePrevue.trim()) {
    datePrevue = enDate(d.datePrevue);
    if (!datePrevue) return { ok: false, erreur: 'date_invalide' };
  }
  return {
    ok: true,
    demande: {
      sorte: 'poste',
      maison,
      lot,
      poste,
      quantite,
      unite: texte(d.unite, 40),
      puFourniture,
      heuresParUnite,
      metier,
      tva,
      hypothese: texte(d.hypothese),
      statut,
      entreprise: texte(d.entreprise, 200),
      devis,
      datePrevue,
      notes: texte(d.notes),
    },
  };
}

/** Ligne (base 1) du dernier poste ordinaire de « Suivi », ou null. */
export function dernierLotSuivi(t: TableauLu): number | null {
  const lots = t.lignes.filter((l) => {
    const nom = enTexte(l.valeurs.lot ?? null);
    return nom !== null && genreLot(nom) === 'lot';
  });
  return lots.length ? lots[lots.length - 1]!.ligne : null;
}

/**
 * Tableau des postes de l'onglet « Synthèse » du classeur des travaux : en-têtes « Lot | Total TTC… »,
 * puis un poste par ligne jusqu'à la première ligne sans nom. Renvoie la ligne (base 1) du dernier
 * poste et la colonne (base 0) des noms, ou null.
 */
export function dernierLotSynthese(grille: Grille): { ligne: number; colonne: number } | null {
  for (let i = 0; i < grille.length; i++) {
    const l = grille[i] ?? [];
    const k = l.findIndex((c) => memeLibelle(c, 'Lot'));
    if (k < 0 || !l.some((c) => memeLibelle(c, 'Total TTC'))) continue;
    let derniere: number | null = null;
    for (let j = i + 1; j < grille.length; j++) {
      const nom = enTexte(grille[j]?.[k] ?? null);
      if (!nom || genreLot(nom) !== 'lot') break;
      derniere = j + 1;
    }
    return derniere === null ? null : { ligne: derniere, colonne: k };
  }
  return null;
}

/** Ligne (base 1) de « Détail » après laquelle insérer une tâche, ou une erreur. */
export function positionTache(t: TableauLu, lot: string): { apres: number } | { erreur: string } {
  const lignes = t.lignes.filter((l) => enTexte(l.valeurs.poste ?? null) || enTexte(l.valeurs.lot ?? null));
  const duLot = lignes.filter((l) => memeLibelle(l.valeurs.lot, lot));
  const repere = duLot[duLot.length - 1] ?? lignes[lignes.length - 1];
  // Sans ligne à copier, les formules de chiffrage manqueraient : on refuse.
  if (!repere) return { erreur: 'tableau_vide' };
  if (repere.ligne >= LIGNE_MAX_DETAIL) return { erreur: 'tableau_plein' };
  return { apres: repere.ligne };
}

/** Valeurs d'une nouvelle tâche, par clé de colonne de « Détail ». */
export function valeursTache(d: DemandeAjoutPoste): Record<string, Cellule> {
  const vide = (s: string) => (s ? s : null);
  return {
    lot: d.lot,
    poste: d.poste,
    quantite: d.quantite,
    unite: vide(d.unite),
    puFourniture: d.puFourniture,
    heuresParUnite: d.heuresParUnite,
    metier: vide(d.metier),
    tva: d.tva,
    hypothese: vide(d.hypothese),
    statut: d.statut,
    entreprise: vide(d.entreprise),
    devis: d.devis,
    datePrevue: d.datePrevue,
    notes: vide(d.notes),
  };
}

function insererLigne(
  grille: Grille,
  t: TableauLu,
  position: number,
  valeurs: Record<string, Cellule>,
): Grille {
  const largeur = Math.max(t.enTetes.length, ...Object.values(t.colonnes).map((k) => k + 1));
  const ligne: Cellule[] = Array.from({ length: largeur }, () => null);
  for (const [cle, v] of Object.entries(valeurs)) {
    const k = t.colonnes[cle];
    if (k !== undefined) ligne[k] = v;
  }
  const copie = grille.map((l) => [...l]);
  copie.splice(position - 1, 0, ligne);
  return copie;
}

/**
 * Applique un ajout à une réponse « lire » (affichage immédiat, démonstration) : seuls « Suivi » et
 * « Détail » sont mis à jour, les montants calculés par le classeur arriveront à la relecture.
 * Renvoie null si l'ajout est impossible.
 */
export function appliquerAjoutTravaux(reponse: ReponseLire, d: DemandeAjoutTravaux): ReponseLire | null {
  const source = ongletsDe(reponse, 'travaux', d.maison);
  if (!source) return null;
  const onglets = { ...source };
  const nomOnglet = (nom: string) => Object.keys(onglets).find((k) => memeLibelle(k, nom));
  const kSuivi = nomOnglet(SCHEMAS.suiviLots.onglet);
  const tSuivi = kSuivi ? lireTableau(onglets[kSuivi] ?? [], SCHEMAS.suiviLots) : null;

  if (d.sorte === 'lot') {
    if (!kSuivi || !tSuivi) return null;
    const apres = dernierLotSuivi(tSuivi) ?? tSuivi.ligneEnTetes;
    onglets[kSuivi] = insererLigne(onglets[kSuivi] ?? [], tSuivi, apres + 1, {
      lot: d.nom,
      enveloppe: d.enveloppe ?? 0,
      chiffrage: 0,
      ecartChiffrage: -(d.enveloppe ?? 0),
      devis: 0,
      facture: 0,
      paye: 0,
      postes: 0,
      postesTermines: 0,
    });
  } else {
    const kDetail = nomOnglet(SCHEMAS.detail.onglet);
    const tDetail = kDetail ? lireTableau(onglets[kDetail] ?? [], SCHEMAS.detail) : null;
    if (!kDetail || !tDetail) return null;
    const lignes = tDetail.lignes;
    const duLot = lignes.filter((l) => memeLibelle(l.valeurs.lot, d.lot));
    const apres = (duLot[duLot.length - 1] ?? lignes[lignes.length - 1])?.ligne ?? tDetail.ligneEnTetes;
    onglets[kDetail] = insererLigne(onglets[kDetail] ?? [], tDetail, apres + 1, valeursTache(d));
    // Compte de tâches du poste dans « Suivi » (recalculé par le classeur à la relecture).
    const lSuivi = tSuivi?.lignes.find((l) => memeLibelle(l.valeurs.lot, d.lot));
    const kPostes = tSuivi?.colonnes.postes;
    if (kSuivi && lSuivi && kPostes !== undefined) {
      const grille = (onglets[kSuivi] ?? []).map((l) => [...l]);
      const rangee = grille[lSuivi.ligne - 1] ?? [];
      rangee[kPostes] = (enNombre(rangee[kPostes] ?? null) ?? 0) + 1;
      grille[lSuivi.ligne - 1] = rangee;
      onglets[kSuivi] = grille;
    }
  }
  return d.maison === 'vente' ? { ...reponse, travauxVente: onglets } : { ...reponse, travaux: onglets };
}
