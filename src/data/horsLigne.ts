// « Tout télécharger » : met sur l'appareil les données des classeurs, les listes de questions
// et les médias choisis (vignettes et fichiers complets), pour travailler sans réseau.
import type { QueryClient } from '@tanstack/react-query';
import { nature, type IdCategorie, type Media, type ReponseMedias } from '../noyau/medias.ts';
import { cleSource, lireDonnees } from './donnees.ts';
import { estLocal } from './envois.ts';
import { chargerFichier, estEnCache, lireListeMedias, sourceMedias, urlVignette } from './medias.ts';
import { synchroniserNotes } from './questions.ts';
import { lireReglages } from './reglages.ts';

/** Listes de questions synchronisées entre appareils. */
const LISTES_NOTES = ['compromis', 'courtier'];

export interface Progression {
  etape: string;
  /** 0..1 */
  part: number;
  fait: number;
  total: number;
}

export interface Bilan {
  fichiers: number;
  octets: number;
  erreurs: string[];
}

export class Interruption extends Error {
  constructor() {
    super('Téléchargement interrompu.');
  }
}

/** Demande au navigateur de ne pas effacer ces fichiers quand l'espace manque. */
export async function demanderStockagePersistant(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted?.()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

export async function espaceStockage(): Promise<{
  utilise: number;
  quota: number;
  persistant: boolean;
} | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const e = await navigator.storage.estimate();
    return {
      utilise: e.usage ?? 0,
      quota: e.quota ?? 0,
      persistant: (await navigator.storage.persisted?.()) ?? false,
    };
  } catch {
    return null;
  }
}

/** Médias à télécharger pour les rubriques choisies (ceux encore à envoyer sont déjà là). */
export function mediasDe(liste: ReponseMedias, rubriques: IdCategorie[]): Media[] {
  return liste.categories
    .filter((c) => rubriques.includes(c.id))
    .flatMap((c) => c.fichiers)
    .filter((m) => !estLocal(m));
}

/** Fichiers déjà gardés sur l'appareil, par rubrique. */
export async function etatMedias(
  liste: ReponseMedias,
): Promise<Record<string, { presents: number; total: number; octets: number; manquants: number }>> {
  const r: Record<string, { presents: number; total: number; octets: number; manquants: number }> = {};
  for (const c of liste.categories) {
    let presents = 0;
    let manquants = 0;
    for (const m of c.fichiers) {
      if (await estEnCache(m)) presents++;
      else manquants += m.taille;
    }
    r[c.id] = {
      presents,
      total: c.fichiers.length,
      octets: c.fichiers.reduce((s, m) => s + m.taille, 0),
      manquants,
    };
  }
  return r;
}

export async function toutTelecharger(
  client: QueryClient,
  rubriques: IdCategorie[],
  progres: (p: Progression) => void,
  signal?: AbortSignal,
): Promise<Bilan> {
  const r = lireReglages();
  const erreurs: string[] = [];
  const arret = () => {
    if (signal?.aborted) throw new Interruption();
  };

  progres({ etape: 'Données des classeurs', part: 0, fait: 0, total: 0 });
  try {
    await client.fetchQuery({
      queryKey: ['lire', cleSource(r)],
      queryFn: () => lireDonnees(r),
      staleTime: 0,
    });
  } catch (e) {
    erreurs.push(`Classeurs : ${e instanceof Error ? e.message : String(e)}`);
  }
  arret();

  progres({ etape: 'Questions (compromis, courtier)', part: 0, fait: 0, total: 0 });
  for (const cle of LISTES_NOTES) {
    try {
      await synchroniserNotes(cle);
    } catch {
      // Les notes restent de toute façon sur l'appareil.
    }
  }
  arret();

  progres({ etape: 'Liste des médias', part: 0, fait: 0, total: 0 });
  const liste = await client.fetchQuery({
    queryKey: ['medias', sourceMedias(r)],
    queryFn: () => lireListeMedias(r),
    staleTime: 0,
  });
  const medias = mediasDe(liste, rubriques);
  const total = medias.reduce((s, m) => s + m.taille, 0) || 1;
  let fait = 0;
  let fichiers = 0;
  for (const [i, m] of medias.entries()) {
    arret();
    const etape = `Médias : ${i + 1} sur ${medias.length} (${m.nom})`;
    progres({ etape, part: fait / total, fait: i, total: medias.length });
    const n = nature(m);
    try {
      if (n === 'photo' || n === 'video' || n === 'pdf') await urlVignette(m, r).catch(() => undefined);
      await chargerFichier(
        m,
        (p) => progres({ etape, part: (fait + p * m.taille) / total, fait: i, total: medias.length }),
        r,
      );
      fichiers++;
    } catch (e) {
      erreurs.push(`${m.nom} : ${e instanceof Error ? e.message : String(e)}`);
    }
    fait += m.taille;
  }
  progres({ etape: 'Terminé', part: 1, fait: medias.length, total: medias.length });
  return { fichiers, octets: fait, erreurs };
}
