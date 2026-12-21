// Mémo vocal enregistré dans l'application (MediaRecorder) : appuyer pour démarrer,
// arrêter, réécouter, puis garder ou recommencer. Le fichier part ensuite dans la file d'envoi.
import { useEffect, useRef, useState } from 'react';
import { formatEnregistrement } from './enregistrement.ts';
import { IconeMicro } from './Icones.tsx';

function duree(s: number): string {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

type Etat =
  | { phase: 'pret' }
  | { phase: 'enregistre'; debut: number }
  | { phase: 'fini'; fichier: File; url: string; secondes: number }
  | { phase: 'erreur'; message: string };

export function EnregistreurVocal({
  nomFichier,
  onGarder,
  onFermer,
}: {
  /** Nom sans extension (« Mémo 2026-12-21 14-05-12 »). */
  nomFichier: () => string;
  onGarder: (f: File) => void;
  onFermer: () => void;
}) {
  const [etat, setEtat] = useState<Etat>({ phase: 'pret' });
  const [maintenant, setMaintenant] = useState(0);
  const enregistreur = useRef<MediaRecorder | null>(null);
  const flux = useRef<MediaStream | null>(null);

  const couper = () => {
    flux.current?.getTracks().forEach((t) => t.stop());
    flux.current = null;
  };

  // Chronomètre pendant l'enregistrement.
  useEffect(() => {
    if (etat.phase !== 'enregistre') return;
    const t = setInterval(() => setMaintenant(Date.now()), 250);
    return () => clearInterval(t);
  }, [etat.phase]);

  // Micro coupé et URL libérée en quittant.
  useEffect(
    () => () => {
      if (enregistreur.current?.state === 'recording') enregistreur.current.stop();
      flux.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => {
    if (etat.phase !== 'fini') return;
    const url = etat.url;
    return () => URL.revokeObjectURL(url);
  }, [etat]);

  const demarrer = async () => {
    const format = formatEnregistrement();
    if (!format || !navigator.mediaDevices?.getUserMedia) {
      setEtat({ phase: 'erreur', message: 'Ce navigateur ne sait pas enregistrer le son.' });
      return;
    }
    try {
      const f = await navigator.mediaDevices.getUserMedia({ audio: true });
      flux.current = f;
      const rec = new MediaRecorder(f, format.mime ? { mimeType: format.mime } : undefined);
      const morceaux: Blob[] = [];
      const debut = Date.now();
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) morceaux.push(e.data);
      };
      rec.onstop = () => {
        couper();
        const type = (rec.mimeType || format.mime || 'audio/webm').split(';')[0]!;
        const ext = type === 'audio/mp4' ? 'm4a' : type === 'audio/ogg' ? 'ogg' : 'webm';
        const fichier = new File(morceaux, `${nomFichier()}.${ext}`, { type });
        setEtat({
          phase: 'fini',
          fichier,
          url: URL.createObjectURL(fichier),
          secondes: (Date.now() - debut) / 1000,
        });
      };
      enregistreur.current = rec;
      rec.start(1000);
      setMaintenant(debut);
      setEtat({ phase: 'enregistre', debut });
    } catch {
      couper();
      setEtat({
        phase: 'erreur',
        message:
          'Micro refusé ou indisponible : autorisez le micro pour cette application dans les réglages.',
      });
    }
  };

  const arreter = () => enregistreur.current?.stop();

  const bouton = 'min-h-12 flex-1 rounded-xl px-3 text-sm font-semibold';
  return (
    <section
      aria-label="Mémo vocal"
      className="mt-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
    >
      <div className="flex items-center gap-3">
        <span
          className={`flex size-12 items-center justify-center rounded-full text-2xl ${
            etat.phase === 'enregistre'
              ? 'animate-pulse bg-red-600 text-white'
              : 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200'
          }`}
        >
          <IconeMicro />
        </span>
        <p className="flex-1 text-sm" role="status" aria-live="polite">
          {etat.phase === 'pret' && 'Prêt à enregistrer.'}
          {etat.phase === 'enregistre' && (
            <>
              Enregistrement… <span className="tabular-nums">{duree((maintenant - etat.debut) / 1000)}</span>
            </>
          )}
          {etat.phase === 'fini' && `Mémo de ${duree(etat.secondes)} : réécoutez-le avant de le garder.`}
          {etat.phase === 'erreur' && <span className="text-red-700 dark:text-red-300">{etat.message}</span>}
        </p>
      </div>
      {etat.phase === 'fini' && <audio controls src={etat.url} className="mt-3 w-full" />}
      <div className="mt-3 flex gap-2">
        {etat.phase === 'enregistre' ? (
          <button type="button" onClick={arreter} className={`${bouton} bg-red-700 text-white`}>
            ■ Arrêter
          </button>
        ) : etat.phase === 'fini' ? (
          <>
            <button
              type="button"
              onClick={() => setEtat({ phase: 'pret' })}
              className={`${bouton} ring-1 ring-slate-300 dark:ring-slate-700`}
            >
              Recommencer
            </button>
            <button
              type="button"
              onClick={() => onGarder(etat.fichier)}
              className={`${bouton} bg-teal-700 text-white dark:bg-teal-400 dark:text-slate-950`}
            >
              Garder le mémo
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onFermer}
              className={`${bouton} ring-1 ring-slate-300 dark:ring-slate-700`}
            >
              Fermer
            </button>
            <button
              type="button"
              onClick={() => void demarrer()}
              className={`${bouton} bg-red-700 text-white`}
            >
              ● Enregistrer
            </button>
          </>
        )}
      </div>
    </section>
  );
}
