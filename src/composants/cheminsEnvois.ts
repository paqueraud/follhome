// Page où se règle un envoi de média : la fiche de la tâche pour ses pièces jointes, sinon la rubrique.
import { cheminPoste } from '../ecrans/travaux-chemins.ts';
import { lireIdTache, type IdCategorie } from '../noyau/medias.ts';

/** État de navigation qui demande à la fiche d'une tâche de descendre jusqu'à ses pièces jointes. */
export const VERS_PIECES = { defiler: 'pieces' } as const;

export function cheminEnvoi(cat: IdCategorie): string {
  const t = lireIdTache(cat);
  return t ? cheminPoste(t, t.maison) : `/medias?c=${encodeURIComponent(cat)}`;
}
