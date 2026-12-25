// Adresses et choix de la maison dans les écrans des travaux.
import type { Modele, Poste, TravauxMaison } from '../noyau/modele.ts';
import type { Maison } from '../noyau/schemas.ts';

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
