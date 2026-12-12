// Filtrage des données qui révèlent les revenus du foyer, appliqué par le script
// avant tout envoi, sauf si l'option « revenus et charges » est active.
import { type Grille } from './cellules.ts';
import { commencePar } from './libelles.ts';
import { analyserSynthese } from './synthese.ts';
import { SCHEMAS } from './schemas.ts';
import { trouverLigneEnTetes } from './tableaux.ts';

export interface ResultatFiltre {
  grille: Grille;
  /** Nombre de lignes ou de colonnes retirées. */
  retirees: number;
}

/** Retire de « Synthèse » les lignes sensibles (remplacées par des lignes vides pour garder les numéros). */
export function filtrerSynthese(grille: Grille): ResultatFiltre {
  const sensibles = new Set(
    analyserSynthese(grille)
      .filter((l) => l.sensible)
      .map((l) => l.ligne - 1),
  );
  return {
    grille: grille.map((ligne, i) => (sensibles.has(i) ? ligne.map(() => null) : ligne)),
    retirees: sensibles.size,
  };
}

/**
 * Dans « Échéancier » : vide les colonnes dont l'en-tête commence par « Solde »,
 * et les lignes de totaux au-dessus des en-têtes (elles peuvent contenir des soldes).
 */
export function filtrerEcheancier(grille: Grille): ResultatFiltre {
  const iEnTetes = trouverLigneEnTetes(grille, SCHEMAS.echeancier);
  if (iEnTetes < 0) {
    // Structure non reconnue : rien n'est envoyé plutôt que trop.
    return { grille: [], retirees: grille.length };
  }
  const enTetes = grille[iEnTetes] ?? [];
  const colonnesSolde = new Set<number>();
  enTetes.forEach((cel, k) => {
    if (commencePar(cel, 'Solde')) colonnesSolde.add(k);
  });
  const resultat = grille.map((ligne, i) => {
    if (i < iEnTetes) return ligne.map(() => null);
    return ligne.map((cel, k) => (colonnesSolde.has(k) ? (i === iEnTetes ? cel : null) : cel));
  });
  return { grille: resultat, retirees: colonnesSolde.size };
}
