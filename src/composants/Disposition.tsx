// Disposition générale : barre d'onglets en bas sur téléphone, menu latéral sur PC.
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useModele, useModeDemo } from '../data/donnees.ts';
import { date } from './format.ts';
import { effacerMessage, useEcrire, useEtatEcritures } from '../data/ecritures.ts';
import { mettreAJour, useEtatApplication } from '../data/miseAJour.ts';
import { useEnvoisMedias } from '../data/envois.ts';
import { cheminEnvoi, VERS_PIECES } from './cheminsEnvois.ts';
import { NAV_PRINCIPALE, NAV_SECONDAIRE } from './navigation.ts';

function BandeauDemo() {
  return (
    <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-950 dark:bg-amber-900 dark:text-amber-50">
      Mode démonstration : données fictives
    </div>
  );
}

/** Bandeau d'état : actualisation impossible, données gardées affichées avec leur date. */
function BandeauEtat() {
  const { data, error, isFetching } = useModele();
  if (!error || !data) return null;
  const hors = typeof navigator !== 'undefined' && !navigator.onLine;
  return (
    <div role="status" className="bg-slate-800 px-4 py-1.5 text-center text-xs font-medium text-white">
      {hors ? 'Hors connexion' : 'Actualisation impossible'} : données du {date(data.luLe.slice(0, 10))} à{' '}
      {data.luLe.slice(11, 16)}
      {isFetching ? ' (nouvel essai…)' : ''}
    </div>
  );
}

/** Nouvelle version de l'application publiée : proposée, jamais imposée. */
function BandeauMiseAJour() {
  const { miseAJour } = useEtatApplication();
  if (!miseAJour) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2 bg-teal-800 px-4 py-1 text-xs font-medium text-white"
    >
      <span className="flex-1">Nouvelle version de l’application disponible.</span>
      <button type="button" onClick={() => void mettreAJour()} className="min-h-11 px-2 underline">
        Mettre à jour
      </button>
    </div>
  );
}

/**
 * Photos, vidéos et suppressions en attente du réseau. Le bandeau mène à la page où se règle
 * l'envoi : celui en échec d'abord (Réessayer ou Abandonner), sinon le premier de la file.
 */
function BandeauEnvoisMedias() {
  const { envois, attente, enCours } = useEnvoisMedias();
  if (attente === 0) return null;
  const echecs = envois.filter((e) => e.erreur);
  const cible = echecs[0] ?? envois[0]!;
  const n = echecs.length;
  return (
    <div role="status">
      <Link
        to={cheminEnvoi(cible.categorie)}
        state={VERS_PIECES}
        className={`flex min-h-9 items-center justify-center gap-1 px-4 py-1.5 text-center text-xs font-medium text-white underline-offset-2 hover:underline ${
          n > 0 ? 'bg-red-700' : 'bg-sky-800'
        }`}
      >
        <span>
          {n > 0
            ? `${n === 1 ? '1 envoi de média en échec' : `${n} envois de médias en échec`} : toucher pour le régler`
            : `${attente === 1 ? '1 média' : `${attente} médias`} ${enCours ? 'en cours d’envoi…' : 'en attente du réseau'}`}
        </span>
        <span aria-hidden="true">›</span>
      </Link>
    </div>
  );
}

/** Modifications en attente d'envoi, et refus du script. */
function BandeauEcritures() {
  useEcrire(); // relance l'envoi au démarrage et au retour du réseau
  const { file, messages, envoiEnCours } = useEtatEcritures();
  return (
    <>
      {file.length > 0 && (
        <div role="status" className="bg-sky-800 px-4 py-1.5 text-center text-xs font-medium text-white">
          {file.length === 1 ? '1 modification' : `${file.length} modifications`}{' '}
          {envoiEnCours ? 'en cours d’envoi…' : 'en attente du réseau'}
        </div>
      )}
      {messages.map((m, i) => (
        <div
          key={`${i}-${m}`}
          role="alert"
          className="flex items-center gap-2 bg-red-700 px-4 py-1 text-xs font-medium text-white"
        >
          <span className="flex-1">{m}</span>
          <button type="button" onClick={() => effacerMessage(i)} className="min-h-11 px-2 underline">
            OK
          </button>
        </div>
      ))}
    </>
  );
}

export function Disposition({ children }: { children: ReactNode }) {
  const demo = useModeDemo();
  const menuLateral = [...NAV_PRINCIPALE.filter((e) => e.chemin !== '/plus'), ...NAV_SECONDAIRE];
  return (
    <div className="min-h-dvh md:flex">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-white focus:p-2"
      >
        Aller au contenu
      </a>

      {/* Menu latéral (PC) */}
      <nav
        aria-label="Navigation principale"
        className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-r border-slate-200 bg-white p-3 md:flex dark:border-slate-800 dark:bg-slate-900"
      >
        <p className="px-3 py-4 text-lg font-bold text-teal-800 dark:text-teal-300">FollHome</p>
        {menuLateral.map(({ chemin, libelle, Icone }) => (
          <NavLink
            key={chemin}
            to={chemin}
            end={chemin === '/'}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium ${
                isActive
                  ? 'bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-100'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`
            }
          >
            <Icone />
            {libelle}
          </NavLink>
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-20 pt-[env(safe-area-inset-top)]">
          {demo && <BandeauDemo />}
          <BandeauEtat />
          <BandeauEcritures />
          <BandeauEnvoisMedias />
          <BandeauMiseAJour />
        </div>
        <main id="contenu" className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-28 md:pb-10">
          {children}
        </main>
      </div>

      {/* Barre d'onglets (téléphone) */}
      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        <ul className="grid grid-cols-5">
          {NAV_PRINCIPALE.map(({ chemin, libelle, Icone }) => (
            <li key={chemin}>
              <NavLink
                to={chemin}
                end={chemin === '/'}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                    isActive ? 'text-teal-700 dark:text-teal-300' : 'text-slate-600 dark:text-slate-400'
                  }`
                }
              >
                <Icone className="text-xl" />
                {libelle}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
