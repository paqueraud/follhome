// Frise verticale chronologique : jalons, démarches et points de vigilance,
// avec filtres par type, par responsable et par statut, et un repère « aujourd'hui ».
import { useMemo, useState } from 'react';
import { Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { LigneEcheance } from '../composants/LigneEcheance.tsx';
import { moisAnnee } from '../composants/format.ts';
import { LIBELLE_TYPE, LIBELLE_TYPE_PLURIEL } from '../composants/niveaux.ts';
import { useModele } from '../data/donnees.ts';
import { aujourdhuiParis } from '../data/temps.ts';
import { estOuvert } from '../noyau/cellules.ts';
import { normaliser } from '../noyau/libelles.ts';
import {
  calculerEcheance,
  comparerEcheances,
  elementsSuivis,
  type Echeance,
  type ElementSuivi,
  type TypeElement,
} from '../noyau/urgences.ts';

type FiltreStatut = 'ouverts' | 'tous' | 'fermes';
const TYPES: TypeElement[] = ['jalon', 'demarche', 'vigilance'];

function Puce({
  actif,
  onClick,
  children,
}: {
  actif: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={`min-h-11 rounded-full px-4 text-sm font-medium ring-1 ${
        actif
          ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-400 dark:text-slate-950 dark:ring-teal-400'
          : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
      }`}
    >
      {children}
    </button>
  );
}

function RepereAujourdhui() {
  return (
    <li aria-label="Aujourd’hui" className="flex items-center gap-2 py-1">
      <span className="h-0.5 flex-1 bg-teal-600 dark:bg-teal-400" />
      <span className="rounded-full bg-teal-700 px-3 py-1 text-xs font-semibold text-white dark:bg-teal-400 dark:text-slate-950">
        Aujourd’hui
      </span>
      <span className="h-0.5 flex-1 bg-teal-600 dark:bg-teal-400" />
    </li>
  );
}

/** Personnes citées dans une valeur libre : « Vous, notaire » donne « Vous » et « notaire ». */
function personnes(qui: string | null): string[] {
  if (!qui) return [];
  return qui
    .split(/,| et /)
    .map((p) => p.trim())
    .filter(Boolean);
}

export default function Echeances() {
  const { data: m, isPending, error } = useModele();
  const aujourdhui = aujourdhuiParis();
  const [types, setTypes] = useState<Set<TypeElement>>(new Set(TYPES));
  const [statut, setStatut] = useState<FiltreStatut>('ouverts');
  const [qui, setQui] = useState('');

  const elements = useMemo(() => (m ? elementsSuivis(m) : []), [m]);
  const responsables = useMemo(() => {
    const vus = new Map<string, string>();
    for (const e of elements)
      for (const p of personnes(e.qui)) vus.set(normaliser(p), vus.get(normaliser(p)) ?? p);
    return [...vus.values()].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [elements]);

  // Les données gardées restent affichées même si l'actualisation échoue (hors connexion).
  if (!m)
    return isPending && !error ? (
      <Chargement />
    ) : (
      <Erreur message={`Lecture impossible : ${error?.message ?? ''}`} />
    );

  const garde = (e: ElementSuivi) =>
    types.has(e.type) &&
    (statut === 'tous' || (statut === 'ouverts' ? estOuvert(e.statut) : !estOuvert(e.statut))) &&
    (!qui || personnes(e.qui).some((p) => normaliser(p) === normaliser(qui)));

  const filtres = elements.filter(garde);
  const dates = filtres
    .map((e) => calculerEcheance(e, aujourdhui))
    .filter((e): e is Echeance => e !== null)
    .sort(comparerEcheances);
  const sansDate = filtres.filter((e) => !e.date);

  // Regroupement par mois, avec le repère « aujourd'hui » inséré à sa place.
  const groupes = new Map<string, Echeance[]>();
  for (const e of dates) {
    const mois = e.dateAction.slice(0, 7);
    groupes.set(mois, [...(groupes.get(mois) ?? []), e]);
  }
  const moisAujourdhui = aujourdhui.slice(0, 7);
  if (!groupes.has(moisAujourdhui)) groupes.set(moisAujourdhui, []);
  const moisTries = [...groupes.keys()].sort();

  const basculerType = (t: TypeElement) =>
    setTypes((avant) => {
      const s = new Set(avant);
      if (s.has(t)) s.delete(t);
      else s.add(t);
      return s.size === 0 ? new Set(TYPES) : s;
    });

  return (
    <div>
      <TitreEcran sousTitre={`${dates.length + sansDate.length} éléments affichés`}>Échéances</TitreEcran>

      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Types">
          {TYPES.map((t) => (
            <Puce key={t} actif={types.has(t)} onClick={() => basculerType(t)}>
              {LIBELLE_TYPE_PLURIEL[t]}
            </Puce>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Statut">
          {(
            [
              ['ouverts', 'À faire et en cours'],
              ['fermes', 'Faits'],
              ['tous', 'Tous'],
            ] as const
          ).map(([v, libelle]) => (
            <Puce key={v} actif={statut === v} onClick={() => setStatut(v)}>
              {libelle}
            </Puce>
          ))}
        </div>
        <label className="block">
          <span className="text-sm font-medium">Responsable</span>
          <select
            value={qui}
            onChange={(ev) => setQui(ev.target.value)}
            className="mt-1 block min-h-11 w-full rounded-xl bg-white px-3 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
          >
            <option value="">Tout le monde</option>
            {responsables.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ol className="space-y-5">
        {moisTries.map((mois) => {
          const liste = groupes.get(mois) ?? [];
          const avant = liste.filter((e) => e.dateAction < aujourdhui);
          const apres = liste.filter((e) => e.dateAction >= aujourdhui);
          return (
            <li key={mois}>
              <h2 className="sticky top-8 z-10 mb-2 bg-slate-50/95 py-1 text-sm font-semibold tracking-wide text-slate-600 uppercase backdrop-blur dark:bg-slate-950/95 dark:text-slate-400">
                {moisAnnee(mois)}
              </h2>
              <ul className="space-y-2">
                {avant.map((e) => (
                  <LigneEcheance key={`${e.type}-${e.n}`} e={e} detail />
                ))}
                {mois === moisAujourdhui && <RepereAujourdhui />}
                {apres.map((e) => (
                  <LigneEcheance key={`${e.type}-${e.n}`} e={e} detail />
                ))}
              </ul>
            </li>
          );
        })}
      </ol>

      {sansDate.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
            Sans date
          </h2>
          <ul className="space-y-2">
            {sansDate.map((e) => (
              <li
                key={`${e.type}-${e.n}`}
                className="rounded-xl bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
              >
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {LIBELLE_TYPE[e.type]} · {e.qui ?? 'non attribué'}
                </p>
                <p className="font-medium">{e.libelle}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
