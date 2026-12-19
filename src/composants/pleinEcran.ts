// Plein écran « paysage » pour les photos et les maquettes 3D.
// 1. API plein écran du navigateur, puis verrouillage de l'écran en paysage (Android, Chrome).
// 2. Sans API (iPhone) : le cadre occupe toute la fenêtre ; si on le demande, il est
//    pivoté d'un quart de tour tant que le téléphone reste tenu en portrait.
import { useEffect, useState, type CSSProperties, type RefObject } from 'react';

interface ElementPleinEcran extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}
interface DocumentPleinEcran extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}
interface OrientationVerrouillable {
  lock?: (o: string) => Promise<void>;
  unlock?: () => void;
}

type Mode = 'aucun' | 'natif' | 'simule';

function orientation(): OrientationVerrouillable | undefined {
  return (screen as { orientation?: OrientationVerrouillable }).orientation;
}

function enPortrait(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(orientation: portrait)').matches
    : window.innerHeight > window.innerWidth;
}

function elementPleinEcran(): Element | null {
  const doc = document as DocumentPleinEcran;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

/** Vrai si l'élément est (ou devient très vite) l'élément en plein écran. */
function attendrePleinEcran(el: Element): Promise<boolean> {
  if (elementPleinEcran() === el) return Promise.resolve(true);
  return new Promise((resolve) => {
    const fin = () => {
      clearTimeout(minuterie);
      document.removeEventListener('fullscreenchange', fin);
      document.removeEventListener('webkitfullscreenchange', fin);
      resolve(elementPleinEcran() === el);
    };
    const minuterie = setTimeout(fin, 400);
    document.addEventListener('fullscreenchange', fin);
    document.addEventListener('webkitfullscreenchange', fin);
  });
}

function deverrouiller() {
  try {
    orientation()?.unlock?.();
  } catch {
    // Rien à déverrouiller.
  }
}

export interface PleinEcran {
  actif: boolean;
  /** Le contenu est pivoté d'un quart de tour (repli sans verrouillage d'orientation). */
  pivote: boolean;
  /** Toujours en portrait sans verrouillage ni pivot : suggérer de tourner le téléphone. */
  tourner: boolean;
  classes: string;
  style: CSSProperties | undefined;
  basculer: () => Promise<void>;
  quitter: () => Promise<void>;
}

export function usePleinEcran(
  cadre: RefObject<HTMLElement | null>,
  { pivoter }: { pivoter: boolean },
): PleinEcran {
  const [mode, setMode] = useState<Mode>('aucun');
  const [verrouille, setVerrouille] = useState(false);
  const [portrait, setPortrait] = useState(enPortrait);

  // Orientation réelle de la fenêtre : si l'on tourne le téléphone, le pivot devient inutile.
  useEffect(() => {
    if (mode === 'aucun') return;
    const suivre = () => setPortrait(enPortrait());
    suivre();
    window.addEventListener('resize', suivre);
    window.addEventListener('orientationchange', suivre);
    return () => {
      window.removeEventListener('resize', suivre);
      window.removeEventListener('orientationchange', suivre);
    };
  }, [mode]);

  // Sortie par le geste système, le bouton retour ou la touche Échap.
  useEffect(() => {
    if (mode !== 'natif') return;
    const surChangement = () => {
      if (elementPleinEcran() !== cadre.current) {
        deverrouiller();
        setVerrouille(false);
        setMode('aucun');
      }
    };
    document.addEventListener('fullscreenchange', surChangement);
    document.addEventListener('webkitfullscreenchange', surChangement);
    return () => {
      document.removeEventListener('fullscreenchange', surChangement);
      document.removeEventListener('webkitfullscreenchange', surChangement);
    };
  }, [mode, cadre]);

  useEffect(() => {
    if (mode !== 'simule') return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMode('aucun');
    };
    document.addEventListener('keydown', surTouche);
    // Pas de défilement de la page derrière le cadre.
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', surTouche);
      document.body.style.overflow = avant;
    };
  }, [mode]);

  // En quittant l'écran en plein écran : on rend l'orientation libre.
  useEffect(() => () => deverrouiller(), []);

  const entrer = async () => {
    const el = cadre.current as ElementPleinEcran | null;
    if (!el) return;
    const doc = document as DocumentPleinEcran;
    try {
      if (doc.fullscreenEnabled && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    } catch {
      // Refus du navigateur : repli.
    }
    // L'ancienne API WebKit ne signale pas ses refus : on vérifie le résultat réel.
    const natif = await attendrePleinEcran(el);
    setPortrait(enPortrait());
    setMode(natif ? 'natif' : 'simule');
    try {
      const o = orientation();
      if (natif && o?.lock) {
        await o.lock('landscape');
        setVerrouille(true);
      }
    } catch {
      // Verrouillage refusé (iPhone, ordinateur) : repli par pivot si demandé.
      setVerrouille(false);
    }
  };

  const quitter = async () => {
    deverrouiller();
    setVerrouille(false);
    const etait = mode;
    setMode('aucun');
    if (etait === 'natif' && elementPleinEcran()) {
      const doc = document as DocumentPleinEcran;
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } catch {
        // Déjà sorti.
      }
    }
  };

  const actif = mode !== 'aucun';
  // Le pivot n'est possible qu'en repli : en plein écran natif, le navigateur impose son cadre.
  const pivote = mode === 'simule' && pivoter && !verrouille && portrait;
  const classes = !actif
    ? ''
    : pivote
      ? 'fixed left-1/2 top-1/2 z-50 h-[100vw] w-[100vh] -translate-x-1/2 -translate-y-1/2 rotate-90'
      : mode === 'simule'
        ? 'fixed inset-0 z-50'
        : 'h-full w-full';
  // dvh/dvw quand le navigateur les connaît (barres d'adresse mobiles).
  const style: CSSProperties | undefined = pivote ? { width: '100dvh', height: '100dvw' } : undefined;

  return {
    actif,
    pivote,
    tourner: actif && portrait && !verrouille && !pivote,
    classes,
    style,
    basculer: () => (actif ? quitter() : entrer()),
    quitter,
  };
}
