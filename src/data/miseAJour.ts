// Service worker : l'application (code, styles, icônes) est gardée sur l'appareil et s'ouvre
// sans réseau. Une nouvelle version publiée est proposée par un bandeau, jamais imposée
// au milieu d'une saisie.
import { useSyncExternalStore } from 'react';

interface EtatApplication {
  /** Le service worker contrôle la page : l'application s'ouvrira hors connexion. */
  prete: boolean;
  /** Une nouvelle version attend d'être activée. */
  miseAJour: boolean;
  /** Pas de service worker (navigateur trop ancien, navigation privée, développement). */
  indisponible: boolean;
}

let etat: EtatApplication = {
  prete: typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller,
  miseAJour: false,
  indisponible: typeof navigator === 'undefined' || !('serviceWorker' in navigator),
};
const abonnes = new Set<() => void>();
let appliquer: ((recharger?: boolean) => Promise<void>) | null = null;

function changer(m: Partial<EtatApplication>) {
  etat = { ...etat, ...m };
  abonnes.forEach((f) => f());
}

export function useEtatApplication(): EtatApplication {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => etat,
    () => etat,
  );
}

/** Active la nouvelle version et recharge la page. */
export async function mettreAJour(): Promise<void> {
  if (appliquer) await appliquer(true);
  else location.reload();
}

/** Enregistre le service worker (version construite seulement). */
export async function enregistrerServiceWorker(): Promise<void> {
  if (etat.indisponible) return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    appliquer = registerSW({
      immediate: true,
      onNeedRefresh: () => changer({ miseAJour: true }),
      onOfflineReady: () => changer({ prete: true }),
      onRegisteredSW: (_url, inscription) => {
        if (inscription?.active) changer({ prete: true });
        // Une application installée reste ouverte des jours : on cherche une mise à jour chaque heure.
        if (inscription) setInterval(() => void inscription.update().catch(() => {}), 60 * 60_000);
      },
      onRegisterError: () => changer({ indisponible: true }),
    });
  } catch {
    changer({ indisponible: true });
  }
}
