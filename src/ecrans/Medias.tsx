// Photos et maquettes 3D : galerie par rubrique, ajout depuis le téléphone, visionneuses.
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useRef, useState, type ChangeEvent, type TouchEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BarreProgression, Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { date } from '../composants/format.ts';
import { usePleinEcran } from '../composants/pleinEcran.ts';
import { IconeAjout, IconeCube, IconePhoto } from '../composants/Icones.tsx';
import {
  chargerFichier,
  estAffichable,
  mettreALaCorbeille,
  messageEnvoi,
  reduirePhoto,
  televerser,
  urlFichier,
  urlVignette,
  useMedias,
  useRafraichirMedias,
} from '../data/medias.ts';
import { useModeDemo } from '../data/donnees.ts';
import {
  CATEGORIES_MEDIAS,
  categorie as trouverCategorie,
  type CategorieMedia,
  type IdCategorie,
  type Media,
} from '../noyau/medias.ts';

const Visionneuse3D = lazy(() => import('../composants/Visionneuse3D.tsx'));

const CLE_REDUIRE = 'follhome.reduire-photos';

function taille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

function dateMedia(iso: string): string {
  return date(iso.slice(0, 10));
}

// ---------------------------------------------------------------------------
// Vignette

function Vignette({ m, className = '' }: { m: Media; className?: string }) {
  const q = useQuery({
    queryKey: ['vignette', m.id, m.modifieLe],
    queryFn: () => urlVignette(m),
    staleTime: Infinity,
    retry: 1,
  });
  if (q.data) return <img src={q.data} alt={m.nom} loading="lazy" className={`object-cover ${className}`} />;
  return (
    <div
      className={`flex items-center justify-center bg-slate-200 text-slate-500 dark:bg-slate-800 ${className} ${
        q.isPending ? 'animate-pulse' : ''
      }`}
      role="img"
      aria-label={q.isError ? `${m.nom} : aperçu indisponible` : `${m.nom} : chargement`}
    >
      <IconePhoto className="text-2xl" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Envoi

interface Envoi {
  cle: string;
  nom: string;
  part: number;
  etat: 'attente' | 'envoi' | 'fini' | 'erreur';
  message?: string;
}

function useEnvois(c: CategorieMedia) {
  const [envois, setEnvois] = useState<Envoi[]>([]);
  const rafraichir = useRafraichirMedias();
  const maj = (cle: string, modif: Partial<Envoi>) =>
    setEnvois((avant) => avant.map((e) => (e.cle === cle ? { ...e, ...modif } : e)));

  const envoyer = async (fichiers: File[], reduire: boolean) => {
    const lot = fichiers.map((f, i) => ({ f, cle: `${Date.now()}-${i}-${f.name}` }));
    setEnvois((avant) => [
      ...avant.filter((e) => e.etat !== 'fini'),
      ...lot.map(({ f, cle }): Envoi => ({ cle, nom: f.name, part: 0, etat: 'attente' })),
    ]);
    // Un fichier après l'autre : le réseau mobile n'aime pas les envois parallèles.
    for (const { f, cle } of lot) {
      maj(cle, { etat: 'envoi' });
      try {
        const fichier = reduire && c.genre === 'photo' ? await reduirePhoto(f) : f;
        await televerser(c.id, fichier, (part) => maj(cle, { part }));
        maj(cle, { etat: 'fini', part: 1 });
      } catch (e) {
        maj(cle, { etat: 'erreur', message: messageEnvoi(e) });
      }
    }
    await rafraichir();
  };
  return {
    envois,
    envoyer,
    effacer: () => setEnvois((a) => a.filter((e) => e.etat === 'envoi' || e.etat === 'attente')),
  };
}

function BoutonsAjout({ c, onFichiers }: { c: CategorieMedia; onFichiers: (f: File[]) => void }) {
  const choisir = useRef<HTMLInputElement>(null);
  const photographier = useRef<HTMLInputElement>(null);
  const recevoir = (e: ChangeEvent<HTMLInputElement>) => {
    const liste = [...(e.target.files ?? [])];
    e.target.value = '';
    if (liste.length) onFichiers(liste);
  };
  const accept = c.genre === 'photo' ? 'image/*' : c.extensions.map((x) => `.${x}`).join(',');
  const bouton =
    'flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold';
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => choisir.current?.click()}
        className={`${bouton} bg-teal-700 text-white dark:bg-teal-400 dark:text-slate-950`}
      >
        <IconeAjout className="text-xl" />
        {c.genre === 'photo' ? 'Ajouter des photos' : 'Ajouter une maquette GLB'}
      </button>
      {c.genre === 'photo' && (
        <button
          type="button"
          onClick={() => photographier.current?.click()}
          className={`${bouton} ring-1 ring-teal-700/50 text-teal-900 dark:text-teal-200`}
        >
          <IconePhoto className="text-xl" />
          Prendre une photo
        </button>
      )}
      <input
        ref={choisir}
        type="file"
        multiple
        accept={accept}
        onChange={recevoir}
        className="hidden"
        aria-label={`Choisir des fichiers pour « ${c.nom} »`}
        data-testid="choisir-fichiers"
      />
      <input
        ref={photographier}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={recevoir}
        className="hidden"
        aria-hidden
        tabIndex={-1}
      />
    </div>
  );
}

