// Appareil photo dans l'application, avec choix de l'objectif (ultra grand-angle 0,5×, 1×, télé)
// et du zoom quand le téléphone le permet. Le sélecteur de fichier « capture » du navigateur ouvre
// un appareil simplifié, souvent sans le 0,5× : ici on choisit l'objectif soi-même.
// Plusieurs photos de suite : chacune part tout de suite dans la file d'envoi.
import { useEffect, useRef, useState } from 'react';
import { libelleZoom, objectifsProposes, paliersZoom, type Objectif } from './objectifs.ts';

interface CapaciteZoom {
  min: number;
  max: number;
}

/** API ImageCapture (Chrome) : photo à la pleine définition du capteur. */
interface CaptureImage {
  takePhoto: () => Promise<Blob>;
}
type ConstructeurCapture = new (piste: MediaStreamTrack) => CaptureImage;

const CLE_OBJECTIF = 'follhome.objectif-photo';

function couper(flux: MediaStream | null) {
  flux?.getTracks().forEach((t) => t.stop());
}

/** Définition demandée : la plus grande que l'objectif accepte (4:3, comme l'appareil photo). */
function contraintes(deviceId?: string): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
      width: { ideal: 4032 },
      height: { ideal: 3024 },
    },
  };
}

async function photographier(video: HTMLVideoElement, piste: MediaStreamTrack | undefined): Promise<Blob> {
  const IC = (globalThis as { ImageCapture?: ConstructeurCapture }).ImageCapture;
  if (IC && piste) {
    try {
      return await new IC(piste).takePhoto();
    } catch {
      // Repli sur l'image de la vidéo.
    }
  }
  const toile = document.createElement('canvas');
  toile.width = video.videoWidth || 1280;
  toile.height = video.videoHeight || 960;
  const ctx = toile.getContext('2d');
  if (!ctx) throw new Error('Photo impossible sur ce navigateur.');
  ctx.drawImage(video, 0, 0, toile.width, toile.height);
  const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Photo impossible sur ce navigateur.');
  return blob;
}

