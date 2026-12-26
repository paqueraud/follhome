// Photos, vidéos, mémos vocaux, panoramas et maquettes 3D : galerie par rubrique, prises de vue
// depuis le téléphone (mises en file d'envoi, donc possibles sans réseau), visionneuses.
import { useQuery } from '@tanstack/react-query';
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type TouchEvent,
} from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BarreProgression, Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { AppareilPhoto } from '../composants/AppareilPhoto.tsx';
import { appareilPossible } from '../composants/objectifs.ts';
import { EnregistreurVocal } from '../composants/EnregistreurVocal.tsx';
import { enregistrementPossible } from '../composants/enregistrement.ts';
import { date } from '../composants/format.ts';
import {
  IconeAjout,
  IconeCube,
  IconeDocument,
  IconeDossier,
  IconeMicro,
  IconePanorama,
  IconePhoto,
  IconeVideo,
} from '../composants/Icones.tsx';
import { usePleinEcran } from '../composants/pleinEcran.ts';
import { useModeDemo } from '../data/donnees.ts';
import { BoutonDessiner } from './DessinMedia.tsx';
import { cheminPoste } from './travaux-chemins.ts';
import { VERS_PIECES } from '../composants/cheminsEnvois.ts';
import {
  abandonner,
  ajouterEnvoi,
  demanderCorbeille,
  enAttentePour,
  estLocal,
  reessayer,
  remplacantDe,
  useEnvois,
  versMediaLocal,
} from '../data/envois.ts';
import {
  chargerFichier,
  estAffichable,
  messageCode,
  messageEnvoi,
  reduirePhoto,
  urlFichier,
  urlVignette,
  useMedias,
  usePiecesTache,
  useRubriques,
} from '../data/medias.ts';
import {
  categorieTache,
  estPanorama,
  filtreDocuments,
  extension,
  lireIdTache,
  jourDuMedia,
  nature,
  nomDessin,
  validerFichier,
  type CategorieMedia,
  type IdCategorie,
  type Media,
} from '../noyau/medias.ts';

const Visionneuse3D = lazy(() => import('../composants/Visionneuse3D.tsx'));
const VisionneusePanorama = lazy(() => import('../composants/VisionneusePanorama.tsx'));

const CLE_REDUIRE = 'follhome.reduire-photos';

function taille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

function dateMedia(iso: string): string {
  return date(iso.slice(0, 10));
}

