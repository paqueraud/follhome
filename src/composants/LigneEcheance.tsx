// Une échéance dans une liste : barre de couleur, icône, libellé, date et écart en clair.
import { Link } from 'react-router-dom';
import type { Echeance } from '../noyau/urgences.ts';
import { IconeAlerte, IconeCalendrier, IconeHorloge, IconePoint } from './Icones.tsx';
import { date, dateCourte, ecartEnClair } from './format.ts';
import { LIBELLE_TYPE, STYLE_NIVEAU } from './niveaux.ts';
import type { Niveau } from '../noyau/urgences.ts';
import { Pastille, Repliable } from './Base.tsx';

function IconeNiveau({ niveau }: { niveau: Niveau }) {
  if (niveau === 'retard') return <IconeAlerte />;
  if (niveau === 'critique' || niveau === 'proche') return <IconeHorloge />;
  if (niveau === 'avenir') return <IconeCalendrier />;
  return <IconePoint />;
}

function lienEcheance(e: Echeance): string {
  if (e.type === 'jalon') return `/jalons/${encodeURIComponent(e.n)}`;
  if (e.type === 'demarche') return `/a-faire/${encodeURIComponent(e.n)}`;
  return '/vigilance';
}

export function LigneEcheance({ e, detail = false }: { e: Echeance; detail?: boolean }) {
  const style = STYLE_NIVEAU[e.niveau];
  return (
    <li className="relative flex gap-3 overflow-hidden rounded-xl bg-white py-3 pr-3 pl-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${style.barre}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pastille className={style.pastille}>
            <IconeNiveau niveau={e.niveau} />
            {ecartEnClair(e.ecart)}
          </Pastille>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {LIBELLE_TYPE[e.type]} · {e.qui ?? 'non attribué'}
          </span>
        </div>
        <Link
          to={lienEcheance(e)}
          className="mt-1 block leading-snug font-medium underline-offset-2 hover:underline"
        >
          {e.libelle}
        </Link>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          {date(e.date)}
          {e.statut === 'En cours' && ' · en cours'}
        </p>
        {e.decalage && (
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
            Tombe un {e.decalage.match(/^(samedi|dimanche)$/) ? e.decalage : `jour férié (${e.decalage})`} : à
            faire au plus tard le {dateCourte(e.dateAction)}.
          </p>
        )}
        {e.avertissement && (
          <p className="mt-1 flex items-start gap-1.5 text-sm text-orange-900 dark:text-orange-200">
            <IconeAlerte className="mt-0.5 shrink-0" />
            <span>{e.avertissement}</span>
          </p>
        )}
        {detail && e.commentFaire && (
          <div className="mt-2">
            <Repliable resume={e.type === 'vigilance' ? 'Parade' : 'Comment faire'}>
              {e.commentFaire}
            </Repliable>
          </div>
        )}
      </div>
    </li>
  );
}
