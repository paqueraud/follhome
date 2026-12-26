// Accès aux données : mode démonstration, ou script Apps Script.
// Les dernières données lues sont gardées dans le navigateur et affichées tout de suite,
// puis actualisées ; hors connexion, elles restent affichées avec leur date de lecture.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { superposer, useEtatEcritures } from './ecritures.ts';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { construireModele } from '../noyau/analyse.ts';
import { contexteAjout, type ContexteAjout } from '../noyau/ajout.ts';
import { contexteAjoutTravaux, type ContexteAjoutTravaux } from '../noyau/ajoutTravaux.ts';
import { contexteModifTravaux, type ContexteModifTravaux } from '../noyau/modifTravaux.ts';
import { ongletsDe } from '../noyau/ecriture.ts';
import type { Maison } from '../noyau/schemas.ts';
import { entreesModifiables, type Entree } from '../noyau/entrees.ts';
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

export function garderDonnees(source: string, reponse: ReponseLire): void {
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
  garderDonnees(cleSource(r), reponse);
  return reponse;
}

export function useModele() {
  const r = useReglages();
  const source = cleSource(r);
  const gardees = estModeDemo(r) ? undefined : lireGardees(source);
  // Les modifications en attente (ou de démonstration) sont superposées aux données lues.
  const { file, demo } = useEtatEcritures();
  const select = useCallback(
    (d: ReponseLire) => construireModele(superposer(d, source)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, file, demo],
  );
  return useQuery<ReponseLire, Error, Modele>({
    queryKey: ['lire', source],
    queryFn: () => lireDonnees(r),
    select,
    staleTime: 5 * 60_000,
    retry: 1,
    ...(gardees ? { initialData: gardees, initialDataUpdatedAt: Date.parse(gardees.luLe) || 0 } : {}),
  });
}

/** Ce qu'il faut pour proposer un ajout (repères, catégories, responsables), modifications en attente comprises. */
export function useContexteAjout() {
  const r = useReglages();
  const source = cleSource(r);
  const { file, demo } = useEtatEcritures();
  const select = useCallback(
    (d: ReponseLire) => contexteAjout(superposer(d, source).principal),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, file, demo],
  );
  return useQuery<ReponseLire, Error, ContexteAjout>({
    queryKey: ['lire', source],
    queryFn: () => lireDonnees(r),
    select,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

/** Contexte d'ajout de travaux d'une maison (postes, métiers, tâches existantes) ; null sans classeur. */
export function useContexteAjoutTravaux(maison: Maison) {
  const r = useReglages();
  const source = cleSource(r);
  const { file, demo } = useEtatEcritures();
  const select = useCallback(
    (d: ReponseLire) => {
      const onglets = ongletsDe(superposer(d, source), 'travaux', maison);
      return onglets ? contexteAjoutTravaux(onglets) : null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, file, demo, maison],
  );
  return useQuery<ReponseLire, Error, ContexteAjoutTravaux | null>({
    queryKey: ['lire', source],
    queryFn: () => lireDonnees(r),
    select,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

/** Contexte de modification des travaux d'une maison (postes, tâches, comptes) ; null sans classeur. */
export function useContexteModifTravaux(maison: Maison) {
  const r = useReglages();
  const source = cleSource(r);
  const { file, demo } = useEtatEcritures();
  const select = useCallback(
    (d: ReponseLire) => {
      const onglets = ongletsDe(superposer(d, source), 'travaux', maison);
      return onglets ? contexteModifTravaux(onglets) : null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, file, demo, maison],
  );
  return useQuery<ReponseLire, Error, ContexteModifTravaux | null>({
    queryKey: ['lire', source],
    queryFn: () => lireDonnees(r),
    select,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

/** Données d'entrée modifiables (Synthèse, hypothèses de calendrier), saisies en attente comprises. */
export function useEntrees() {
  const r = useReglages();
  const source = cleSource(r);
  const { file, demo } = useEtatEcritures();
  const select = useCallback(
    (d: ReponseLire) => entreesModifiables(superposer(d, source).principal, d.saisies),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, file, demo],
  );
  return useQuery<ReponseLire, Error, Entree[]>({
    queryKey: ['lire', source],
    queryFn: () => lireDonnees(r),
    select,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useActualiser() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['lire'] });
}

export function useModeDemo(): boolean {
  return estModeDemo(useReglages());
}
