// Écritures depuis l'application, avec file d'attente hors connexion.
// Une modification s'affiche tout de suite (superposée aux données lues), part vers le script,
// et reste en file tant que le réseau manque. Le dernier qui écrit gagne, mais le script refuse
// si la ligne a changé entre-temps : la modification est alors abandonnée et les données relues.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import type { ReponseLire } from '../noyau/modele.ts';
import { appliquerEcritures, ecrituresDerivees, type DemandeEcriture } from '../noyau/ecriture.ts';
import { appliquerAjout, type DemandeAjout } from '../noyau/ajout.ts';
import { appliquerEntree, type DemandeEntree } from '../noyau/entrees.ts';
import { appliquerAjoutTravaux, type DemandeAjoutTravaux } from '../noyau/ajoutTravaux.ts';
import { appliquerModifTravaux, type DemandeModifTravaux } from '../noyau/modifTravaux.ts';
import { appelerPost, ErreurScript } from './client.ts';
import { cleSource, garderDonnees } from './donnees.ts';
import { estModeDemo, lireReglages } from './reglages.ts';
import { aujourdhuiParis } from './temps.ts';

export interface EcritureEnAttente {
  id: string;
  source: string;
  /** Modification d'une cellule… */
  demande?: DemandeEcriture;
  /** Écritures effectives (règles métier comprises), pour l'affichage immédiat. */
  derivees?: DemandeEcriture[];
  /** …ou ajout d'une ligne. */
  ajout?: DemandeAjout;
  /** …ou saisie d'une donnée d'entrée. */
  entree?: DemandeEntree;
  /** …ou ajout d'un poste ou d'une tâche de travaux. */
  ajoutTravaux?: DemandeAjoutTravaux;
  /** …ou modification ou suppression d'un poste ou d'une tâche de travaux. */
  modifTravaux?: DemandeModifTravaux;
  creeLe: string;
}

/** Modification locale du mode démonstration. */
type ModifDemo =
  | DemandeEcriture
  | { ajout: DemandeAjout }
  | { entree: DemandeEntree }
  | { ajoutTravaux: DemandeAjoutTravaux }
  | { modifTravaux: DemandeModifTravaux };

const libelleTravaux = (a: DemandeAjoutTravaux) => (a.sorte === 'lot' ? a.nom : a.poste);
const libelleModif = (m: DemandeModifTravaux) => ('poste' in m ? m.poste : m.lot);
const libelleDe = (e: EcritureEnAttente) =>
  e.ajout?.libelle ??
  e.entree?.libelle ??
  (e.ajoutTravaux ? libelleTravaux(e.ajoutTravaux) : undefined) ??
  (e.modifTravaux ? libelleModif(e.modifTravaux) : undefined) ??
  e.demande?.libelle ??
  '';

/** Applique une modification en attente à une réponse ; inchangée si elle n'est plus applicable. */
function appliquer(
  r: ReponseLire,
  e: {
    derivees?: DemandeEcriture[];
    ajout?: DemandeAjout;
    entree?: DemandeEntree;
    ajoutTravaux?: DemandeAjoutTravaux;
    modifTravaux?: DemandeModifTravaux;
  },
): ReponseLire {
  if (e.ajout) return appliquerAjout(r, e.ajout) ?? r;
  if (e.ajoutTravaux) return appliquerAjoutTravaux(r, e.ajoutTravaux) ?? r;
  if (e.modifTravaux) return appliquerModifTravaux(r, e.modifTravaux) ?? r;
  if (e.entree) return appliquerEntree(r, e.entree) ?? r;
  let x = r;
  for (const d of e.derivees ?? []) x = appliquerEcritures(x, [d]) ?? x;
  return x;
}

interface Etat {
  file: EcritureEnAttente[];
  /** Modifications locales du mode démonstration (jamais envoyées). */
  demo: ModifDemo[];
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
  demo: lireJson<ModifDemo[]>(CLE_DEMO, []),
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
  const modifs = source.startsWith('demo:')
    ? etat.demo.map((m) =>
        'ajout' in m
          ? { ajout: m.ajout }
          : 'entree' in m
            ? { entree: m.entree }
            : 'ajoutTravaux' in m
              ? { ajoutTravaux: m.ajoutTravaux }
              : 'modifTravaux' in m
                ? { modifTravaux: m.modifTravaux }
                : { derivees: [m] },
      )
    : etat.file.filter((e) => e.source === source);
  // Une modification devenue inapplicable (ligne disparue) est ignorée une à une.
  return modifs.reduce(appliquer, reponse);
}

