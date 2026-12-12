// Écritures depuis l'application, avec file d'attente hors connexion.
// Une modification s'affiche tout de suite (superposée aux données lues), part vers le script,
// et reste en file tant que le réseau manque. Le dernier qui écrit gagne, mais le script refuse
// si la ligne a changé entre-temps : la modification est alors abandonnée et les données relues.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import type { ReponseLire } from '../noyau/modele.ts';
import { appliquerEcritures, ecrituresDerivees, type DemandeEcriture } from '../noyau/ecriture.ts';
import { appelerPost, ErreurScript } from './client.ts';
import { cleSource, garderDonnees } from './donnees.ts';
import { estModeDemo, lireReglages } from './reglages.ts';
import { aujourdhuiParis } from './temps.ts';

export interface EcritureEnAttente {
  id: string;
  source: string;
  demande: DemandeEcriture;
  /** Écritures effectives (règles métier comprises), pour l'affichage immédiat. */
  derivees: DemandeEcriture[];
  creeLe: string;
}

interface Etat {
  file: EcritureEnAttente[];
  /** Modifications locales du mode démonstration (jamais envoyées). */
  demo: DemandeEcriture[];
  messages: string[];
  envoiEnCours: boolean;
}

const CLE_FILE = 'follhome.file';
const CLE_DEMO = 'follhome.demo-ecritures';

function lireJson<T>(cle: string, defaut: T): T {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? (JSON.parse(brut) as T) : defaut;
  } catch {
    return defaut;
  }
}

let etat: Etat = {
  file: lireJson<EcritureEnAttente[]>(CLE_FILE, []),
  demo: lireJson<DemandeEcriture[]>(CLE_DEMO, []),
  messages: [],
  envoiEnCours: false,
};
const abonnes = new Set<() => void>();

function changer(modif: Partial<Etat>) {
  etat = { ...etat, ...modif };
  try {
    localStorage.setItem(CLE_FILE, JSON.stringify(etat.file));
    localStorage.setItem(CLE_DEMO, JSON.stringify(etat.demo));
  } catch {
    // stockage plein
  }
  abonnes.forEach((f) => f());
}

export function useEtatEcritures(): Etat {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => etat,
    () => etat,
  );
}

export function effacerMessage(i: number) {
  changer({ messages: etat.messages.filter((_, k) => k !== i) });
}

/** Superpose aux données lues les modifications encore en attente (ou de démonstration). */
export function superposer(reponse: ReponseLire, source: string): ReponseLire {
  const ecritures = source.startsWith('demo:')
    ? etat.demo
    : etat.file.filter((e) => e.source === source).flatMap((e) => e.derivees);
  if (ecritures.length === 0) return reponse;
  // Une écriture devenue inapplicable (ligne disparue) est ignorée une à une.
  let r = reponse;
  for (const e of ecritures) r = appliquerEcritures(r, [e]) ?? r;
  return r;
}

const MESSAGES_REFUS: Record<string, string> = {
  ligne_modifiee: 'La ligne a changé dans le classeur depuis la dernière lecture : modification abandonnée.',
  cellule_formule: 'Cette cellule contient une formule dans le classeur : modification refusée.',
  colonne_interdite: 'Ce champ ne se modifie pas depuis l’application.',
  occupe: 'Le classeur est occupé : nouvel essai plus tard.',
};

let clientActif: QueryClient | null = null;

/** Envoie les écritures en attente, dans l'ordre. S'arrête au premier problème de réseau. */
export async function viderFile(client: QueryClient | null = clientActif): Promise<void> {
  if (etat.envoiEnCours) return;
  const reglages = lireReglages();
  if (estModeDemo(reglages)) return;
  const source = cleSource(reglages);
  changer({ envoiEnCours: true });
  let envoyees = 0;
  try {
    for (;;) {
      const e = etat.file.find((x) => x.source === source);
      if (!e) break;
      try {
        await appelerPost(reglages.urlScript, { action: 'ecrire', jeton: reglages.jeton, ...e.demande });
        envoyees++;
        // Reporter la modification dans les données gardées pour éviter un retour en arrière à l'écran.
        client?.setQueryData<ReponseLire>(['lire', source], (avant) => {
          if (!avant) return avant;
          const apres = appliquerEcritures(avant, e.derivees) ?? avant;
          garderDonnees(source, apres);
          return apres;
        });
        changer({ file: etat.file.filter((x) => x.id !== e.id) });
      } catch (err) {
        if (err instanceof ErreurScript && (err.code === 'reseau' || err.code === 'occupe')) break;
        const code = err instanceof ErreurScript ? err.code : 'erreur';
        const message =
          MESSAGES_REFUS[code] ??
          (err instanceof Error ? err.message : 'Modification refusée par le script.');
        changer({
          file: etat.file.filter((x) => x.id !== e.id),
          messages: [...etat.messages, `« ${e.demande.libelle} » : ${message}`],
        });
        envoyees++; // relire pour revenir à l'état réel du classeur
      }
    }
  } finally {
    changer({ envoiEnCours: false });
  }
  if (envoyees > 0) await client?.invalidateQueries({ queryKey: ['lire'] });
}

/** Renvoie la fonction d'écriture, et relance l'envoi au retour du réseau. */
export function useEcrire() {
  const client = useQueryClient();
  useEffect(() => {
    clientActif = client;
    const relancer = () => void viderFile(client);
    window.addEventListener('online', relancer);
    relancer();
    return () => window.removeEventListener('online', relancer);
  }, [client]);

  return (demande: DemandeEcriture) => {
    const reglages = lireReglages();
    const derivees = ecrituresDerivees(demande, aujourdhuiParis());
    if (estModeDemo(reglages)) {
      changer({ demo: [...etat.demo, ...derivees] });
      return;
    }
    const e: EcritureEnAttente = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      source: cleSource(reglages),
      demande,
      derivees,
      creeLe: new Date().toISOString(),
    };
    changer({ file: [...etat.file, e] });
    void viderFile(client);
  };
}

/** Pour les tests. */
export function reinitialiserEcritures() {
  changer({ file: [], demo: [], messages: [], envoiEnCours: false });
}
