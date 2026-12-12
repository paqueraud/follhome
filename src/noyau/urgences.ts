// Calcul des urgences, de la prochaine étape, de l'avancement et des rappels.
// Règles : skill « echeances-et-rappels ». Partagé par l'application et le script.
import { estOuvert, type Statut } from './cellules.ts';
import { dernierJourOuvre, ecartJours, raisonNonOuvre } from './dates.ts';
import type { Demarche, Jalon, Modele, PointVigilance } from './modele.ts';

export type TypeElement = 'jalon' | 'vigilance' | 'demarche';
export type Niveau = 'retard' | 'critique' | 'proche' | 'avenir' | 'plusTard';

export interface ElementSuivi {
  type: TypeElement;
  n: string;
  libelle: string;
  /** Date lue dans le classeur. */
  date: string | null;
  statut: Statut | null;
  qui: string | null;
  commentFaire: string | null;
  /** Avertissement de « Contrôle de cohérence » (jalons seulement). */
  avertissement: string | null;
}

export interface Echeance extends ElementSuivi {
  date: string;
  /** Jour où agir : la date, ou le dernier jour ouvré qui la précède. */
  dateAction: string;
  /** Raison du décalage (« samedi », « Noël »…), null si la date est ouvrée. */
  decalage: string | null;
  /** dateAction − aujourd'hui, en jours. */
  ecart: number;
  niveau: Niveau;
}

const ORDRE_TYPE: Record<TypeElement, number> = { jalon: 0, vigilance: 1, demarche: 2 };

export function niveauPourEcart(ecart: number): Niveau {
  if (ecart < 0) return 'retard';
  if (ecart <= 7) return 'critique';
  if (ecart <= 15) return 'proche';
  if (ecart <= 30) return 'avenir';
  return 'plusTard';
}

export function depuisJalon(j: Jalon): ElementSuivi {
  return {
    type: 'jalon',
    n: j.n,
    libelle: j.libelle,
    date: j.date,
    statut: j.statut,
    qui: j.responsable,
    commentFaire: j.commentFaire,
    avertissement: j.avertissement,
  };
}

export function depuisDemarche(d: Demarche): ElementSuivi {
  return {
    type: 'demarche',
    n: d.n,
    libelle: d.libelle,
    date: d.dateCible,
    statut: d.statut,
    qui: d.responsable,
    commentFaire: d.commentFaire,
    avertissement: null,
  };
}

export function depuisVigilance(p: PointVigilance): ElementSuivi {
  return {
    type: 'vigilance',
    n: p.n,
    libelle: p.libelle,
    date: p.echeance,
    statut: p.statut,
    qui: p.qui,
    commentFaire: p.parade,
    avertissement: null,
  };
}

/** Tous les éléments suivis du modèle : jalons, points de vigilance, démarches. */
export function elementsSuivis(m: Pick<Modele, 'jalons' | 'demarches' | 'vigilance'>): ElementSuivi[] {
  return [
    ...m.jalons.map(depuisJalon),
    ...m.vigilance.map(depuisVigilance),
    ...m.demarches.map(depuisDemarche),
  ];
}

/** Calcule l'échéance d'un élément daté ; null s'il n'a pas de date. */
export function calculerEcheance(e: ElementSuivi, aujourdhui: string): Echeance | null {
  if (!e.date) return null;
  const dateAction = dernierJourOuvre(e.date);
  const ecart = ecartJours(aujourdhui, dateAction);
  return {
    ...e,
    date: e.date,
    dateAction,
    decalage: raisonNonOuvre(e.date),
    ecart,
    niveau: niveauPourEcart(ecart),
  };
}

export function comparerEcheances(a: Echeance, b: Echeance): number {
  return (
    a.dateAction.localeCompare(b.dateAction) ||
    ORDRE_TYPE[a.type] - ORDRE_TYPE[b.type] ||
    a.n.localeCompare(b.n, 'fr', { numeric: true })
  );
}

/** Échéances de tous les éléments ouverts et datés, triées. */
export function echeancesOuvertes(elements: ElementSuivi[], aujourdhui: string): Echeance[] {
  return elements
    .filter((e) => estOuvert(e.statut))
    .map((e) => calculerEcheance(e, aujourdhui))
    .filter((e): e is Echeance => e !== null)
    .sort(comparerEcheances);
}

/**
 * Échéances critiques : éléments ouverts en retard ou à `horizon` jours au plus,
 * plus les jalons ouverts qui portent un avertissement de cohérence, quel que soit leur écart.
 * Tri : par date d'action croissante (les retards viennent donc d'abord, du plus ancien),
 * puis jalons, points de vigilance, démarches.
 */
export function echeancesCritiques(elements: ElementSuivi[], aujourdhui: string, horizon = 30): Echeance[] {
  return echeancesOuvertes(elements, aujourdhui).filter(
    (e) => e.ecart <= horizon || e.avertissement !== null,
  );
}

/** Éléments ouverts sans date : listés à part. */
export function elementsSansDate(elements: ElementSuivi[]): ElementSuivi[] {
  return elements.filter((e) => estOuvert(e.statut) && !e.date);
}

/**
 * Prochaine étape : le plus ancien jalon ouvert en retard s'il y en a,
 * sinon le jalon ouvert à venir le plus proche.
 */
export function prochaineEtape(jalons: Jalon[], aujourdhui: string): Echeance | null {
  const echeances = echeancesOuvertes(jalons.map(depuisJalon), aujourdhui);
  return echeances[0] ?? null;
}

export interface Avancement {
  fermes: number;
  total: number;
  /** Fraction 0..1, null si aucun élément compté. */
  part: number | null;
}

/** Part des éléments « Fait », « Sans objet » exclu du dénominateur. */
export function avancement(statuts: (Statut | null)[]): Avancement {
  const comptes = statuts.filter((s) => s !== 'Sans objet');
  const fermes = comptes.filter((s) => s === 'Fait').length;
  return { fermes, total: comptes.length, part: comptes.length ? fermes / comptes.length : null };
}

export interface ReglesRappel {
  /** Écarts (en jours) qui déclenchent un rappel. */
  seuils: number[];
  /** Seuil supplémentaire pour les éléments avec avertissement de cohérence. */
  seuilAvertissement: number;
}

export const REGLES_RAPPEL_DEFAUT: ReglesRappel = { seuils: [14, 7, 3, 1, 0], seuilAvertissement: 21 };

export type GroupeRappel = 'retard' | 'imminent' | 'semaine' | 'quinzaine' | 'anticipation';

export function groupeRappel(ecart: number): GroupeRappel {
  if (ecart < 0) return 'retard';
  if (ecart <= 1) return 'imminent';
  if (ecart <= 7) return 'semaine';
  if (ecart <= 14) return 'quinzaine';
  return 'anticipation';
}

/** Éléments à rappeler aujourd'hui : écart égal à un seuil, ou retard (chaque jour). */
export function rappelsDuJour(
  elements: ElementSuivi[],
  aujourdhui: string,
  regles: ReglesRappel = REGLES_RAPPEL_DEFAUT,
): Echeance[] {
  return echeancesOuvertes(elements, aujourdhui).filter(
    (e) =>
      e.ecart < 0 ||
      regles.seuils.includes(e.ecart) ||
      (e.avertissement !== null && e.ecart === regles.seuilAvertissement),
  );
}
