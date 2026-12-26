// Modification et suppression d'un poste (lot du classeur) ou d'une tâche (ligne de « Détail »)
// dans le classeur des travaux d'une maison. Règles partagées par le script (écriture réelle) et
// l'application (affichage immédiat, file hors connexion, mode démonstration).
//
// Principe, sans jamais modifier une formule existante :
// - tâche renommée ou changée de poste : cellules « Lot » et « Poste » de sa ligne de « Détail » ;
// - tâche supprimée : sa ligne de « Détail » est supprimée (jamais la dernière : elle sert de modèle) ;
// - poste renommé : nom dans « Synthèse » (« Suivi » le reprend par formule) et dans la colonne
//   « Lot » de chacune de ses tâches ; enveloppe : cellule « Enveloppe » de « Suivi » ;
// - poste supprimé : ses tâches, puis sa ligne de « Suivi », puis sa ligne de « Synthèse ».
//   Les plages des totaux se resserrent d'elles-mêmes. Jamais le dernier poste.
// Un groupe « Option : … » (présent seulement dans « Détail ») se renomme ou se supprime avec ses tâches.
import { enNombre, enTexte, type Cellule, type Grille } from './cellules.ts';
import { genreLot, trouverOnglet } from './analyse.ts';
import { contexteAjoutTravaux, type ContexteAjoutTravaux } from './ajoutTravaux.ts';
import { ongletsDe } from './ecriture.ts';
import { memeLibelle, normaliser } from './libelles.ts';
import type { ReponseLire } from './modele.ts';
import { estMaison, SCHEMAS, type Maison } from './schemas.ts';
import { lireTableau, type TableauLu } from './tableaux.ts';

export interface DemandeModifTache {
  sorte: 'modifierTache';
  maison: Maison;
  lot: string;
  poste: string;
  nouveauLot: string;
  nouveauPoste: string;
}

export interface DemandeSupprTache {
  sorte: 'supprimerTache';
  maison: Maison;
  lot: string;
  poste: string;
}

export interface DemandeModifLot {
  sorte: 'modifierLot';
  maison: Maison;
  lot: string;
  nouveauNom: string;
  /** Enveloppe de 1re passe TTC ; undefined : inchangée (groupe d'options). */
  enveloppe?: number | null;
}

export interface DemandeSupprLot {
  sorte: 'supprimerLot';
  maison: Maison;
  lot: string;
}

export type DemandeModifTravaux = DemandeModifTache | DemandeSupprTache | DemandeModifLot | DemandeSupprLot;

export const SORTES_MODIF = ['modifierTache', 'supprimerTache', 'modifierLot', 'supprimerLot'] as const;

export function estModifTravaux(d: unknown): d is { sorte: DemandeModifTravaux['sorte'] } {
  return (
    !!d &&
    typeof d === 'object' &&
    (SORTES_MODIF as readonly string[]).includes((d as { sorte?: unknown }).sorte as string)
  );
}

export interface ContexteModifTravaux extends ContexteAjoutTravaux {
  /** Nombre de tâches par poste (clé : nom normalisé). */
  tachesParLot: Record<string, number>;
  /** Nombre total de lignes de tâches de « Détail ». */
  nbTaches: number;
}

const LONGUEUR_NOM_MAX = 120;
const cleTache = (lot: string, poste: string) => `${normaliser(lot)}|${normaliser(poste)}`;

function lignesTaches(t: TableauLu) {
  return t.lignes.filter((l) => enTexte(l.valeurs.lot ?? null) || enTexte(l.valeurs.poste ?? null));
}

export function contexteModifTravaux(onglets: Record<string, Grille>): ContexteModifTravaux {
  const base = contexteAjoutTravaux(onglets);
  const g = trouverOnglet(onglets, SCHEMAS.detail.onglet);
  const t = g ? lireTableau(g, SCHEMAS.detail) : null;
  const tachesParLot: Record<string, number> = {};
  const lignes = t ? lignesTaches(t) : [];
  for (const l of lignes) {
    const lot = enTexte(l.valeurs.lot ?? null);
    if (lot) tachesParLot[normaliser(lot)] = (tachesParLot[normaliser(lot)] ?? 0) + 1;
  }
  return { ...base, tachesParLot, nbTaches: lignes.length };
}

export type ResultatModifTravaux = { ok: true; demande: DemandeModifTravaux } | { ok: false; erreur: string };

const texte = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';

