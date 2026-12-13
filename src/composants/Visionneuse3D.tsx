// Visionneuse de maquettes 3D (fichiers GLB), fondée sur le composant web <model-viewer>.
// À charger en différé uniquement : React.lazy(() => import('./Visionneuse3D.tsx')).
// La bibliothèque (et three.js) n'est importée qu'au montage, dans un useEffect :
// elle part ainsi dans un morceau séparé et ne s'exécute pas sous jsdom si elle est simulée.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type AttributsModelViewer = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  src?: string | undefined;
  alt?: string | undefined;
  loading?: 'auto' | 'lazy' | 'eager' | undefined;
  reveal?: 'auto' | 'manual' | undefined;
  'camera-controls'?: boolean | undefined;
  'camera-orbit'?: string | undefined;
  'touch-action'?: 'pan-y' | 'pan-x' | 'none' | undefined;
  'auto-rotate'?: boolean | undefined;
  'auto-rotate-delay'?: number | string | undefined;
  'rotation-per-second'?: string | undefined;
  'interaction-prompt'?: 'auto' | 'none' | undefined;
  'shadow-intensity'?: number | string | undefined;
  'shadow-softness'?: number | string | undefined;
  exposure?: number | string | undefined;
  'environment-image'?: string | undefined;
};

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': AttributsModelViewer;
    }
  }
}

/** Partie de l'API de <model-viewer> utilisée ici (les méthodes n'existent qu'une fois l'élément défini). */
interface ElementModelViewer extends HTMLElement {
  cameraOrbit?: string;
  cameraTarget?: string;
  fieldOfView?: string;
  resetTurntableRotation?: (theta?: number) => void;
  jumpCameraToGoal?: () => void;
}

/** Préfixes WebKit (Safari sur iPad) de l'API plein écran. */
interface ElementPleinEcran extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}
interface DocumentPleinEcran extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

const ORBITE_INITIALE = '30deg 70deg 105%';

type Etat =
  { phase: 'chargement'; pourcentage: number } | { phase: 'pret' } | { phase: 'erreur'; message: string };

// Identifiant stable par Blob, pour réinitialiser l'état quand la source change.
const identifiants = new WeakMap<Blob, number>();
let compteur = 0;
function cleSource(source: Blob | string): string {
  if (typeof source === 'string') return `u:${source}`;
  let id = identifiants.get(source);
  if (id === undefined) {
    id = ++compteur;
    identifiants.set(source, id);
  }
  return `b:${id}`;
}

export default function Visionneuse3D({ source, titre }: { source: Blob | string; titre: string }) {
  return <Visionneuse key={cleSource(source)} source={source} titre={titre} />;
}