const MESSAGES_REFUS: Record<string, string> = {
  ligne_modifiee: 'La ligne a changé dans le classeur depuis la dernière lecture : modification abandonnée.',
  cellule_formule: 'Cette cellule contient une formule dans le classeur : modification refusée.',
  colonne_interdite: 'Ce champ ne se modifie pas depuis l’application.',
  occupe: 'Le classeur est occupé : nouvel essai plus tard.',
  revenus_bloques: 'Revenus et charges non autorisés : modification refusée.',
  nombre_invalide: 'Valeur numérique refusée par le script.',
  choix_invalide: 'Cette valeur ne fait pas partie de la liste du classeur.',
  action_inconnue: 'Le script n’est pas à jour : recopiez Code.gs et Noyau.gs puis redéployez.',
  repere_introuvable: 'Le repère choisi n’existe plus dans le classeur : ajout abandonné.',
  categorie_inconnue: 'La catégorie choisie n’existe plus dans « À faire » : ajout abandonné.',
  position_introuvable: 'Impossible de trouver où insérer la ligne : ajout abandonné.',
  classeur_non_configure:
    'Le classeur des travaux de cette maison n’est pas configuré dans le script (propriété ID_TRAVAUX_VENTE).',
  lot_existant: 'Ce poste existe déjà dans le classeur : ajout abandonné.',
  lot_inconnu: 'Ce poste n’existe plus dans le classeur : ajout abandonné.',
  poste_existant: 'Une tâche de ce nom existe déjà dans ce poste : ajout abandonné.',
  metier_inconnu: 'Ce métier n’est pas dans l’onglet « Taux » du classeur : ajout abandonné.',
  tableau_plein: 'L’onglet « Détail » est plein (300 lignes couvertes par les totaux) : ajout abandonné.',
  tableau_vide:
    'L’onglet « Détail » n’a aucune ligne à recopier : ajoutez la première tâche dans le classeur.',
  structure_inattendue:
    'Les onglets « Synthèse » et « Suivi » n’ont pas la structure attendue : ajout abandonné, rien n’a été modifié.',
  tache_inconnue: 'Cette tâche n’existe plus dans le classeur : modification abandonnée.',
  derniere_tache:
    'L’onglet « Détail » doit garder au moins une tâche (elle sert de modèle aux ajouts) : suppression refusée.',
  dernier_poste: 'Le classeur doit garder au moins un poste : suppression refusée.',
  option_requise: 'Un groupe d’options doit garder un nom commençant par « Option » : modification refusée.',
  nom_reserve: 'Ce nom est réservé par le classeur (TOTAL, Aléas, Option) : modification refusée.',
  libelle_manquant: 'Nom manquant : modification refusée.',
  type_invalide: 'Le script n’est pas à jour : recopiez Code.gs et Noyau.gs puis redéployez.',
  maison_invalide: 'Le script n’est pas à jour : recopiez Code.gs et Noyau.gs puis redéployez.',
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
        await appelerPost(
          reglages.urlScript,
          e.ajout
            ? { action: 'ajouter', jeton: reglages.jeton, ajout: e.ajout }
            : e.ajoutTravaux
              ? { action: 'ajouterTravaux', jeton: reglages.jeton, ajout: e.ajoutTravaux }
              : e.modifTravaux
                ? { action: 'modifierTravaux', jeton: reglages.jeton, modif: e.modifTravaux }
                : e.entree
                  ? { action: 'saisir', jeton: reglages.jeton, entree: e.entree, revenus: reglages.revenus }
                  : { action: 'ecrire', jeton: reglages.jeton, ...e.demande },
        );
        envoyees++;
        // Reporter la modification dans les données gardées pour éviter un retour en arrière à l'écran.
        client?.setQueryData<ReponseLire>(['lire', source], (avant) => {
          if (!avant) return avant;
          const apres = appliquer(avant, e);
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
          messages: [...etat.messages, `« ${libelleDe(e)} » : ${message}`],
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

  const ecrire = (demande: DemandeEcriture) => {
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
  return ecrire;
}

/** Renvoie la fonction d'ajout (jalon, démarche, point de vigilance). */
export function useAjouter() {
  const client = useQueryClient();
  return (ajout: DemandeAjout) => {
    const reglages = lireReglages();
    if (estModeDemo(reglages)) {
      changer({ demo: [...etat.demo, { ajout }] });
      return;
    }
    const e: EcritureEnAttente = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      source: cleSource(reglages),
      ajout,
      creeLe: new Date().toISOString(),
    };
    changer({ file: [...etat.file, e] });
    void viderFile(client);
  };
}

/** Renvoie la fonction d'ajout d'un poste ou d'une tâche de travaux. */
export function useAjouterTravaux() {
  const client = useQueryClient();
  return (ajoutTravaux: DemandeAjoutTravaux) => {
    const reglages = lireReglages();
    if (estModeDemo(reglages)) {
      changer({ demo: [...etat.demo, { ajoutTravaux }] });
      return;
    }
    const e: EcritureEnAttente = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      source: cleSource(reglages),
      ajoutTravaux,
      creeLe: new Date().toISOString(),
    };
    changer({ file: [...etat.file, e] });
    void viderFile(client);
  };
}

/** Renvoie la fonction de modification ou de suppression d'un poste ou d'une tâche de travaux. */
export function useModifierTravaux() {
  const client = useQueryClient();
  return (modifTravaux: DemandeModifTravaux) => {
    const reglages = lireReglages();
    if (estModeDemo(reglages)) {
      changer({ demo: [...etat.demo, { modifTravaux }] });
      return;
    }
    const e: EcritureEnAttente = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      source: cleSource(reglages),
      modifTravaux,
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

/** Renvoie la fonction de saisie d'une donnée d'entrée (Synthèse, hypothèses de calendrier). */
export function useSaisir() {
  const client = useQueryClient();
  return (entree: DemandeEntree) => {
    const reglages = lireReglages();
    if (estModeDemo(reglages)) {
      changer({ demo: [...etat.demo, { entree }] });
      return;
    }
    const e: EcritureEnAttente = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      source: cleSource(reglages),
      entree,
      creeLe: new Date().toISOString(),
    };
    changer({ file: [...etat.file, e] });
    void viderFile(client);
  };
}
