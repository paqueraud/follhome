// Adresses et choix de la maison dans les écrans des travaux.
import type { Modele, Poste, TravauxMaison } from '../noyau/modele.ts';
import type { Maison } from '../noyau/schemas.ts';
import { STATUTS_TRAVAUX, type StatutTravaux } from '../noyau/cellules.ts';

/** Maison choisie dans l'adresse (?maison=vente), la maison achetée par défaut. */
export function maisonDeLAdresse(params: URLSearchParams): Maison {
  return params.get('maison') === 'vente' ? 'vente' : 'achat';
}

export function travauxDe(m: Modele, maison: Maison): TravauxMaison | null {
  return maison === 'vente' ? m.travauxVente : m.travaux;
}

export function cheminPoste(p: Pick<Poste, 'lot' | 'poste'>, maison: Maison = 'achat'): string {
  const q = new URLSearchParams({ lot: p.lot, poste: p.poste });
  if (maison === 'vente') q.set('maison', 'vente');
  return `/travaux/poste?${q.toString()}`;
}

export const cheminListe = (maison: Maison) => (maison === 'vente' ? '/travaux?maison=vente' : '/travaux');

/** Taux de TVA proposés (fractions). */
export const TAUX_TVA = [0.055, 0.1, 0.2, 0];

// Case d'avancement d'une tâche dans la liste des postes.
export type EtatCase = 'vide' | 'encours' | 'fait' | 'abandon';

export function etatCase(statut: StatutTravaux | null): EtatCase {
  if (statut === 'Terminé') return 'fait';
  if (statut === 'En cours') return 'encours';
  if (statut === 'Abandonné') return 'abandon';
  return 'vide';
}

/**
 * Statut suivant au toucher : pas commencée → En cours → Terminé → de nouveau pas commencée
 * (avec le statut d'avant, « Devis signé » par exemple, retenu sur l'appareil ; « À chiffrer » à défaut).
 */
export function statutSuivant(statut: StatutTravaux | null, avant: string | null): StatutTravaux {
  const e = etatCase(statut);
  if (e === 'encours') return 'Terminé';
  if (e === 'fait') {
    const retour = STATUTS_TRAVAUX.find((s) => s === avant && etatCase(s) === 'vide');
    return retour ?? 'À chiffrer';
  }
  return 'En cours';
}