export function AppareilPhoto({
  onPhoto,
  onFermer,
  onAppareilSysteme,
}: {
  onPhoto: (f: File) => void;
  onFermer: () => void;
  /** Ouvre l'appareil photo du téléphone (sélecteur de fichier) à la place. */
  onAppareilSysteme: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const flux = useRef<MediaStream | null>(null);
  const [objectifs, setObjectifs] = useState<Objectif[]>([]);
  const [choisi, setChoisi] = useState<string | null>(() => localStorage.getItem(CLE_OBJECTIF));
  const [zoom, setZoom] = useState<{ capacite: CapaciteZoom; valeur: number } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pret, setPret] = useState(false);
  const [actuel, setActuel] = useState<string | null>(null);
  const [prises, setPrises] = useState(0);
  const [eclair, setEclair] = useState(false);
  const [occupe, setOccupe] = useState(false);

  // Ouverture de l'objectif choisi (ou de l'objectif arrière par défaut), puis liste des objectifs.
  useEffect(() => {
    let actif = true;
    const ouvrir = async () => {
      couper(flux.current);
      let f: MediaStream;
      try {
        f = await navigator.mediaDevices.getUserMedia(contraintes(choisi ?? undefined));
      } catch (e) {
        if (choisi && (e as { name?: string }).name === 'OverconstrainedError') {
          // Objectif mémorisé disparu (autre téléphone) : on reprend l'objectif par défaut.
          localStorage.removeItem(CLE_OBJECTIF);
          if (actif) setChoisi(null);
          return;
        }
        if (actif)
          setErreur(
            'Appareil photo refusé ou indisponible : autorisez la caméra pour cette application, ou utilisez l’appareil photo du téléphone.',
          );
        return;
      }
      if (!actif) {
        couper(f);
        return;
      }
      flux.current = f;
      const v = video.current;
      if (v) {
        v.srcObject = f;
        await v.play().catch(() => {});
      }
      const piste = f.getVideoTracks()[0];
      setActuel(piste?.getSettings?.().deviceId ?? null);
      const cap = (piste?.getCapabilities?.() ?? {}) as { zoom?: CapaciteZoom };
      const reglage = (piste?.getSettings?.() ?? {}) as { zoom?: number };
      setZoom(
        cap.zoom && cap.zoom.max > cap.zoom.min ? { capacite: cap.zoom, valeur: reglage.zoom ?? 1 } : null,
      );
      // Les noms des objectifs ne sont lisibles qu'une fois la caméra autorisée.
      const appareils = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === 'videoinput',
      );
      if (!actif) return;
      setObjectifs(objectifsProposes(appareils));
      setErreur(null);
      setPret(true);
    };
    void ouvrir();
    return () => {
      actif = false;
    };
  }, [choisi]);

  // Caméra coupée en fermant.
  useEffect(() => () => couper(flux.current), []);

  const changerObjectif = (o: Objectif) => {
    if (o.id === actuel) return;
    localStorage.setItem(CLE_OBJECTIF, o.id);
    setPret(false);
    setChoisi(o.id);
  };

  const changerZoom = async (z: number) => {
    const piste = flux.current?.getVideoTracks()[0];
    if (!piste || !zoom) return;
    try {
      await piste.applyConstraints({ advanced: [{ zoom: z } as MediaTrackConstraintSet] });
      setZoom({ ...zoom, valeur: z });
    } catch {
      // Zoom refusé : on garde le précédent.
    }
  };

  const declencher = async () => {
    const v = video.current;
    if (!v || occupe) return;
    setOccupe(true);
    setEclair(true);
    setTimeout(() => setEclair(false), 150);
    try {
      const blob = await photographier(v, flux.current?.getVideoTracks()[0]);
      const maintenant = Date.now();
      onPhoto(new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg', lastModified: maintenant }));
      setPrises((n) => n + 1);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Photo impossible.');
    } finally {
      setOccupe(false);
    }
  };

  // Zoom proposé seulement sans objectif ultra grand-angle séparé (sinon deux « 0,5× » prêtent à confusion).
  const paliers = objectifs.some((o) => o.sorte === 'ultra') ? [] : paliersZoom(zoom?.capacite);
  const pastille = (actif: boolean) =>
    `min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold ${
      actif ? 'bg-amber-300 text-slate-950' : 'bg-black/50 text-white ring-1 ring-white/40'
    }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Appareil photo"
      className="fixed inset-0 z-50 flex flex-col bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white"
    >
      <div className="flex items-center justify-between gap-2 p-2">
        <button type="button" onClick={onFermer} className="min-h-11 rounded-xl px-3 text-sm font-semibold">
          {prises > 0 ? `Terminé (${prises})` : 'Fermer'}
        </button>
        <button
          type="button"
          onClick={() => {
            couper(flux.current);
            onAppareilSysteme();
          }}
          className="min-h-11 rounded-xl px-3 text-xs underline"
        >
          Appareil photo du téléphone
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <video
          ref={video}
          playsInline
          muted
          autoPlay
          aria-label="Aperçu de l’appareil photo"
          className="absolute inset-0 h-full w-full object-contain"
        />
        {eclair && <div className="pointer-events-none absolute inset-0 bg-white/70" />}
        {!pret && !erreur && (
          <p role="status" className="absolute inset-0 flex items-center justify-center text-sm">
            Ouverture de l’appareil photo…
          </p>
        )}
        {erreur && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <p role="alert" className="max-w-xs rounded-xl bg-red-950/90 p-3 text-sm">
              {erreur}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-3 p-3">
        {objectifs.length > 1 && (
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Objectif">
            {objectifs.map((o) => (
              <button
                key={o.id}
                type="button"
                title={o.nom}
                aria-pressed={o.id === actuel}
                onClick={() => changerObjectif(o)}
                className={pastille(o.id === actuel)}
              >
                {o.libelle}
              </button>
            ))}
          </div>
        )}
        {paliers.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Zoom">
            {paliers.map((z) => (
              <button
                key={z}
                type="button"
                aria-label={`Zoom ${libelleZoom(z)}`}
                aria-pressed={Math.abs((zoom?.valeur ?? 1) - z) < 0.05}
                onClick={() => void changerZoom(z)}
                className={pastille(Math.abs((zoom?.valeur ?? 1) - z) < 0.05)}
              >
                {libelleZoom(z)}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => void declencher()}
          disabled={!pret || occupe}
          aria-label="Prendre la photo"
          className="size-18 rounded-full border-4 border-white bg-white/20 disabled:opacity-40"
        />
      </div>
    </div>
  );
}