function duree(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** « 2026-12-21 14-05-12 », heure de l'appareil. */
function horodatage(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

const EXTENSION_DU_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
};

/** Adresse d'une fiche (l'identifiant d'une rubrique générique est un nom de dossier). */
function lienFiche(c: CategorieMedia, idMedia: string): string {
  return `/medias/${encodeURIComponent(c.id)}/${encodeURIComponent(idMedia)}`;
}

/** Icône d'une rubrique, selon son genre. */
function IconeRubrique({ c, className }: { c: CategorieMedia; className?: string }) {
  const Icone =
    c.genre === 'modele3d'
      ? IconeCube
      : c.genre === 'visite'
        ? IconeVideo
        : c.genre === 'dossier'
          ? IconeDossier
          : IconePhoto;
  return <Icone className={className} />;
}

/** Renomme une prise de vue : « Visite 2026-12-21 14-05-12 – vidéo.mp4 » (l'iPhone nomme tout « image.jpg »). */
function renommer(f: File, prefixe: string, suffixe = ''): File {
  const ext = extension(f.name) || EXTENSION_DU_TYPE[f.type.split(';')[0]!] || 'bin';
  const nom = `${prefixe} ${horodatage(f.lastModified || Date.now())}${suffixe ? ` – ${suffixe}` : ''}.${ext}`;
  return new File([f], nom, { type: f.type, lastModified: f.lastModified });
}

// ---------------------------------------------------------------------------
// Liste d'une rubrique : fichiers de Drive + envois en attente sur l'appareil

function useListeRubrique(cat: IdCategorie) {
  // Pièces d'une tâche : liste propre à la tâche ; sinon, rubrique de la liste générale.
  const estTache = lireIdTache(cat) !== null;
  const general = useMedias();
  const pieces = usePiecesTache(cat, estTache);
  const q = estTache
    ? { ...pieces, data: pieces.data ? { ok: true as const, categories: [pieces.data] } : undefined }
    : general;
  const { envois } = useEnvois();
  const serveur = q.data?.categories.find((x) => x.id === cat);
  const { fichiers: locaux, masques } = enAttentePour(envois, cat);
  const tous = q.data
    ? [
        ...locaux.map(versMediaLocal).reverse(),
        ...(serveur?.fichiers ?? []).filter((m) => !masques.has(m.id)),
      ]
    : undefined;
  return {
    q,
    /** Le script ne connaît pas encore cette rubrique (version antérieure à 1.7.0). */
    rubriqueInconnue: !!q.data && !serveur,
    visibles: tous?.filter((m) => nature(m) !== 'dessin'),
    dessins: tous?.filter((m) => nature(m) === 'dessin') ?? [],
  };
}

// ---------------------------------------------------------------------------
// Vignette

function Vignette({ m, className = '' }: { m: Media; className?: string }) {
  const n = nature(m);
  const q = useQuery({
    queryKey: ['vignette', m.id, m.modifieLe],
    queryFn: () => urlVignette(m),
    staleTime: Infinity,
    retry: 1,
    // Drive calcule aussi une vignette pour les vidéos et les PDF (première page).
    enabled: n === 'photo' || ((n === 'video' || n === 'pdf') && !estLocal(m)),
  });
  const Icone =
    n === 'video'
      ? IconeVideo
      : n === 'audio'
        ? IconeMicro
        : n === 'pdf' || n === 'autre'
          ? IconeDocument
          : IconePhoto;
  return (
    <div className="relative" role="img" aria-label={m.nom}>
      {q.data ? (
        <img src={q.data} alt="" loading="lazy" className={`object-cover ${className}`} />
      ) : (
        <div
          className={`flex items-center justify-center bg-slate-200 text-slate-500 dark:bg-slate-800 ${className} ${
            q.isFetching ? 'animate-pulse' : ''
          }`}
        >
          <Icone className="text-2xl" />
        </div>
      )}
      {n === 'video' && (
        <span className="absolute right-1 bottom-1 rounded bg-black/60 px-1 text-[11px] font-medium text-white">
          ▶{m.duree ? ` ${duree(m.duree)}` : ''}
        </span>
      )}
      {(n === 'pdf' || n === 'autre') && (
        <span className="absolute right-1 bottom-1 rounded bg-black/60 px-1 text-[11px] font-medium text-white uppercase">
          {n === 'pdf' ? 'PDF' : extension(m.nom) || 'fichier'}
        </span>
      )}
      {estPanorama(m) && (
        <span className="absolute right-1 bottom-1 rounded bg-black/60 px-1 text-[11px] font-medium text-white">
          Panorama
        </span>
      )}
      {estLocal(m) && (
        <span className="absolute top-1 left-1 rounded bg-sky-800/90 px-1 text-[10px] font-medium text-white">
          à envoyer
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ajout

type Prise = 'photo' | 'video' | 'panorama' | 'import' | 'galerie';

function BoutonsAjout({
  c,
  onFichiers,
}: {
  c: CategorieMedia;
  onFichiers: (f: File[], prise: Prise) => void;
}) {
  const entrees = useRef<Partial<Record<Prise, HTMLInputElement | null>>>({});
  const [memo, setMemo] = useState(false);
  // L'appareil de l'application est une étape de l'historique : « retour » le ferme et
  // ramène là où l'on était (la tâche, la rubrique), au lieu de quitter la page.
  const location = useLocation();
  const naviguer = useNavigate();
  const camera = (location.state as { camera?: unknown } | null)?.camera === c.id;
  const setCamera = (ouvert: boolean) => {
    if (ouvert)
      naviguer({ pathname: location.pathname, search: location.search }, { state: { camera: c.id } });
    else if (camera) naviguer(-1);
  };
  const [aidePanorama, setAidePanorama] = useState(false);
  const recevoir = (prise: Prise) => (e: ChangeEvent<HTMLInputElement>) => {
    const liste = [...(e.target.files ?? [])];
    e.target.value = '';
    if (liste.length) onFichiers(liste, prise);
  };
  const ouvrir = (p: Prise) => entrees.current[p]?.click();
  // Photo : appareil de l'application (choix de l'objectif, 0,5×) ; sinon celui du téléphone.
  const photo = () => (appareilPossible() ? setCamera(true) : ouvrir('photo'));
  const appareil = camera && (
    <AppareilPhoto
      onPhoto={(f) => onFichiers([f], 'photo')}
      onFermer={() => setCamera(false)}
      onAppareilSysteme={() => {
        setCamera(false);
        ouvrir('photo');
      }}
    />
  );
  const principal =
    'flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white dark:bg-teal-400 dark:text-slate-950';
  const second =
    'flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold ring-1 ring-teal-700/50 text-teal-900 dark:text-teal-200';

  const entree = (p: Prise, accept: string, options: { capture?: boolean; multiple?: boolean } = {}) => (
    <input
      ref={(el) => {
        entrees.current[p] = el;
      }}
      type="file"
      accept={accept}
      {...(options.capture ? { capture: 'environment' as const } : {})}
      multiple={options.multiple ?? false}
      onChange={recevoir(p)}
      className="hidden"
      {...(p === 'import'
        ? { 'aria-label': `Choisir des fichiers pour « ${c.nom} »`, 'data-testid': 'choisir-fichiers' }
        : p === 'galerie'
          ? { 'aria-label': `Choisir dans la galerie pour « ${c.nom} »`, 'data-testid': 'choisir-galerie' }
          : { 'aria-hidden': true, 'data-testid': `prise-${p}` })}
      tabIndex={-1}
    />
  );
  const tout = c.extensions.map((x) => `.${x}`).join(',');

  if (c.genre === 'modele3d') {
    return (
      <div className="flex gap-2">
        <button type="button" onClick={() => ouvrir('import')} className={principal}>
          <IconeAjout className="text-xl" />
          Ajouter une maquette GLB
        </button>
        {entree('import', tout, { multiple: true })}
      </div>
    );
  }

  if (c.genre === 'dossier') {
    // Rubrique créée dans Drive, pièces d'une tâche : photo, vidéo, galerie, documents.
    const petit =
      'flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-xs font-semibold';
    return (
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={photo}
          className={`${petit} bg-teal-700 text-white dark:bg-teal-400 dark:text-slate-950`}
        >
          <IconePhoto className="text-xl" />
          Photo
        </button>
        <button
          type="button"
          onClick={() => ouvrir('video')}
          className={`${petit} bg-teal-700 text-white dark:bg-teal-400 dark:text-slate-950`}
        >
          <IconeVideo className="text-xl" />
          Vidéo
        </button>
        <button
          type="button"
          onClick={() => ouvrir('galerie')}
          className={`${petit} ring-1 ring-teal-700/50 text-teal-900 dark:text-teal-200`}
        >
          <IconePhoto className="text-xl" />
          Galerie
        </button>
        <button
          type="button"
          onClick={() => ouvrir('import')}
          className={`${petit} ring-1 ring-teal-700/50 text-teal-900 dark:text-teal-200`}
        >
          <IconeDocument className="text-xl" />
          Documents
        </button>
        {entree('galerie', 'image/*,video/*', { multiple: true })}
        {entree('video', 'video/*', { capture: true })}
        {entree('import', filtreDocuments(c), { multiple: true })}
        {entree('photo', 'image/*', { capture: true })}
        {appareil}
      </div>
    );
  }

  if (c.genre === 'photo') {
    return (
      <div className="flex gap-2">
        <button type="button" onClick={() => ouvrir('import')} className={principal}>
          <IconeAjout className="text-xl" />
          Ajouter des photos
        </button>
        <button type="button" onClick={photo} className={second}>
          <IconePhoto className="text-xl" />
          Prendre une photo
        </button>
        {entree('import', 'image/*', { multiple: true })}
        {entree('photo', 'image/*', { capture: true })}
        {appareil}
      </div>
    );
  }

  // Visite : toutes les prises de vue.
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={photo} className={principal}>
          <IconePhoto className="text-xl" />
          Photo
        </button>
        <button type="button" onClick={() => ouvrir('video')} className={principal}>
          <IconeVideo className="text-xl" />
          Vidéo
        </button>
        <button
          type="button"
          onClick={() => (enregistrementPossible() ? setMemo(true) : ouvrir('import'))}
          className={principal}
          aria-expanded={memo}
        >
          <IconeMicro className="text-xl" />
          Mémo vocal
        </button>
        <button
          type="button"
          onClick={() => setAidePanorama((v) => !v)}
          className={principal}
          aria-expanded={aidePanorama}
        >
          <IconePanorama className="text-xl" />
          Panorama
        </button>
      </div>
      <button type="button" onClick={() => ouvrir('import')} className={`${second} mt-2 w-full`}>
        <IconeAjout className="text-xl" />
        Importer depuis la galerie ou les fichiers
      </button>
      {entree('photo', 'image/*', { capture: true })}
      {entree('video', 'video/*', { capture: true })}
      {entree('panorama', 'image/*')}
      {appareil}
      {entree('import', `image/*,video/*,audio/*,${tout}`, { multiple: true })}

      {aidePanorama && (
        <section
          aria-label="Panorama"
          className="mt-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
        >
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Ouvrez l’<strong>appareil photo</strong> du téléphone et choisissez le mode{' '}
              <strong>Panorama</strong> (une page web ne peut pas l’ouvrir elle-même).
            </li>
            <li>Prenez le panorama, puis revenez ici.</li>
            <li>Choisissez-le dans la galerie : il sera rangé comme panorama, en pleine définition.</li>
          </ol>
          <button type="button" onClick={() => ouvrir('panorama')} className={`${principal} mt-3 w-full`}>
            Choisir le panorama
          </button>
        </section>
      )}
      {memo && (
        <EnregistreurVocal
          nomFichier={() => `Mémo ${horodatage(Date.now())}`}
          onGarder={(f) => {
            setMemo(false);
            onFichiers([f], 'import');
          }}
          onFermer={() => setMemo(false)}
        />
      )}
    </div>
  );
}

/** Renomme les prises de vue de visite et réduit les photos si demandé. */
async function preparer(c: CategorieMedia, f: File, prise: Prise, reduire: boolean): Promise<File> {
  let fichier = f;
  if (c.genre === 'visite') {
    if (prise === 'photo') fichier = renommer(f, 'Visite', 'photo');
    else if (prise === 'video') fichier = renommer(f, 'Visite', 'vidéo');
    else if (prise === 'panorama') fichier = renommer(f, 'Panorama');
  }
  if (reduire && nature({ nom: fichier.name, mime: fichier.type }) === 'photo') {
    // Un panorama garde sa définition : on le parcourt en grand.
    fichier = await reduirePhoto(fichier, prise === 'panorama' ? 8192 : 2560);
  }
  return fichier;
}

function SuiviEnvois({ cat }: { cat: IdCategorie }) {
  const { envois, enCours, part } = useEnvois();
  const liste = envois.filter((e) => e.categorie === cat);
  if (liste.length === 0) return null;
  const hors = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <section
      aria-label="Envois en attente"
      className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
    >
      <p className="mb-2 text-sm font-semibold">
        Vers Google Drive : {liste.length} en attente{hors ? ' (hors connexion)' : ''}
      </p>
      <ul className="space-y-2">
        {liste.map((e) => {
          const nom = e.sorte === 'fichier' ? e.nom : `Corbeille : ${e.media.nom}`;
          return (
            <li key={e.id} className="text-sm">
              <p className="flex justify-between gap-2">
                <span className="truncate">{nom}</span>
                <span
                  className={`shrink-0 ${e.erreur ? 'font-medium text-red-700 dark:text-red-300' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  {e.erreur
                    ? 'échec'
                    : enCours === e.id
                      ? `${Math.round(part * 100)} %`
                      : e.sorte === 'fichier'
                        ? `${taille(e.taille)} · en attente`
                        : 'en attente'}
                </span>
              </p>
              {enCours === e.id && <BarreProgression part={part} libelle={`Envoi de ${nom}`} />}
              {e.erreur && (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p role="alert" className="flex-1 text-xs text-red-700 dark:text-red-300">
                    {e.erreur}
                  </p>
                  <button
                    type="button"
                    onClick={() => void reessayer(e.id)}
                    className="min-h-11 px-2 text-xs font-medium text-teal-800 dark:text-teal-300"
                  >
                    Réessayer
                  </button>
                  <button
                    type="button"
                    onClick={() => void abandonner(e.id)}
                    className="min-h-11 px-2 text-xs font-medium text-red-700 dark:text-red-300"
                  >
                    Abandonner
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Galerie

type Filtre = 'tout' | 'photo' | 'video' | 'audio' | 'panorama';
const FILTRES: { id: Filtre; nom: string }[] = [
  { id: 'tout', nom: 'Tout' },
  { id: 'photo', nom: 'Photos' },
  { id: 'video', nom: 'Vidéos' },
  { id: 'audio', nom: 'Sons' },
  { id: 'panorama', nom: 'Panoramas' },
];

function garder(m: Media, f: Filtre): boolean {
  if (f === 'tout') return true;
  if (f === 'panorama') return estPanorama(m);
  if (f === 'photo') return nature(m) === 'photo' && !estPanorama(m);
  return nature(m) === f;
}

function Grille({ c, fichiers }: { c: CategorieMedia; fichiers: Media[] }) {
  return (
    <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4">
      {fichiers.map((m) => (
        <li key={m.id}>
          <Link
            to={lienFiche(c, m.id)}
            className="block overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-teal-600"
            aria-label={m.nom}
          >
            {nature(m) === 'audio' ? (
              <div className="flex aspect-square w-full flex-col items-center justify-center gap-1 bg-teal-50 p-1 text-center text-teal-900 dark:bg-teal-950 dark:text-teal-100">
                <IconeMicro className="text-2xl" />
                <span className="line-clamp-2 text-[11px] leading-tight">
                  {m.nom.replace(/\.[^.]+$/, '')}
                </span>
                {estLocal(m) && <span className="text-[10px] text-sky-800 dark:text-sky-300">à envoyer</span>}
              </div>
            ) : (
              <Vignette m={m} className="aspect-square w-full" />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ParJour({ c, fichiers }: { c: CategorieMedia; fichiers: Media[] }) {
  const jours = new Map<string, Media[]>();
  for (const m of fichiers) {
    const j = jourDuMedia(m);
    jours.set(j, [...(jours.get(j) ?? []), m]);
  }
  const ordre = [...jours.keys()].sort().reverse();
  return (
    <div className="space-y-4">
      {ordre.map((j) => {
        const du = jours.get(j) ?? [];
        return (
          <section key={j} aria-label={`Visite du ${date(j)}`}>
            <h2 className="mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
              Visite du {date(j)} <span className="font-normal opacity-70">· {du.length}</span>
            </h2>
            <Grille c={c} fichiers={[...du].sort((a, b) => b.nom.localeCompare(a.nom))} />
          </section>
        );
      })}
    </div>
  );
}

export function GalerieMedias() {
  const [params, setParams] = useSearchParams();
  const { rubriques, trouver } = useRubriques();
  // Par défaut : la première rubrique, « Visite ».
  const c = trouver(params.get('c')) ?? rubriques[0]!;
  const { q, visibles, rubriqueInconnue } = useListeRubrique(c.id);
  const { data, isPending, error } = q;
  const { envois } = useEnvois();
  const demo = useModeDemo();
  const [reduire, setReduire] = useState(() => localStorage.getItem(CLE_REDUIRE) !== 'non');
  const [refus, setRefus] = useState<string[]>([]);
  const [filtre, setFiltre] = useState<Filtre>('tout');

  const nombre = (id: IdCategorie) => {
    const serveur = data?.categories.find((x) => x.id === id)?.fichiers;
    if (!serveur) return undefined;
    const { fichiers, masques } = enAttentePour(envois, id);
    return (
      serveur.filter((m) => !masques.has(m.id) && nature(m) !== 'dessin').length +
      fichiers.filter((e) => nature(e) !== 'dessin').length
    );
  };

  const envoyer = async (fichiers: File[], prise: Prise) => {
    const erreurs: string[] = [];
    for (const f of fichiers) {
      try {
        const pret = await preparer(c, f, prise, reduire);
        const v = validerFichier(c.id, pret.name, pret.size, pret.type, c);
        if (!v.ok) {
          erreurs.push(`${f.name} : ${messageCode(v.erreur)}`);
          continue;
        }
        await ajouterEnvoi(c.id, pret);
      } catch (e) {
        erreurs.push(`${f.name} : ${messageEnvoi(e)}`);
      }
    }
    setRefus(erreurs);
  };

  const filtres = visibles?.filter((m) => garder(m, filtre)) ?? [];

  return (
    <div>
      <TitreEcran sousTitre="Rangés dans Google Drive, à côté des classeurs">Photos et 3D</TitreEcran>
      {/* Une rubrique par dossier de follhome/medias : grille de 2 ou 3 colonnes qui passe à la ligne. */}
      <div
        className={`mb-3 grid gap-1.5 ${rubriques.length === 2 || rubriques.length === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}
        role="tablist"
        aria-label="Rubriques"
      >
        {rubriques.map((x) => {
          const actif = x.id === c.id;
          const n = nombre(x.id);
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={actif}
              onClick={() => setParams({ c: x.id }, { replace: true })}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center rounded-xl px-1 py-1 text-center text-xs leading-tight font-semibold break-words ring-1 ${
                actif
                  ? 'bg-slate-900 text-white ring-slate-900 dark:bg-white dark:text-slate-900 dark:ring-white'
                  : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
              }`}
            >
              <IconeRubrique c={x} className="mb-0.5 shrink-0 text-base" />
              <span className="max-w-full">{x.nom}</span>
              {n !== undefined && <span className="font-normal opacity-75">{n}</span>}
            </button>
          );
        })}
      </div>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">{c.description}</p>

      {rubriqueInconnue && (
        <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {c.genre === 'dossier'
            ? `Le dossier « ${c.dossier} » n’est pas (ou plus) dans follhome/medias de Google Drive, ou le script n’est pas à jour : recréez le dossier, ou recopiez Code.gs et Noyau.gs puis publiez une nouvelle version.`
            : 'Le script Google ne connaît pas encore cette rubrique : recopiez Code.gs et Noyau.gs (version 1.7.0) puis publiez une nouvelle version.'}{' '}
          Les prises de vue restent sur l’appareil en attendant.
        </p>
      )}

      <BoutonsAjout c={c} onFichiers={(f, prise) => void envoyer(f, prise)} />
      {c.genre !== 'modele3d' && (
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
      {refus.map((r) => (
        <p key={r} role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
          {r}
        </p>
      ))}
      <SuiviEnvois cat={c.id} />

      {c.genre === 'visite' && (visibles?.length ?? 0) > 0 && (
        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Filtrer par type">
          {FILTRES.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtre === f.id}
              onClick={() => setFiltre(f.id)}
              className={`min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold ring-1 ${
                filtre === f.id
                  ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-400 dark:text-slate-950'
                  : 'ring-slate-300 dark:ring-slate-700'
              }`}
            >
              {f.nom}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3">
        {!visibles ? (
          isPending && !error ? (
            <Chargement />
          ) : (
            <Erreur message={error?.message ?? ''} />
          )
        ) : filtres.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-800">
            Rien pour l’instant dans « {c.nom} »{filtre !== 'tout' ? ' pour ce type' : ''}.
          </p>
        ) : c.genre === 'visite' ? (
          <ParJour c={c} fichiers={filtres} />
        ) : c.genre === 'photo' || c.genre === 'dossier' ? (
          <Grille c={c} fichiers={filtres} />
        ) : (
          <ul className="space-y-2">
            {filtres.map((m) => (
              <li key={m.id}>
                <Link
                  to={lienFiche(c, m.id)}
                  className="flex min-h-16 items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
                >
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-slate-800 text-white">
                    <IconeCube className="text-2xl" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.nom}</span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      {taille(m.taille)} · {dateMedia(m.modifieLe)}
                      {estLocal(m) ? ' · à envoyer' : ''}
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
// Fiche : photo, panorama, vidéo, mémo vocal ou maquette 3D

function Corbeille({
  c,
  m,
  dessin,
  apres,
  ouvert = false,
  onAnnuler,
}: {
  c: CategorieMedia;
  m: Media;
  dessin?: Media | undefined;
  apres: () => void;
  /** Ouvre directement la confirmation (corbeille d'une vignette). */
  ouvert?: boolean;
  onAnnuler?: () => void;
}) {
  const [confirmer, setConfirmer] = useState(ouvert);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!confirmer) {
    return (
      <button
        type="button"
        onClick={() => setConfirmer(true)}
        className="min-h-11 text-sm font-medium text-red-700 dark:text-red-300"
      >
        {estLocal(m) ? 'Supprimer de l’appareil…' : 'Mettre à la corbeille…'}
      </button>
    );
  }
  return (
    <div className="rounded-xl bg-red-50 p-3 text-sm dark:bg-red-950">
      <p>
        {estLocal(m)
          ? `« ${m.nom} » n’a pas encore été envoyé : il sera supprimé de cet appareil.`
          : `« ${m.nom} » ira dans la corbeille de Google Drive (récupérable 30 jours), dès que le réseau le permet.`}
      </p>
      {erreur && (
        <p role="alert" className="mt-1 font-medium text-red-800 dark:text-red-200">
          {erreur}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setConfirmer(false);
            onAnnuler?.();
          }}
          className="min-h-11 flex-1 rounded-xl ring-1 ring-slate-300 dark:ring-slate-700"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={async () => {
            try {
              await demanderCorbeille(c.id, m);
              if (dessin) await demanderCorbeille(c.id, dessin);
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

/** URL de l'image complète (ou de la vignette si le navigateur ne sait pas l'afficher). */
function useImage(m: Media) {
  const [part, setPart] = useState(0);
  const complet = estAffichable(m);
  const q = useQuery({
    queryKey: ['fichier', m.id, m.modifieLe, complet],
    queryFn: () => (complet ? urlFichier(m, setPart) : urlVignette(m)),
    staleTime: Infinity,
    retry: 1,
  });
  return { q, part };
}

/** Fichier complet (vidéo, son), téléchargé par morceaux puis gardé sur l'appareil. */
function useFichier(m: Media) {
  const [part, setPart] = useState(0);
  const q = useQuery({
    queryKey: ['fichier', m.id, m.modifieLe, true],
    queryFn: () => urlFichier(m, setPart),
    staleTime: Infinity,
    retry: 1,
  });
  return { q, part };
}

function Attente({ m, part, libelle }: { m: Media; part: number; libelle: string }) {
  const n = nature(m);
  return (
    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-xl bg-slate-100 p-6 dark:bg-slate-800">
      {n === 'photo' ? (
        <Vignette m={m} className="max-h-48 w-full rounded-lg opacity-60" />
      ) : (
        <IconeVideo className="animate-pulse text-5xl text-teal-700 dark:text-teal-300" />
      )}
      {part > 0 && part < 1 && (
        <>
          <p className="text-sm">
            {libelle}… {Math.round(part * 100)} %
          </p>
          <div className="w-full max-w-xs">
            <BarreProgression part={part} libelle={libelle} />
          </div>
        </>
      )}
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {taille(m.taille)} · gardé ensuite sur l’appareil
      </p>
    </div>
  );
}

const BOUTON_PLEIN =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-black/55 px-3 text-sm font-medium text-white backdrop-blur focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30';

/**
 * Cadre commun : bouton plein écran paysage, flèches précédent / suivant en plein écran,
 * et (si `glisser`) glissement à gauche ou à droite pour changer de média.
 */
function CadreMedia({
  m,
  rang,
  total,
  aller,
  glisser,
  libelle,
  children,
}: {
  m: Media;
  rang: number;
  total: number;
  aller: (k: number) => void;
  glisser: boolean;
  libelle: string;
  children: (plein: boolean, pivote: boolean) => ReactNode;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const pe = usePleinEcran(cadre, { pivoter: true });
  const debut = useRef<{ x: number; y: number } | null>(null);
  const toucher = glisser
    ? {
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
      }
    : {};
  return (
    <div
      ref={cadre}
      role="group"
      aria-label={`${libelle} : ${m.nom}`}
      className={pe.actif ? `${pe.classes} bg-black` : 'relative'}
      style={pe.style}
      {...toucher}
    >
      {children(pe.actif, pe.pivote)}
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
            aria-label="Média précédent"
          >
            ‹
          </button>
          <button
            type="button"
            className={`${BOUTON_PLEIN} absolute top-1/2 right-2 -translate-y-1/2 text-xl`}
            disabled={rang >= total - 1}
            onClick={() => aller(rang + 1)}
            aria-label="Média suivant"
          >
            ›
          </button>
          <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-lg bg-black/55 px-2 py-1 text-xs text-white tabular-nums">
            {rang + 1} / {total}
            {pe.tourner ? ' · tournez le téléphone' : ''}
          </p>
        </>
      )}
    </div>
  );
}

function Photo({ m, plein }: { m: Media; plein: boolean }) {
  const { q, part } = useImage(m);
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
  return <Attente m={m} part={part} libelle="Téléchargement de la photo" />;
}

/** Panorama : vue immersive (sphère 360° ou panorama de téléphone), on regarde autour du doigt. */
function Panorama({ m, plein, pivote }: { m: Media; plein: boolean; pivote: boolean }) {
  const { q, part } = useImage(m);
  if (q.isError) return <Erreur message={`Panorama indisponible : ${q.error.message}`} />;
  if (!q.data) return <Attente m={m} part={part} libelle="Téléchargement du panorama" />;
  return (
    <Suspense fallback={<Chargement />}>
      <VisionneusePanorama
        source={q.data}
        titre={m.nom}
        plein={plein}
        pivote={pivote}
        cleReglage={`follhome.panorama.${m.id}`}
        {...(m.largeur ? { largeur: m.largeur } : {})}
        {...(m.hauteur ? { hauteur: m.hauteur } : {})}
      />
    </Suspense>
  );
}

function Video({ m, plein }: { m: Media; plein: boolean }) {
  const { q, part } = useFichier(m);
  if (q.isError) return <Erreur message={`Vidéo indisponible : ${q.error.message}`} />;
  if (!q.data) return <Attente m={m} part={part} libelle="Téléchargement de la vidéo" />;
  return (
    <video
      src={q.data}
      controls
      playsInline
      preload="metadata"
      aria-label={m.nom}
      className={plein ? 'h-full w-full object-contain' : 'max-h-[70vh] w-full rounded-xl bg-black'}
    />
  );
}

function Son({ m }: { m: Media }) {
  const { q, part } = useFichier(m);
  if (q.isError) return <Erreur message={`Mémo indisponible : ${q.error.message}`} />;
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl bg-teal-50 p-6 dark:bg-teal-950">
      <IconeMicro className="text-5xl text-teal-800 dark:text-teal-200" />
      {q.data ? (
        <audio src={q.data} controls preload="metadata" aria-label={m.nom} className="w-full" />
      ) : (
        <p className="text-sm">Téléchargement du mémo… {Math.round(part * 100)} %</p>
      )}
    </div>
  );
}

/**
 * PDF : affiché en grand par le lecteur du navigateur, depuis le fichier téléchargé (URL blob),
 * avec un bouton « Ouvrir » (nouvel onglet) pour les téléphones qui n'en montrent qu'un aperçu.
 */
function DocumentPdf({ m }: { m: Media }) {
  const { q, part } = useFichier(m);
  if (q.isError) return <Erreur message={`PDF indisponible : ${q.error.message}`} />;
  if (!q.data) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center gap-3 rounded-2xl bg-slate-100 p-6 dark:bg-slate-800">
        <IconeDocument className="animate-pulse text-5xl text-teal-700 dark:text-teal-300" />
        <p className="text-sm">Téléchargement du PDF… {Math.round(part * 100)} %</p>
        <div className="w-full max-w-xs">
          <BarreProgression part={part} libelle="Téléchargement du PDF" />
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {taille(m.taille)} · gardé ensuite sur l’appareil
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <object
        data={q.data}
        type="application/pdf"
        aria-label={m.nom}
        className="h-[70vh] w-full rounded-xl bg-white ring-1 ring-slate-200 dark:ring-slate-800"
      >
        <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm">
          <IconeDocument className="text-5xl text-teal-700 dark:text-teal-300" />
          Ce navigateur n’affiche pas le PDF ici : utilisez « Ouvrir ».
        </div>
      </object>
      <a
        href={q.data}
        target="_blank"
        rel="noopener"
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white dark:bg-teal-400 dark:text-slate-950"
      >
        <IconeDocument className="text-lg" />
        Ouvrir
      </a>
    </div>
  );
}

/** Document bureautique (Word, Excel, texte…) : téléchargé, puis ouvert par le téléphone. */
function DocumentAutre({ m }: { m: Media }) {
  const { q, part } = useFichier(m);
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-slate-100 p-6 text-center dark:bg-slate-800">
      <IconeDocument className="text-5xl text-teal-700 dark:text-teal-300" />
      <p className="font-semibold break-words">{m.nom}</p>
      {q.isError ? (
        <Erreur message={`Document indisponible : ${q.error.message}`} />
      ) : !q.data ? (
        <div className="w-full max-w-xs space-y-2">
          <p className="text-sm">Téléchargement… {Math.round(part * 100)} %</p>
          <BarreProgression part={part} libelle="Téléchargement du document" />
        </div>
      ) : (
        <a
          href={q.data}
          download={m.nom}
          className="flex min-h-11 w-full max-w-xs items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white dark:bg-teal-400 dark:text-slate-950"
        >
          <IconeDocument className="text-lg" />
          Ouvrir le document
        </a>
      )}
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {taille(m.taille)} · gardé ensuite sur l’appareil
      </p>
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
      <Visionneuse3D source={q.data} titre={m.nom} cle={m.id} />
    </Suspense>
  );
}

export function FicheMedia() {
  const { categorie: idCat, id } = useParams();
  const naviguer = useNavigate();
  const { trouver } = useRubriques();
  const c = trouver(idCat);
  const { q, visibles, dessins } = useListeRubrique(c?.id ?? 'visite');
  const liste = visibles ?? [];
  const i = liste.findIndex((x) => x.id === id);
  const m = liste[i];
  if (!c) return <Erreur message="Rubrique inconnue." />;
  if (!visibles)
    return q.isPending && !q.error ? <Chargement /> : <Erreur message={q.error?.message ?? ''} />;
  const tache = lireIdTache(c.id);
  const retour = tache ? cheminPoste(tache, tache.maison) : `/medias?c=${encodeURIComponent(c.id)}`;
  if (!m) {
    // Envoi abouti pendant qu'on regardait le média local : on suit celui de Drive.
    const remplacant = id ? remplacantDe(id) : undefined;
    if (remplacant && liste.some((x) => x.id === remplacant))
      return <Navigate replace to={lienFiche(c, remplacant)} />;
    if (remplacant) return <Chargement />;
    return <Erreur message="Ce fichier n’existe plus dans Google Drive." />;
  }
  const aller = (k: number) => {
    const cible = liste[k];
    if (cible) naviguer(lienFiche(c, cible.id), { replace: true });
  };
  const n = nature(m);
  const dessin = dessins.find((d) => d.nom === nomDessin(m.nom));
  const cadre = (
    libelle: string,
    glisser: boolean,
    rendu: (plein: boolean, pivote: boolean) => ReactNode,
  ) => (
    <CadreMedia m={m} rang={i} total={liste.length} aller={aller} glisser={glisser} libelle={libelle}>
      {rendu}
    </CadreMedia>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Link
          to={retour}
          className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
        >
          ‹ {tache ? tache.poste : c.nom}
        </Link>
        <span className="text-sm text-slate-600 tabular-nums dark:text-slate-400">
          {i + 1} / {liste.length}
        </span>
      </div>
      {n === 'modele3d' ? (
        <Maquette m={m} />
      ) : n === 'audio' ? (
        <Son m={m} />
      ) : n === 'pdf' ? (
        <DocumentPdf m={m} />
      ) : n === 'autre' ? (
        <DocumentAutre m={m} />
      ) : n === 'video' ? (
        cadre('Vidéo', false, (plein) => <Video m={m} plein={plein} />)
      ) : estPanorama(m) ? (
        cadre('Panorama', false, (plein, pivote) => <Panorama m={m} plein={plein} pivote={pivote} />)
      ) : (
        cadre('Photo', true, (plein) => <Photo m={m} plein={plein} />)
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
          {m.duree ? ` · ${duree(m.duree)}` : ''}
        </p>
        {estLocal(m) && (
          <p className="mt-1 font-medium text-sky-800 dark:text-sky-300">
            Pas encore envoyé : gardé sur cet appareil, il partira dès que le réseau le permet.
          </p>
        )}
        {n === 'photo' && (
          <div className="mt-3 space-y-1">
            <BoutonDessiner c={c} m={m} dessin={dessin} liste={liste} />
          </div>
        )}
        <div className="mt-2">
          <Corbeille c={c} m={m} dessin={dessin} apres={() => naviguer(retour, { replace: true })} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pièces jointes d'une tâche de travaux (carte de la fiche d'une tâche)

export function PiecesTache({ cat }: { cat: IdCategorie }) {
  const c = categorieTache(cat);
  const { q, visibles, dessins, rubriqueInconnue } = useListeRubrique(cat);
  const [refus, setRefus] = useState<string[]>([]);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const carte = useRef<HTMLElement>(null);
  const location = useLocation();
  const defiler = (location.state as { defiler?: string } | null)?.defiler === VERS_PIECES.defiler;
  useEffect(() => {
    // Arrivée depuis le bandeau des envois : on descend jusqu'aux pièces jointes.
    if (defiler) carte.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [defiler, location.key]);
  if (!c) return null;
  const reduire = localStorage.getItem(CLE_REDUIRE) !== 'non';

  const envoyer = async (fichiers: File[], prise: Prise) => {
    const erreurs: string[] = [];
    for (const f of fichiers) {
      try {
        const pret = await preparer(c, f, prise, reduire);
        const v = validerFichier(c.id, pret.name, pret.size, pret.type, c);
        if (!v.ok) {
          erreurs.push(`${f.name} : ${messageCode(v.erreur)}`);
          continue;
        }
        await ajouterEnvoi(c.id, pret);
      } catch (e) {
        erreurs.push(`${f.name} : ${messageEnvoi(e)}`);
      }
    }
    setRefus(erreurs);
  };

  return (
    <section
      ref={carte}
      aria-label="Photos, vidéos et documents"
      className="scroll-mt-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
    >
      <h2 className="mb-1 font-semibold">Photos, vidéos et documents</h2>
      <p className="mb-3 text-xs text-slate-600 dark:text-slate-400">
        Rangés dans Google Drive, dans le dossier de cette tâche.
      </p>
      <BoutonsAjout c={c} onFichiers={(f, prise) => void envoyer(f, prise)} />
      {refus.map((r) => (
        <p key={r} role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
          {r}
        </p>
      ))}
      <SuiviEnvois cat={c.id} />
      <div className="mt-3">
        {!visibles ? (
          q.isPending && !q.error ? (
            <Chargement />
          ) : (
            <p className="text-sm text-amber-900 dark:text-amber-100">
              {rubriqueInconnue || q.error
                ? `Pièces indisponibles : ${q.error?.message ?? ''} Si le message parle de version, recopiez Code.gs et Noyau.gs (1.10.0) puis redéployez.`
                : ''}
            </p>
          )
        ) : visibles.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">Aucune pièce jointe pour l’instant.</p>
        ) : (
          <>
            <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4">
              {visibles.map((m) => (
                <li key={m.id} className="relative">
                  <Link
                    to={lienFiche(c, m.id)}
                    className="block overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-teal-600"
                    aria-label={m.nom}
                  >
                    <Vignette m={m} className="aspect-square w-full" />
                  </Link>
                  <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-400">{m.nom}</p>
                  <button
                    type="button"
                    onClick={() => setASupprimer(m.id)}
                    aria-label={`Supprimer « ${m.nom} »`}
                    className="absolute top-0 right-0 flex size-10 items-start justify-end p-1"
                  >
                    <span className="flex size-7 items-center justify-center rounded-full bg-black/65 text-sm text-white">
                      🗑
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {(() => {
              const m = visibles.find((x) => x.id === aSupprimer);
              if (!m) return null;
              return (
                <div className="mt-3">
                  <Corbeille
                    key={m.id}
                    c={c}
                    m={m}
                    dessin={dessins.find((d) => d.nom === nomDessin(m.nom))}
                    ouvert
                    onAnnuler={() => setASupprimer(null)}
                    apres={() => setASupprimer(null)}
                  />
                </div>
              );
            })()}
          </>
        )}
      </div>
    </section>
  );
}