function Visionneuse({ source, titre }: { source: Blob | string; titre: string }) {
  const cadre = useRef<HTMLDivElement>(null);
  const visionneuse = useRef<ElementModelViewer>(null);
  const zoneGestes = useRef<HTMLDivElement>(null);

  // Safari (iPhone) ignore parfois touch-action : on bloque aussi le geste par défaut du navigateur.
  // L'écouteur doit être « non passif » pour que preventDefault soit pris en compte.
  useEffect(() => {
    const zone = zoneGestes.current;
    if (!zone) return;
    const bloquer = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    zone.addEventListener('touchmove', bloquer, { passive: false });
    return () => zone.removeEventListener('touchmove', bloquer);
  }, []);
  const [etat, setEtat] = useState<Etat>({ phase: 'chargement', pourcentage: 0 });
  const [rotation, setRotation] = useState(false);
  const [pleinEcranNatif, setPleinEcranNatif] = useState(false);
  const [pleinEcranSimule, setPleinEcranSimule] = useState(false);

  // Chargement de la bibliothèque, puis branchement des événements.
  useEffect(() => {
    let actif = true;
    import('@google/model-viewer').catch(() => {
      if (actif)
        setEtat({
          phase: 'erreur',
          message:
            'La visionneuse 3D n’a pas pu être chargée. Vérifiez la connexion puis rouvrez la maquette.',
        });
    });
    return () => {
      actif = false;
    };
  }, []);

  useEffect(() => {
    const mv = visionneuse.current;
    if (!mv) return;
    const surProgression = (e: Event) => {
      const part = (e as CustomEvent<{ totalProgress?: number }>).detail?.totalProgress ?? 0;
      setEtat((precedent) =>
        precedent.phase === 'chargement'
          ? { phase: 'chargement', pourcentage: Math.max(precedent.pourcentage, Math.round(part * 100)) }
          : precedent,
      );
    };
    const surChargement = () => setEtat({ phase: 'pret' });
    const surErreur = () =>
      setEtat({
        phase: 'erreur',
        message:
          'Ce fichier est illisible : vérifiez qu’il s’agit bien d’une maquette au format GLB (glTF binaire).',
      });
    mv.addEventListener('progress', surProgression);
    mv.addEventListener('load', surChargement);
    mv.addEventListener('error', surErreur);

    // Adresse du modèle : URL temporaire pour un Blob, révoquée au démontage.
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    mv.setAttribute('src', url);
    return () => {
      mv.removeEventListener('progress', surProgression);
      mv.removeEventListener('load', surChargement);
      mv.removeEventListener('error', surErreur);
      mv.removeAttribute('src');
      if (typeof source !== 'string') URL.revokeObjectURL(url);
    };
  }, [source]);

  // Suivi du plein écran natif (sortie par le geste système ou la touche Échap).
  useEffect(() => {
    const doc = document as DocumentPleinEcran;
    const surChangement = () => {
      const actuel = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      setPleinEcranNatif(actuel !== null && actuel === cadre.current);
    };
    document.addEventListener('fullscreenchange', surChangement);
    document.addEventListener('webkitfullscreenchange', surChangement);
    return () => {
      document.removeEventListener('fullscreenchange', surChangement);
      document.removeEventListener('webkitfullscreenchange', surChangement);
    };
  }, []);

  // Le repli « plein écran simulé » se quitte aussi avec Échap.
  useEffect(() => {
    if (!pleinEcranSimule) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPleinEcranSimule(false);
    };
    document.addEventListener('keydown', surTouche);
    return () => document.removeEventListener('keydown', surTouche);
  }, [pleinEcranSimule]);

  const recentrer = useCallback(() => {
    const mv = visionneuse.current;
    if (!mv) return;
    mv.cameraOrbit = ORBITE_INITIALE;
    mv.cameraTarget = 'auto auto auto';
    mv.fieldOfView = 'auto';
    mv.resetTurntableRotation?.(0);
    mv.jumpCameraToGoal?.();
  }, []);

  const basculerPleinEcran = useCallback(async () => {
    const doc = document as DocumentPleinEcran;
    if (pleinEcranSimule) {
      setPleinEcranSimule(false);
      return;
    }
    if (pleinEcranNatif) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } catch {
        setPleinEcranNatif(false);
      }
      return;
    }
    const el = cadre.current as ElementPleinEcran | null;
    if (!el) return;
    try {
      if (doc.fullscreenEnabled && el.requestFullscreen) {
        await el.requestFullscreen();
        return;
      }
      if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        return;
      }
    } catch {
      // Refus du navigateur : on passe au repli.
    }
    // Repli (iPhone, navigateurs sans API plein écran) : le cadre occupe toute la fenêtre.
    setPleinEcranSimule(true);
  }, [pleinEcranNatif, pleinEcranSimule]);

  const pleinEcran = pleinEcranNatif || pleinEcranSimule;
  const hauteur = pleinEcran ? 'h-full' : 'h-[65vh] min-h-72 max-h-[44rem]';
  const bouton =
    'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-white/90 px-3 text-sm font-medium text-slate-800 shadow-sm ring-1 ring-slate-300 backdrop-blur hover:bg-white focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-50 dark:bg-slate-800/90 dark:text-slate-100 dark:ring-slate-600 dark:hover:bg-slate-700';

  return (
    <figure
      ref={cadre}
      role="group"
      aria-label={`Maquette 3D : ${titre}`}
      className={`relative m-0 flex flex-col overflow-hidden bg-gradient-to-b from-slate-100 to-slate-300 dark:from-slate-800 dark:to-slate-950 ${
        pleinEcranSimule
          ? 'fixed inset-0 z-50'
          : pleinEcranNatif
            ? 'h-full w-full'
            : 'rounded-2xl ring-1 ring-slate-200 dark:ring-slate-800'
      }`}
    >
      {/* Tous les gestes dans la zone vont à la maquette : ni défilement, ni « tirer pour actualiser ». */}
      <div
        ref={zoneGestes}
        className={`relative w-full touch-none overscroll-none ${hauteur} ${pleinEcran ? 'flex-1' : ''}`}
      >
        <model-viewer
          ref={visionneuse}
          alt={`Maquette 3D : ${titre}`}
          loading="eager"
          reveal="auto"
          camera-controls
          camera-orbit={ORBITE_INITIALE}
          touch-action="none"
          interaction-prompt="none"
          auto-rotate={rotation || undefined}
          auto-rotate-delay={0}
          rotation-per-second="20deg"
          shadow-intensity={1}
          shadow-softness={0.8}
          exposure={1}
          environment-image="neutral"
          className="block h-full w-full"
          style={{ backgroundColor: 'transparent', ['--poster-color' as string]: 'transparent' }}
        />

        {etat.phase === 'chargement' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <div
              role="status"
              aria-live="polite"
              className="w-56 rounded-xl bg-white/90 p-3 text-center text-sm shadow ring-1 ring-slate-200 dark:bg-slate-900/90 dark:ring-slate-700"
            >
              <p>Chargement de la maquette… {etat.pourcentage} %</p>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                role="progressbar"
                aria-label="Progression du chargement"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={etat.pourcentage}
              >
                <div
                  className="h-full bg-teal-600 transition-[width]"
                  style={{ width: `${etat.pourcentage}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {etat.phase === 'erreur' && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <p
              role="alert"
              className="max-w-xs rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900"
            >
              {etat.message}
            </p>
          </div>
        )}
      </div>

      <figcaption className="flex flex-col gap-2 p-2">
        <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Commandes de la maquette">
          <button type="button" className={bouton} onClick={recentrer} disabled={etat.phase === 'erreur'}>
            <span aria-hidden="true">⟲</span> Recentrer
          </button>
          <button
            type="button"
            className={bouton}
            aria-pressed={rotation}
            onClick={() => setRotation((r) => !r)}
            disabled={etat.phase === 'erreur'}
          >
            <span aria-hidden="true">↻</span> Rotation auto
          </button>
          <button
            type="button"
            className={bouton}
            aria-pressed={pleinEcran}
            onClick={() => void basculerPleinEcran()}
          >
            <span aria-hidden="true">⛶</span> {pleinEcran ? 'Quitter le plein écran' : 'Plein écran'}
          </button>
        </div>
        <p className="px-1 text-xs text-slate-600 dark:text-slate-400">
          Un doigt : tourner · Deux doigts : zoomer et déplacer
        </p>
      </figcaption>
    </figure>
  );
}
