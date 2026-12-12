// Petit libellé d'échéance pour les listes : « 12/03/2027 · dans 5 jours », avec la couleur du niveau.
import { aujourdhuiParis } from '../data/temps.ts';
import { estOuvert, type Statut } from '../noyau/cellules.ts';
import { dernierJourOuvre, ecartJours, raisonNonOuvre } from '../noyau/dates.ts';
import { niveauPourEcart } from '../noyau/urgences.ts';
import { date, dateCourte, ecartEnClair } from './format.ts';
import { STYLE_NIVEAU } from './niveaux.ts';

export function TexteEcheance({ iso, statut }: { iso: string | null; statut: Statut | null }) {
  if (!iso) return <span className="text-sm text-slate-600 dark:text-slate-400">Sans date</span>;
  if (!estOuvert(statut))
    return <span className="text-sm text-slate-600 dark:text-slate-400">{date(iso)}</span>;
  const action = dernierJourOuvre(iso);
  const ecart = ecartJours(aujourdhuiParis(), action);
  const style = STYLE_NIVEAU[niveauPourEcart(ecart)];
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-sm">
      <span>{date(iso)}</span>
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style.pastille}`}>
        {ecartEnClair(ecart)}
      </span>
    </span>
  );
}

export function NoteJourOuvre({ iso }: { iso: string | null }) {
  if (!iso) return null;
  const raison = raisonNonOuvre(iso);
  if (!raison) return null;
  return (
    <p className="text-sm text-slate-700 dark:text-slate-300">
      Tombe un jour non ouvré ({raison}) : à faire au plus tard le {dateCourte(dernierJourOuvre(iso))}.
    </p>
  );
}