/** Vérifie et normalise une demande de modification ou de suppression. */
export function validerModifTravaux(brut: unknown, c: ContexteModifTravaux): ResultatModifTravaux {
  const d = (brut ?? {}) as Record<string, unknown>;
  if (!estMaison(d.maison)) return { ok: false, erreur: 'maison_invalide' };
  const maison = d.maison;
  const lot = c.lotsTaches.find((x) => memeLibelle(x, d.lot as string));
  if (!lot) return { ok: false, erreur: 'lot_inconnu' };
  const nbDuLot = c.tachesParLot[normaliser(lot)] ?? 0;
  const estLotSuivi = c.lots.some((x) => memeLibelle(x, lot));

  if (d.sorte === 'modifierTache' || d.sorte === 'supprimerTache') {
    const poste = texte(d.poste, 300);
    if (!poste || !c.taches.has(cleTache(lot, poste))) return { ok: false, erreur: 'tache_inconnue' };
    if (d.sorte === 'supprimerTache') {
      if (c.nbTaches <= 1) return { ok: false, erreur: 'derniere_tache' };
      return { ok: true, demande: { sorte: 'supprimerTache', maison, lot, poste } };
    }
    const nouveauLot = c.lotsTaches.find((x) => memeLibelle(x, d.nouveauLot as string));
    if (!nouveauLot) return { ok: false, erreur: 'lot_inconnu' };
    const nouveauPoste = texte(d.nouveauPoste, 300);
    if (!nouveauPoste) return { ok: false, erreur: 'libelle_manquant' };
    const memeTache = cleTache(lot, poste) === cleTache(nouveauLot, nouveauPoste);
    if (!memeTache && c.taches.has(cleTache(nouveauLot, nouveauPoste)))
      return { ok: false, erreur: 'poste_existant' };
    if (nouveauLot === lot && nouveauPoste === poste) return { ok: false, erreur: 'rien_a_modifier' };
    return { ok: true, demande: { sorte: 'modifierTache', maison, lot, poste, nouveauLot, nouveauPoste } };
  }

  if (d.sorte === 'supprimerLot') {
    if (estLotSuivi && c.lots.length <= 1) return { ok: false, erreur: 'dernier_poste' };
    if (nbDuLot > 0 && nbDuLot >= c.nbTaches) return { ok: false, erreur: 'derniere_tache' };
    return { ok: true, demande: { sorte: 'supprimerLot', maison, lot } };
  }

  if (d.sorte !== 'modifierLot') return { ok: false, erreur: 'type_invalide' };
  const nouveauNom = texte(d.nouveauNom, LONGUEUR_NOM_MAX);
  if (!nouveauNom || /^\d+$/.test(nouveauNom)) return { ok: false, erreur: 'libelle_manquant' };
  // Le genre décide des totaux : un poste reste un poste, un groupe d'options reste une option.
  const genre = genreLot(lot);
  if (genreLot(nouveauNom) !== genre)
    return { ok: false, erreur: genre === 'option' ? 'option_requise' : 'nom_reserve' };
  if (genre === 'option' && /^\s*option/i.test(lot) && !/^\s*option/i.test(nouveauNom))
    return { ok: false, erreur: 'option_requise' };
  if (!memeLibelle(nouveauNom, lot) && c.lotsTaches.some((x) => memeLibelle(x, nouveauNom)))
    return { ok: false, erreur: 'lot_existant' };
  const demande: DemandeModifLot = { sorte: 'modifierLot', maison, lot, nouveauNom };
  if (estLotSuivi && d.enveloppe !== undefined) {
    if (d.enveloppe === null || (typeof d.enveloppe === 'string' && d.enveloppe.trim() === '')) {
      demande.enveloppe = null;
    } else {
      const n = enNombre(d.enveloppe as Cellule);
      if (n === null || n < 0 || n >= 1e8) return { ok: false, erreur: 'montant_invalide' };
      demande.enveloppe = Math.round(n * 100) / 100;
    }
  }
  return { ok: true, demande };
}

/**
 * Lignes (base 1) du poste `nom` dans le tableau des postes de « Synthèse » (en-têtes « Lot | Total TTC »),
 * avec la colonne (base 0) des noms ; null si absent.
 */
