// Accès aux données : mode démonstration, ou script Apps Script.
// Les dernières données lues sont gardées dans le navigateur et affichées tout de suite,
// puis actualisées ; hors connexion, elles restent affichées avec leur date de lecture.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele } from '../noyau/analyse.ts';
import type { Modele, ReponseLire } from '../noyau/modele.ts';
import { lireScript } from './client.ts';
import { estModeDemo, useReglages, type Reglages } from './reglages.ts';
import { aujourdhuiParis } from './temps.ts';

const CLE_DONNEES = 'follhome.donnees';

/** Identifie la source, pour ne jamais mélanger démonstration et vraies données. */
export function cleSource(r: Reglages): string {
  return estModeDemo(r) ? `demo:${r.revenus}` : `script:${r.urlScript}:${r.revenus}`;
}

interface DonneesGardees {
  source: string;
  reponse: ReponseLire;
}

function lireGardees(source: string): ReponseLire | undefined {
  try {
    const brut = localStorage.getItem(CLE_DONNEES);
    if (!brut) return undefined;
    const g = JSON.parse(brut) as DonneesGardees;
    return g.source === source ? g.reponse : undefined;
  } catch {
    return undefined;
  }
}

function garder(source: string, reponse: ReponseLire): void {
  try {
    localStorage.setItem(CLE_DONNEES, JSON.stringify({ source, reponse } satisfies DonneesGardees));
  } catch {
    // Stockage plein : tant pis pour le hors connexion.
  }
}

export function oublierDonnees(): void {
  localStorage.removeItem(CLE_DONNEES);
}

export async function lireDonnees(r: Reglages): Promise<ReponseLire> {
  if (estModeDemo(r)) return creerReponseDemo(aujourdhuiParis(), { revenus: r.revenus });
  const reponse = await lireScript(r.urlScript, r.jeton, r.revenus);
  garder(cleSource(r), reponse);
  return reponse;
}

export function useModele() {
  const r = useReglages();
  const source = cleSource(r);
  const gardees = estModeDemo(r) ? undefined : lireGardees(source);
  return useQuery<ReponseLire, Error, Modele>({
    queryKey: ['lire', source],
    queryFn: () => lireDonnees(r),
    select: construireModele,
    staleTime: 5 * 60_000,
    retry: 1,
    ...(gardees ? { initialData: gardees, initialDataUpdatedAt: Date.parse(gardees.luLe) || 0 } : {}),
  });
}

export function useActualiser() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['lire'] });
}

export function useModeDemo(): boolean {
  return estModeDemo(useReglages());
}