function SuiviEnvois({ envois, effacer }: { envois: Envoi[]; effacer: () => void }) {
  if (envois.length === 0) return null;
  const finis = envois.filter((e) => e.etat === 'fini').length;
  return (
    <section
      aria-label="Envois"
      className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
    >
      <div className="mb-2 flex items-center justify-between text-sm">
        <p className="font-semibold">
          Envoi vers Google Drive : {finis}/{envois.length}
        </p>
        {envois.every((e) => e.etat === 'fini' || e.etat === 'erreur') && (
          <button
            type="button"
            onClick={effacer}
            className="min-h-11 px-2 font-medium text-teal-800 dark:text-teal-300"
          >
            Masquer
          </button>
        )}
      </div>
      <ul className="space-y-2">
        {envois.map((e) => (
          <li key={e.cle} className="text-sm">
            <p className="flex justify-between gap-2">
              <span className="truncate">{e.nom}</span>
              <span
                className={`shrink-0 ${e.etat === 'erreur' ? 'font-medium text-red-700 dark:text-red-300' : 'text-slate-600 dark:text-slate-400'}`}
              >
                {e.etat === 'attente'
                  ? 'en attente'
                  : e.etat === 'envoi'
                    ? `${Math.round(e.part * 100)} %`
                    : e.etat === 'fini'
                      ? 'envoyé ✓'
                      : 'échec'}
              </span>
            </p>
            {e.etat === 'envoi' && <BarreProgression part={e.part} libelle={`Envoi de ${e.nom}`} />}
            {e.message && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                {e.message}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Galerie

export function GalerieMedias() {
  const [params, setParams] = useSearchParams();
  const c = trouverCategorie(params.get('c')) ?? CATEGORIES_MEDIAS[0]!;
  const { data, isPending, error } = useMedias();
  const demo = useModeDemo();
  const { envois, envoyer, effacer } = useEnvois(c);
  const [reduire, setReduire] = useState(() => localStorage.getItem(CLE_REDUIRE) !== 'non');

  const fichiers = data?.categories.find((x) => x.id === c.id)?.fichiers ?? [];
  const nombre = (id: IdCategorie) => data?.categories.find((x) => x.id === id)?.fichiers.length;

  return (
    <div>
      <TitreEcran sousTitre="Rangées dans Google Drive, à côté des classeurs">Photos et 3D</TitreEcran>
      <div className="mb-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="Rubriques">
        {CATEGORIES_MEDIAS.map((x) => {
          const actif = x.id === c.id;
          const n = nombre(x.id);
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={actif}
              onClick={() => setParams({ c: x.id }, { replace: true })}
              className={`flex min-h-14 flex-col items-center justify-center rounded-xl px-1 text-xs leading-tight font-semibold ring-1 ${
                actif
                  ? 'bg-slate-900 text-white ring-slate-900 dark:bg-white dark:text-slate-900 dark:ring-white'
                  : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
              }`}
            >
              {x.genre === 'photo' ? (
                <IconePhoto className="mb-0.5 text-base" />
              ) : (
                <IconeCube className="mb-0.5 text-base" />
              )}
              {x.nom}
              {n !== undefined && <span className="font-normal opacity-75">{n}</span>}
            </button>
          );
        })}
      </div>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">{c.description}</p>

      <BoutonsAjout c={c} onFichiers={(f) => void envoyer(f, reduire)} />
      {c.genre === 'photo' && (
        <label className="mt-1 flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-teal-700"
            checked={reduire}
            onChange={(e) => {
              setReduire(e.target.checked);
              localStorage.setItem(CLE_REDUIRE, e.target.checked ? 'oui' : 'non');
            }}
          />
          Réduire les photos avant l’envoi (plus rapide, sans position GPS)
        </label>
      )}
      {demo && (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Démonstration : les fichiers ajoutés restent sur ce téléphone le temps de la visite.
        </p>
      )}
      <SuiviEnvois envois={envois} effacer={effacer} />

      <div className="mt-4">
        {!data ? (
          isPending && !error ? (
            <Chargement />
          ) : (
            <Erreur message={error?.message ?? ''} />
          )
        ) : fichiers.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-800">
            Rien pour l’instant dans « {c.nom} ».
          </p>
        ) : c.genre === 'photo' ? (
          <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4">
            {fichiers.map((m) => (
              <li key={m.id}>
                <Link
                  to={`/medias/${c.id}/${encodeURIComponent(m.id)}`}
                  className="block overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-teal-600"
                  aria-label={m.nom}
                >
                  <Vignette m={m} className="aspect-square w-full" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-2">
            {fichiers.map((m) => (
              <li key={m.id}>
                <Link
                  to={`/medias/${c.id}/${encodeURIComponent(m.id)}`}
                  className="flex min-h-16 items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
                >
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-slate-800 text-white">
                    <IconeCube className="text-2xl" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.nom}</span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      {taille(m.taille)} · {dateMedia(m.modifieLe)}
                    </span>
                  </span>
                  <span className="text-sm font-medium text-teal-800 dark:text-teal-300">Voir en 3D</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fiche : photo plein écran ou maquette 3D

function Corbeille({ m, apres }: { m: Media; apres: () => void }) {
  const [confirmer, setConfirmer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const rafraichir = useRafraichirMedias();
  if (!confirmer) {
    return (
      <button
        type="button"
        onClick={() => setConfirmer(true)}
        className="min-h-11 text-sm font-medium text-red-700 dark:text-red-300"
      >
        Mettre à la corbeille…
      </button>
    );
  }
  return (
    <div className="rounded-xl bg-red-50 p-3 text-sm dark:bg-red-950">
      <p>« {m.nom} » ira dans la corbeille de Google Drive (récupérable 30 jours).</p>
      {erreur && (
        <p role="alert" className="mt-1 font-medium text-red-800 dark:text-red-200">
          {erreur}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => setConfirmer(false)}
          className="min-h-11 flex-1 rounded-xl ring-1 ring-slate-300 dark:ring-slate-700"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={async () => {
            try {
              await mettreALaCorbeille(m);
              await rafraichir();
              apres();
            } catch (e) {
              setErreur(messageEnvoi(e));
            }
          }}
          className="min-h-11 flex-1 rounded-xl bg-red-700 font-semibold text-white"
        >
          Confirmer
        </button>
      </div>
    </div>
  );
}

function Photo({ m, plein = false }: { m: Media; plein?: boolean }) {
  const [part, setPart] = useState(0);
  const complet = estAffichable(m);
  const q = useQuery({
    queryKey: ['fichier', m.id, m.modifieLe, complet],
    queryFn: () => (complet ? urlFichier(m, setPart) : urlVignette(m)),
    staleTime: Infinity,
    retry: 1,
  });
  if (q.data)
    return (
      <img
        src={q.data}
        alt={m.nom}
        className={
          plein
            ? 'h-full w-full object-contain'
            : 'max-h-[70vh] w-full rounded-xl bg-slate-900 object-contain'
        }
      />
    );
  if (q.isError) return <Erreur message={`Photo indisponible : ${q.error.message}`} />;
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 p-6 ${
        plein ? 'h-full w-full' : 'aspect-[4/3] rounded-xl bg-slate-100 dark:bg-slate-800'
      }`}
    >
      <Vignette m={m} className="max-h-48 w-full rounded-lg opacity-60" />
      {part > 0 && part < 1 && <BarreProgression part={part} libelle="Téléchargement de la photo" />}
    </div>
  );
}

const BOUTON_PLEIN =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-black/55 px-3 text-sm font-medium text-white backdrop-blur focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30';

/** Photo avec bouton plein écran paysage ; glisser à gauche ou à droite change de photo. */
function VuePhoto({
  m,
  rang,
  total,
  aller,
}: {
  m: Media;
  rang: number;
  total: number;
  aller: (k: number) => void;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const pe = usePleinEcran(cadre, { pivoter: true });
  const debut = useRef<{ x: number; y: number } | null>(null);
  const toucher = {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      debut.current = t ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: TouchEvent) => {
      const t = e.changedTouches[0];
      const d0 = debut.current;
      debut.current = null;
      if (!d0 || !t) return;
      // Cadre pivoté d'un quart de tour : la gauche de l'image est en haut de l'écran.
      const d = pe.pivote ? t.clientY - d0.y : t.clientX - d0.x;
      if (Math.abs(d) > 60) aller(d < 0 ? rang + 1 : rang - 1);
    },
  };
  return (
    <div
      ref={cadre}
      role="group"
      aria-label={`Photo : ${m.nom}`}
      className={pe.actif ? `${pe.classes} bg-black` : 'relative'}
      style={pe.style}
      {...toucher}
    >
      <Photo m={m} plein={pe.actif} />
      <div className="absolute top-2 right-2 flex gap-2">
        <button
          type="button"
          className={BOUTON_PLEIN}
          aria-pressed={pe.actif}
          onClick={() => void pe.basculer()}
        >
          <span aria-hidden="true">{pe.actif ? '✕' : '⛶'}</span>
          {pe.actif ? 'Quitter le plein écran' : 'Plein écran'}
        </button>
      </div>
      {pe.actif && (
        <>
          <button
            type="button"
            className={`${BOUTON_PLEIN} absolute top-1/2 left-2 -translate-y-1/2 text-xl`}
            disabled={rang <= 0}
            onClick={() => aller(rang - 1)}
            aria-label="Photo précédente"
          >
            ‹
          </button>
          <button
            type="button"
            className={`${BOUTON_PLEIN} absolute top-1/2 right-2 -translate-y-1/2 text-xl`}
            disabled={rang >= total - 1}
            onClick={() => aller(rang + 1)}
            aria-label="Photo suivante"
          >
            ›
          </button>
          <p className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-lg bg-black/55 px-2 py-1 text-xs text-white tabular-nums">
            {rang + 1} / {total}
            {pe.tourner ? ' · tournez le téléphone' : ''}
          </p>
        </>
      )}
    </div>
  );
}

function Maquette({ m }: { m: Media }) {
  const [part, setPart] = useState(0);
  const q = useQuery({
    queryKey: ['blob3d', m.id, m.modifieLe],
    queryFn: () => chargerFichier(m, setPart),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  if (q.isError) return <Erreur message={`Maquette indisponible : ${q.error.message}`} />;
  if (!q.data) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 rounded-2xl bg-slate-100 p-6 dark:bg-slate-800">
        <IconeCube className="animate-pulse text-5xl text-teal-700 dark:text-teal-300" />
        <p className="text-sm">Téléchargement de la maquette… {Math.round(part * 100)} %</p>
        <div className="w-full max-w-xs">
          <BarreProgression part={part} libelle="Téléchargement de la maquette" />
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {taille(m.taille)} · gardée ensuite sur le téléphone
        </p>
      </div>
    );
  }
  return (
    <Suspense fallback={<Chargement />}>
      <Visionneuse3D source={q.data} titre={m.nom} />
    </Suspense>
  );
}

export function FicheMedia() {
  const { categorie: idCat, id } = useParams();
  const naviguer = useNavigate();
  const { data, isPending, error } = useMedias();
  const c = trouverCategorie(idCat);
  if (!c) return <Erreur message="Rubrique inconnue." />;
  if (!data) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;
  const liste = data.categories.find((x) => x.id === c.id)?.fichiers ?? [];
  const i = liste.findIndex((x) => x.id === id);
  const m = liste[i];
  const retour = `/medias?c=${c.id}`;
  if (!m) return <Erreur message="Ce fichier n’existe plus dans Google Drive." />;
  const aller = (k: number) => {
    const cible = liste[k];
    if (cible) naviguer(`/medias/${c.id}/${encodeURIComponent(cible.id)}`, { replace: true });
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Link
          to={retour}
          className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
        >
          ‹ {c.nom}
        </Link>
        <span className="text-sm text-slate-600 tabular-nums dark:text-slate-400">
          {i + 1} / {liste.length}
        </span>
      </div>
      {c.genre === 'photo' ? (
        <VuePhoto m={m} rang={i} total={liste.length} aller={aller} />
      ) : (
        <Maquette m={m} />
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={i <= 0}
          onClick={() => aller(i - 1)}
          className="min-h-11 flex-1 rounded-xl font-medium ring-1 ring-slate-300 disabled:opacity-40 dark:ring-slate-700"
        >
          ‹ Précédent
        </button>
        <button
          type="button"
          disabled={i >= liste.length - 1}
          onClick={() => aller(i + 1)}
          className="min-h-11 flex-1 rounded-xl font-medium ring-1 ring-slate-300 disabled:opacity-40 dark:ring-slate-700"
        >
          Suivant ›
        </button>
      </div>
      <div className="rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <p className="font-semibold break-words">{m.nom}</p>
        <p className="mt-1 text-slate-600 dark:text-slate-400">
          {dateMedia(m.modifieLe)} · {taille(m.taille)}
          {m.largeur && m.hauteur ? ` · ${m.largeur} × ${m.hauteur} px` : ''}
        </p>
        <div className="mt-2">
          <Corbeille m={m} apres={() => naviguer(retour, { replace: true })} />
        </div>
      </div>
    </div>
  );
}