export function ligneLotSynthese(grille: Grille, nom: string): { ligne: number; colonne: number } | null {
  for (let i = 0; i < grille.length; i++) {
    const l = grille[i] ?? [];
    const k = l.findIndex((c) => memeLibelle(c, 'Lot'));
    if (k < 0 || !l.some((c) => memeLibelle(c, 'Total TTC'))) continue;
    for (let j = i + 1; j < grille.length; j++) {
      const v = enTexte(grille[j]?.[k] ?? null);
      if (!v) break;
      if (memeLibelle(v, nom)) return { ligne: j + 1, colonne: k };
    }
    return null;
  }
  return null;
}

/** Lignes (base 1) des tâches d'un poste dans « Détail », de haut en bas. */
export function lignesTachesDuLot(t: TableauLu, lot: string): number[] {
  return lignesTaches(t)
    .filter((l) => memeLibelle(l.valeurs.lot, lot))
    .map((l) => l.ligne);
}

/** Ligne (base 1) d'une tâche dans « Détail », ou null. */
export function ligneTache(t: TableauLu, lot: string, poste: string): number | null {
  const l = t.lignes.find((x) => memeLibelle(x.valeurs.lot, lot) && memeLibelle(x.valeurs.poste, poste));
  return l ? l.ligne : null;
}

/**
 * Applique une modification à une réponse « lire » (affichage immédiat, démonstration) :
 * « Suivi » et « Détail » sont mis à jour, les totaux arriveront à la relecture.
 * Renvoie null si la modification n'est plus applicable.
 */
export function appliquerModifTravaux(reponse: ReponseLire, d: DemandeModifTravaux): ReponseLire | null {
  const source = ongletsDe(reponse, 'travaux', d.maison);
  if (!source) return null;
  const onglets = { ...source };
  const nomOnglet = (nom: string) => Object.keys(onglets).find((k) => memeLibelle(k, nom));
  const kDetail = nomOnglet(SCHEMAS.detail.onglet);
  const kSuivi = nomOnglet(SCHEMAS.suiviLots.onglet);
  const gDetail = kDetail ? (onglets[kDetail] ?? []).map((l) => [...l]) : null;
  const gSuivi = kSuivi ? (onglets[kSuivi] ?? []).map((l) => [...l]) : null;
  const tDetail = gDetail ? lireTableau(gDetail, SCHEMAS.detail) : null;
  const tSuivi = gSuivi ? lireTableau(gSuivi, SCHEMAS.suiviLots) : null;
  if (!gDetail || !tDetail || !kDetail) return null;

  const ecrire = (g: Grille, ligne: number, k: number | undefined, v: Cellule) => {
    if (k === undefined) return;
    const r = g[ligne - 1] ?? [];
    while (r.length <= k) r.push(null);
    r[k] = v;
    g[ligne - 1] = r;
  };
  const supprimer = (g: Grille, lignes: number[]) => {
    for (const n of [...lignes].sort((a, b) => b - a)) g.splice(n - 1, 1);
  };
  const lSuivi = tSuivi?.lignes.find((l) => memeLibelle(l.valeurs.lot, d.lot));

  switch (d.sorte) {
    case 'modifierTache': {
      const n = ligneTache(tDetail, d.lot, d.poste);
      if (n === null) return null;
      ecrire(gDetail, n, tDetail.colonnes.lot, d.nouveauLot);
      ecrire(gDetail, n, tDetail.colonnes.poste, d.nouveauPoste);
      break;
    }
    case 'supprimerTache': {
      const n = ligneTache(tDetail, d.lot, d.poste);
      if (n === null) return null;
      supprimer(gDetail, [n]);
      break;
    }
    case 'modifierLot': {
      for (const n of lignesTachesDuLot(tDetail, d.lot))
        ecrire(gDetail, n, tDetail.colonnes.lot, d.nouveauNom);
      if (gSuivi && tSuivi && lSuivi) {
        ecrire(gSuivi, lSuivi.ligne, tSuivi.colonnes.lot, d.nouveauNom);
        if (d.enveloppe !== undefined) ecrire(gSuivi, lSuivi.ligne, tSuivi.colonnes.enveloppe, d.enveloppe);
      }
      break;
    }
    case 'supprimerLot': {
      supprimer(gDetail, lignesTachesDuLot(tDetail, d.lot));
      if (gSuivi && lSuivi) supprimer(gSuivi, [lSuivi.ligne]);
      break;
    }
  }
  onglets[kDetail] = gDetail;
  if (kSuivi && gSuivi) onglets[kSuivi] = gSuivi;
  return d.maison === 'vente' ? { ...reponse, travauxVente: onglets } : { ...reponse, travaux: onglets };
}
