// Changement de statut en un geste : sélecteur segmenté, et case à cocher « Fait ».
import { STATUTS, type Statut } from '../noyau/cellules.ts';
import { IconeCoche } from './Icones.tsx';

const STYLE_STATUT: Record<Statut, string> = {
  'À faire': 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'En cours': 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  Fait: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  'Sans objet': 'bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400',
};

export function PastilleStatut({ statut, brut }: { statut: Statut | null; brut: string | null }) {
  if (!statut) {
    return brut ? (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
        {brut} (statut inconnu)
      </span>
    ) : null;
  }
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLE_STATUT[statut]}`}>{statut}</span>
  );
}

export function SelecteurStatut({
  statut,
  onChange,
  libelle = 'Statut',
}: {
  statut: Statut | null;
  onChange: (s: Statut) => void;
  libelle?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{libelle}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STATUTS.map((s) => {
          const actif = s === statut;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={actif}
              onClick={() => !actif && onChange(s)}
              className={`min-h-11 rounded-xl px-3 text-sm font-medium ring-1 ${
                actif
                  ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-400 dark:text-slate-950 dark:ring-teal-400'
                  : 'bg-white text-slate-800 ring-slate-300 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700'
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Case ronde : coche « Fait », décoche vers « À faire ». */
export function CaseFait({
  statut,
  libelle,
  onChange,
}: {
  statut: Statut | null;
  libelle: string;
  onChange: (s: Statut) => void;
}) {
  const fait = statut === 'Fait';
  const sansObjet = statut === 'Sans objet';
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={fait}
      aria-label={`${libelle} : ${fait ? 'fait, toucher pour remettre à faire' : 'marquer comme fait'}`}
      disabled={sansObjet}
      onClick={() => onChange(fait ? 'À faire' : 'Fait')}
      className="flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
    >
      <span
        className={`flex size-7 items-center justify-center rounded-full ring-2 ${
          fait
            ? 'bg-emerald-600 text-white ring-emerald-600'
            : 'text-transparent ring-slate-400 dark:ring-slate-500'
        }`}
      >
        <IconeCoche className="size-5" />
      </span>
    </button>
  );
}
