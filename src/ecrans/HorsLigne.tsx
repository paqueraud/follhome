// Hors connexion : état de l'appareil (application gardée, données, médias, envois en attente)
// et bouton « Tout télécharger » pour travailler sans réseau (visite, chantier, cave…).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BarreProgression, Carte, TitreEcran } from '../composants/Base.tsx';
import { date } from '../composants/format.ts';
import { useModele } from '../data/donnees.ts';
import { useEtatEcritures } from '../data/ecritures.ts';
import { useEnvois } from '../data/envois.ts';
import {
  demanderStockagePersistant,
  espaceStockage,
  etatMedias,
  Interruption,
  toutTelecharger,
  type Bilan,
  type Progression,
} from '../data/horsLigne.ts';
import { rubriquesDe, useMedias, viderCacheMedias } from '../data/medias.ts';
import { mettreAJour, useEtatApplication } from '../data/miseAJour.ts';
import { type IdCategorie } from '../noyau/medias.ts';

const CLE_RUBRIQUES = 'follhome.hors-ligne.rubriques';

function taille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(0, Math.round(octets / 1024))} Ko`;
  if (octets < 1024 * 1024 * 1024)
    return `${(octets / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Mo`;
  return `${(octets / 1024 ** 3).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go`;
}

function useEnLigne(): boolean {
  return useSyncExternalStore(
    (f) => {
      window.addEventListener('online', f);
      window.addEventListener('offline', f);
      return () => {
        window.removeEventListener('online', f);
        window.removeEventListener('offline', f);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/**
 * Choix gardé : rubriques cochées et rubriques décochées. Une rubrique jamais vue (dossier
 * ajouté dans Drive depuis) est cochée par défaut. Ancien format : liste des cochées seules.
 */
interface ChoixRubriques {
  cochees: IdCategorie[];
  decochees: IdCategorie[];
}

function choixGarde(): ChoixRubriques | null {
  try {
    const l = JSON.parse(localStorage.getItem(CLE_RUBRIQUES) ?? 'null') as unknown;
    const chaines = (x: unknown) =>
      Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : [];
    if (Array.isArray(l)) {
      // Ancien format (quatre rubriques connues) : les connues non cochées étaient décochées.
      const cochees = chaines(l);
      return {
        cochees,
        decochees: ['visite', 'photos-avant', 'photos-travaux', '3d'].filter((x) => !cochees.includes(x)),
      };
    }
    if (l && typeof l === 'object') {
      const o = l as Record<string, unknown>;
      return { cochees: chaines(o.cochees), decochees: chaines(o.decochees) };
    }
  } catch {
    // valeur abîmée
  }
  return null;
}

/** Rubriques cochées parmi celles de la liste. */
function rubriquesCochees(ids: readonly IdCategorie[], choix: ChoixRubriques | null): IdCategorie[] {
  return ids.filter((id) => !choix || !choix.decochees.includes(id));
}

export default function HorsLigne() {
  const client = useQueryClient();
  const enLigne = useEnLigne();
  const appli = useEtatApplication();
  const { data: modele } = useModele();
  const { file } = useEtatEcritures();
  const { envois } = useEnvois();
  const { data: liste } = useMedias();
  const toutes = rubriquesDe(liste);
  const [choix, setChoix] = useState<ChoixRubriques | null>(choixGarde);
  const rubriques = rubriquesCochees(
    toutes.map((c) => c.id),
    choix,
  );
  const [progression, setProgression] = useState<Progression | null>(null);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const arret = useRef<AbortController | null>(null);

  const etat = useQuery({
    queryKey: ['hors-ligne', liste, progression === null],
    queryFn: async () => ({ medias: liste ? await etatMedias(liste) : {}, espace: await espaceStockage() }),
    enabled: !!liste,
  });

  // On arrête le téléchargement en quittant l'écran.
  useEffect(() => () => arret.current?.abort(), []);

  const choisir = (id: IdCategorie, oui: boolean) => {
    const avant = choix ?? { cochees: [], decochees: [] };
    const c: ChoixRubriques = {
      cochees: [...avant.cochees.filter((x) => x !== id), ...(oui ? [id] : [])],
      decochees: [...avant.decochees.filter((x) => x !== id), ...(oui ? [] : [id])],
    };
    setChoix(c);
    localStorage.setItem(CLE_RUBRIQUES, JSON.stringify(c));
  };

  const lancer = async () => {
    setBilan(null);
    setMessage(null);
    const a = new AbortController();
    arret.current = a;
    await demanderStockagePersistant();
    try {
      setBilan(await toutTelecharger(client, rubriques, setProgression, a.signal));
    } catch (e) {
      setMessage(
        e instanceof Interruption ? 'Téléchargement arrêté.' : e instanceof Error ? e.message : String(e),
      );
    } finally {
      arret.current = null;
      setProgression(null);
    }
  };

  const manquant = rubriques.reduce((s, id) => s + (etat.data?.medias[id]?.manquants ?? 0), 0);
  const attente = file.length + envois.length;
  const bouton =
    'min-h-12 w-full rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-teal-400 dark:text-slate-950';

  return (
    <div className="space-y-4">
      <TitreEcran sousTitre="Tout garder sur cet appareil pour travailler sans réseau">
        Hors connexion
      </TitreEcran>

      <Carte titre="Cet appareil">
        <ul className="space-y-1.5 text-sm">
          <li>
            Réseau : <strong>{enLigne ? 'connecté' : 'hors connexion'}</strong>
          </li>
          <li>
            Application :{' '}
            <strong>
              {appli.prete
                ? 'gardée sur l’appareil, s’ouvre sans réseau'
                : appli.indisponible
                  ? 'ce navigateur ne permet pas l’ouverture sans réseau'
                  : 'pas encore gardée (rouvrez-la une fois avec du réseau)'}
            </strong>
          </li>
          <li>
            Données des classeurs :{' '}
            <strong>
              {modele
                ? `lues le ${date(modele.luLe.slice(0, 10))} à ${modele.luLe.slice(11, 16)}`
                : 'jamais lues'}
            </strong>
          </li>
          <li>
            En attente d’envoi :{' '}
            <strong>
              {attente === 0
                ? 'rien'
                : `${file.length} modification${file.length > 1 ? 's' : ''}, ${envois.length} média${envois.length > 1 ? 's' : ''}`}
            </strong>{' '}
            {attente > 0 && (
              <span className="text-slate-600 dark:text-slate-400">(partiront au retour du réseau)</span>
            )}
          </li>
          {etat.data?.espace && (
            <li>
              Espace utilisé : <strong>{taille(etat.data.espace.utilise)}</strong>
              {etat.data.espace.quota > 0 && ` sur ${taille(etat.data.espace.quota)} disponibles`}
              {etat.data.espace.persistant ? ' · protégé contre l’effacement automatique' : ''}
            </li>
          )}
        </ul>
        {appli.miseAJour && (
          <button type="button" onClick={() => void mettreAJour()} className={`${bouton} mt-3`}>
            Installer la nouvelle version
          </button>
        )}
      </Carte>

      <Carte titre="Tout télécharger">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Relit les classeurs et les questions, puis garde sur l’appareil les médias des rubriques cochées. À
          faire en Wi-Fi avant une visite.
        </p>
        <fieldset className="mt-3 space-y-1" disabled={progression !== null}>
          <legend className="sr-only">Rubriques à garder</legend>
          {toutes.map((c) => {
            const e = etat.data?.medias[c.id];
            return (
              <label key={c.id} className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-5 accent-teal-700"
                  checked={rubriques.includes(c.id)}
                  onChange={(ev) => choisir(c.id, ev.target.checked)}
                />
                <span className="flex-1">
                  {c.nom}
                  {e && (
                    <span className="block text-xs text-slate-600 dark:text-slate-400">
                      {e.presents} / {e.total} sur l’appareil · {taille(e.octets)}
                      {e.manquants > 0 ? ` · ${taille(e.manquants)} à télécharger` : ''}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>

        {progression ? (
          <div className="mt-3 space-y-2" role="status" aria-live="polite">
            <p className="truncate text-sm">{progression.etape}</p>
            <BarreProgression part={progression.part} libelle="Téléchargement pour le hors connexion" />
            <button
              type="button"
              onClick={() => arret.current?.abort()}
              className="min-h-11 w-full rounded-xl text-sm font-medium ring-1 ring-slate-300 dark:ring-slate-700"
            >
              Arrêter
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={`${bouton} mt-3`}
            disabled={!enLigne}
            onClick={() => void lancer()}
          >
            Tout télécharger{manquant > 0 ? ` (${taille(manquant)})` : ''}
          </button>
        )}
        {!enLigne && !progression && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Il faut du réseau pour télécharger.
          </p>
        )}
        {bilan && (
          <div role="status" className="mt-3 rounded-xl bg-teal-50 p-3 text-sm dark:bg-teal-950">
            <p className="font-medium">
              Prêt pour le hors connexion : {bilan.fichiers} fichier{bilan.fichiers > 1 ? 's' : ''} sur
              l’appareil.
            </p>
            {bilan.erreurs.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-red-700 dark:text-red-300">
                {bilan.erreurs.slice(0, 5).map((e) => (
                  <li key={e}>{e}</li>
                ))}
                {bilan.erreurs.length > 5 && <li>… et {bilan.erreurs.length - 5} autres</li>}
              </ul>
            )}
          </div>
        )}
        {message && (
          <p role="status" className="mt-2 text-sm">
            {message}
          </p>
        )}
      </Carte>

      <Carte titre="Libérer de la place">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Efface les médias téléchargés de cet appareil (ils restent dans Google Drive). Les fichiers en
          attente d’envoi et vos modifications ne sont pas touchés.
        </p>
        <button
          type="button"
          disabled={progression !== null}
          onClick={async () => {
            await viderCacheMedias();
            client.removeQueries({ queryKey: ['fichier'] });
            client.removeQueries({ queryKey: ['vignette'] });
            client.removeQueries({ queryKey: ['blob3d'] });
            setBilan(null);
            setMessage('Médias effacés de l’appareil.');
            void etat.refetch();
          }}
          className="mt-3 min-h-11 w-full rounded-xl text-sm font-medium text-red-700 ring-1 ring-red-300 dark:text-red-300 dark:ring-red-800"
        >
          Effacer les médias téléchargés
        </button>
      </Carte>
    </div>
  );
}
