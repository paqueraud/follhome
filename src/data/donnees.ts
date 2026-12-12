// Accès aux données : mode démonstration pour l'instant ; le script arrive à l'étape suivante.
import { useQuery } from '@tanstack/react-query';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele } from '../noyau/analyse.ts';
import type { Modele, ReponseLire } from '../noyau/modele.ts';
import { estModeDemo, lireReglages } from './reglages.ts';
import { aujourdhuiParis } from './temps.ts';

export async function lireDonnees(): Promise<ReponseLire> {
  const reglages = lireReglages();
  if (estModeDemo(reglages)) {
    return creerReponseDemo(aujourdhuiParis(), { revenus: reglages.revenus });
  }
  // Branchement du script : étape 5. En attendant, la démonstration.
  return creerReponseDemo(aujourdhuiParis(), { revenus: reglages.revenus });
}

export function useModele() {
  return useQuery<ReponseLire, Error, Modele>({
    queryKey: ['lire'],
    queryFn: lireDonnees,
    select: construireModele,
    staleTime: 5 * 60_000,
  });
}

export function useModeDemo(): boolean {
  return estModeDemo(lireReglages());
}
