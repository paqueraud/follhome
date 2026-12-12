// Données d'entrée modifiables en direct, par exemple pendant un rendez-vous à la banque :
// on change le taux, la durée, l'apport… et le classeur recalcule les chiffres clés.
// Une « séance » mémorise les valeurs de départ pour comparer et tout remettre d'un geste.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Carte, Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { cellule, date as formatDate, euros } from '../composants/format.ts';
import { useEntrees, useModele, useModeDemo } from '../data/donnees.ts';
import { useEtatEcritures, useSaisir } from '../data/ecritures.ts';
import { useReglages } from '../data/reglages.ts';
import type { Cellule } from '../noyau/cellules.ts';
import { enNombre } from '../noyau/cellules.ts';
import { depuisSaisie, validerEntree, versSaisie, type Entree, type GenreEntree } from '../noyau/entrees.ts';
import type { ChiffreCle } from '../noyau/modele.ts';
import type { CleChiffre } from '../noyau/synthese.ts';

const CLE_SEANCE = 'follhome.seance';

interface Seance {
  debut: string;
  entrees: Record<string, Cellule>;
  chiffres: Partial<Record<CleChiffre, Cellule>>;
}

function lireSeance(): Seance | null {
  try {
    const brut = sessionStorage.getItem(CLE_SEANCE);
    return brut ? (JSON.parse(brut) as Seance) : null;
  } catch {
    return null;
  }
}

function ecrireSeance(s: Seance | null) {
  if (s) sessionStorage.setItem(CLE_SEANCE, JSON.stringify(s));
  else sessionStorage.removeItem(CLE_SEANCE);
}

const POURCENT = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});
const NOMBRE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

function afficher(genre: GenreEntree, v: Cellule): string {
  if (v === null) return '—';
  const n = typeof v === 'number' ? v : null;
  if (genre === 'pourcent' && n !== null) return POURCENT.format(n);
  if (genre === 'montant' && n !== null) return euros(n);
  if (genre === 'nombre' && n !== null) return NOMBRE.format(n);
  if (genre === 'date') return formatDate(typeof v === 'string' ? v : null);
  return cellule(v);
}

/** Pas des boutons + / − selon le genre et l'ordre de grandeur. */
function pas(genre: GenreEntree, v: number): number {
  if (genre === 'pourcent') return 0.0005; // 0,05 point
  if (genre === 'nombre') return 1;
  const a = Math.abs(v);
  return a >= 100_000 ? 5_000 : a >= 10_000 ? 1_000 : a >= 1_000 ? 100 : 10;
}

const MESSAGES: Record<string, string> = {
  nombre_invalide: 'Nombre invalide (un pourcentage se saisit en %, par exemple 3,65).',
  date_invalide: 'Date invalide.',
  choix_invalide: 'Choisissez une valeur de la liste.',
  revenus_bloques: 'Activez « revenus et charges » dans Réglages pour modifier cette ligne.',
  cellule_formule: 'Cette cellule est calculée par le classeur.',
};

const CHIFFRES_SUIVIS: { cle: CleChiffre; libelle: string; genre: GenreEntree; hausseFavorable: boolean }[] =
  [
    {
      cle: 'mensualiteRelais',
      libelle: 'Mensualité pendant le relais',
      genre: 'montant',
      hausseFavorable: false,
    },
    {
      cle: 'mensualiteApresVente',
      libelle: 'Mensualité après la vente',
      genre: 'montant',
      hausseFavorable: false,
    },
    {
      cle: 'tauxEndettementRelais',
      libelle: 'Endettement pendant le relais',
      genre: 'pourcent',
      hausseFavorable: false,
    },
    { cle: 'coutCredit', libelle: 'Coût total du crédit', genre: 'montant', hausseFavorable: false },
    { cle: 'coutRelais', libelle: 'Coût du prêt relais', genre: 'montant', hausseFavorable: false },
    {
      cle: 'creditPendantRelais',
      libelle: 'Le crédit passe pendant le relais',
      genre: 'texte',
      hausseFavorable: true,
    },
  ];

function Ecart({
  avant,
  apres,
  genre,
  hausseFavorable,
}: {
  avant: Cellule;
  apres: Cellule;
  genre: GenreEntree;
  hausseFavorable: boolean;
}) {
  const a = enNombre(avant);
  const b = enNombre(apres);
  if (a === null || b === null || Math.abs(b - a) < 1e-9) return null;
  const d = b - a;
  const bon = d > 0 === hausseFavorable;
  const texte =
    genre === 'pourcent'
      ? `${d > 0 ? '+' : '−'}${NOMBRE.format(Math.abs(d) * 100)} pt`
      : `${d > 0 ? '+' : '−'}${euros(Math.abs(d))}`;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
        bon ? 'bg-emerald-400/20 text-emerald-100' : 'bg-red-400/25 text-red-100'
      }`}
    >
      {d > 0 ? '▲' : '▼'} {texte}
      <span className="sr-only"> depuis le début de la séance ({bon ? 'favorable' : 'défavorable'})</span>
    </span>
  );
}

function PanneauChiffres({
  chiffres,
  seance,
  recalcul,
}: {
  chiffres: Partial<Record<CleChiffre, ChiffreCle>>;
  seance: Seance | null;
  recalcul: boolean;
}) {
  return (
    <section
      aria-label="Chiffres clés en direct"
      aria-busy={recalcul}
      className="sticky top-0 z-10 -mx-4 mb-4 bg-gradient-to-br from-teal-800 to-slate-900 px-4 py-3 text-white shadow-md md:mx-0 md:rounded-2xl"
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-teal-100">Chiffres clés en direct</p>
        <p className="text-xs text-teal-100" role="status">
          {recalcul ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 animate-pulse rounded-full bg-amber-300" aria-hidden />
              Recalcul par le classeur…
            </span>
          ) : (
            'À jour'
          )}
        </p>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
        {CHIFFRES_SUIVIS.map(({ cle, libelle, genre, hausseFavorable }) => {
          const c = chiffres[cle];
          if (!c) return null;
          return (
            <div key={cle} className={recalcul ? 'opacity-60 transition-opacity' : ''}>
              <dt className="text-[11px] leading-tight text-teal-100">{libelle}</dt>
              <dd className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="text-base font-bold tabular-nums">{afficher(genre, c.b)}</span>
                {seance && (
                  <Ecart
                    avant={seance.chiffres[cle] ?? null}
                    apres={c.b}
                    genre={genre}
                    hausseFavorable={hausseFavorable}
                  />
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function Editeur({
  e,
  revenus,
  onEnregistrer,
  onFermer,
}: {
  e: Entree;
  revenus: boolean;
  onEnregistrer: (v: Cellule) => void;
  onFermer: () => void;
}) {
  const [texte, setTexte] = useState(versSaisie(e.genre, e.valeur));
  const [erreur, setErreur] = useState<string | null>(null);
  const valider = (brut: string) => {
    const r = validerEntree(e, depuisSaisie(e.genre, brut), revenus);
    if (!r.ok) {
      setErreur(MESSAGES[r.erreur] ?? 'Valeur refusée.');
      return;
    }
    onEnregistrer(r.valeur);
  };
  const decaler = (sens: 1 | -1) => {
    const v = enNombre(depuisSaisie(e.genre, texte)) ?? 0;
    const suivant = Math.round((v + sens * pas(e.genre, v)) * 1e8) / 1e8;
    setTexte(versSaisie(e.genre, suivant));
    setErreur(null);
  };
  const numerique = e.genre === 'montant' || e.genre === 'pourcent' || e.genre === 'nombre';
  const champ =
    'min-h-12 w-full rounded-xl bg-white px-3 text-lg font-semibold tabular-nums ring-1 ring-slate-300 focus:ring-2 focus:ring-teal-600 focus:outline-none dark:bg-slate-900 dark:ring-slate-700';

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        valider(texte);
      }}
    >
      {e.genre === 'choix' && e.choix ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={e.libelle}>
          {e.choix.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={versSaisie('texte', e.valeur) === c}
              onClick={() => valider(c)}
              className={`min-h-12 rounded-xl px-3 font-semibold ring-1 ${
                versSaisie('texte', e.valeur) === c
                  ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-400 dark:text-slate-950'
                  : 'ring-slate-300 dark:ring-slate-700'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {numerique && (
            <button
              type="button"
              onClick={() => decaler(-1)}
              aria-label="Diminuer"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl text-2xl font-bold ring-1 ring-slate-300 dark:ring-slate-700"
            >
              −
            </button>
          )}
          <div className="relative flex-1">
            <input
              aria-label={e.libelle}
              autoFocus
              type={e.genre === 'date' ? 'date' : 'text'}
              inputMode={numerique ? 'decimal' : undefined}
              value={texte}
              onChange={(ev) => {
                setTexte(ev.target.value);
                setErreur(null);
              }}
              className={`${champ} ${e.genre === 'pourcent' || e.genre === 'montant' ? 'pr-9' : ''}`}
            />
            {(e.genre === 'pourcent' || e.genre === 'montant') && (
              <span
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-500"
                aria-hidden
              >
                {e.genre === 'pourcent' ? '%' : '€'}
              </span>
            )}
          </div>
          {numerique && (
            <button
              type="button"
              onClick={() => decaler(1)}
              aria-label="Augmenter"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl text-2xl font-bold ring-1 ring-slate-300 dark:ring-slate-700"
            >
              +
            </button>
          )}
        </div>
      )}
      {erreur && (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
          {erreur}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onFermer}
          className="min-h-11 flex-1 rounded-xl font-medium ring-1 ring-slate-300 dark:ring-slate-700"
        >
          Annuler
        </button>
        {e.genre !== 'choix' && (
          <button
            type="submit"
            className="min-h-11 flex-[2] rounded-xl bg-teal-700 font-semibold text-white dark:bg-teal-400 dark:text-slate-950"
          >
            Appliquer au classeur
          </button>
        )}
      </div>
    </form>
  );
}

function LigneEntree({
  e,
  origine,
  ouverte,
  revenus,
  onOuvrir,
  onFermer,
  onEnregistrer,
}: {
  e: Entree;
  origine: Cellule | undefined;
  ouverte: boolean;
  revenus: boolean;
  onOuvrir: () => void;
  onFermer: () => void;
  onEnregistrer: (v: Cellule) => void;
}) {
  const modifiee = origine !== undefined && JSON.stringify(origine) !== JSON.stringify(e.valeur);
  const nom = e.variante === 'c' ? `${e.libelle} (tous revenus)` : e.libelle;
  return (
    <li className={`px-4 py-3 ${modifiee ? 'bg-amber-50 dark:bg-amber-950/40' : ''}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug">{nom}</p>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-2">
            <span className="text-lg font-bold tabular-nums">{afficher(e.genre, e.valeur)}</span>
            {modifiee && (
              <span className="text-xs text-amber-800 dark:text-amber-300">
                au départ : {afficher(e.genre, origine ?? null)}
              </span>
            )}
          </p>
        </div>
        {e.modifiable ? (
          !ouverte && (
            <button
              type="button"
              onClick={onOuvrir}
              aria-label={`Modifier : ${nom}`}
              className="min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold text-teal-800 ring-1 ring-teal-700/40 dark:text-teal-300"
            >
              Modifier
            </button>
          )
        ) : (
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            calculé
          </span>
        )}
      </div>
      {ouverte && <Editeur e={e} revenus={revenus} onEnregistrer={onEnregistrer} onFermer={onFermer} />}
    </li>
  );
}

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <h2 className="border-b border-slate-100 px-4 py-2.5 text-sm font-bold tracking-wide text-slate-700 uppercase dark:border-slate-800 dark:text-slate-300">
        {titre}
      </h2>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">{children}</ul>
    </section>
  );
}

export default function Entrees() {
  const { data: entrees, isPending, error, isFetching } = useEntrees();
  const { data: m } = useModele();
  const reglages = useReglages();
  const demo = useModeDemo();
  const { file } = useEtatEcritures();
  const saisir = useSaisir();
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [seance, setSeance] = useState<Seance | null>(lireSeance);

  // La séance démarre à la première ouverture, avec les valeurs du moment
  // (mise à jour d'état pendant le rendu, motif recommandé par React plutôt qu'un effet).
  if (!seance && entrees && m) {
    const s: Seance = {
      debut: new Date().toISOString(),
      entrees: Object.fromEntries(entrees.map((e) => [e.cle, e.valeur])),
      chiffres: Object.fromEntries(Object.entries(m.chiffres).map(([k, c]) => [k, c.b])),
    };
    ecrireSeance(s);
    setSeance(s);
  }

  if (!entrees || !m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;

  const enAttente = file.some((e) => e.entree);
  const visibles = entrees.filter((e) => !e.sensible || reglages.revenus);
  const masquees = entrees.length - visibles.length;
  const groupes = new Map<string, Entree[]>();
  for (const e of visibles) {
    const g = e.groupe === 'calendrier' ? 'Calendrier' : (e.sousBloc ?? 'Données');
    groupes.set(g, [...(groupes.get(g) ?? []), e]);
  }
  const modifiees = seance
    ? visibles.filter(
        (e) => e.cle in seance.entrees && JSON.stringify(seance.entrees[e.cle]) !== JSON.stringify(e.valeur),
      )
    : [];

  const enregistrer = (e: Entree, valeur: Cellule) => {
    saisir({ cle: e.cle, libelle: e.libelle, valeur });
    setOuverte(null);
  };

  return (
    <div>
      <Link
        to="/finances"
        className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
      >
        ‹ Finances
      </Link>
      <TitreEcran sousTitre="Modifiez une hypothèse : le classeur recalcule les chiffres clés.">
        Données d’entrée
      </TitreEcran>
      <PanneauChiffres chiffres={m.chiffres} seance={seance} recalcul={enAttente || isFetching} />
      {demo && (
        <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Démonstration : les valeurs changent, mais aucun classeur ne recalcule les chiffres clés.
        </p>
      )}

      {seance && modifiees.length > 0 && (
        <Carte titre={`Modifications de la séance (${modifiees.length})`} className="mb-4">
          <ul className="space-y-1 text-sm">
            {modifiees.map((e) => (
              <li key={e.cle}>
                {e.libelle} : {afficher(e.genre, seance.entrees[e.cle] ?? null)} →{' '}
                <strong>{afficher(e.genre, e.valeur)}</strong>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                modifiees.forEach(
                  (e) =>
                    e.modifiable &&
                    saisir({ cle: e.cle, libelle: e.libelle, valeur: seance.entrees[e.cle] ?? null }),
                )
              }
              className="min-h-11 rounded-xl px-4 text-sm font-semibold ring-1 ring-slate-300 dark:ring-slate-700"
            >
              Tout remettre comme au début
            </button>
            <button
              type="button"
              onClick={() => {
                ecrireSeance(null);
                setSeance(null);
              }}
              className="min-h-11 rounded-xl px-4 text-sm font-medium text-teal-800 dark:text-teal-300"
            >
              Garder et repartir de ces valeurs
            </button>
          </div>
        </Carte>
      )}

      <div className="space-y-4">
        {[...groupes.entries()].map(([titre, liste]) => (
          <Groupe key={titre} titre={titre}>
            {liste.map((e) => (
              <LigneEntree
                key={e.cle}
                e={e}
                origine={seance?.entrees[e.cle]}
                ouverte={ouverte === e.cle}
                revenus={reglages.revenus}
                onOuvrir={() => setOuverte(e.cle)}
                onFermer={() => setOuverte(null)}
                onEnregistrer={(v) => enregistrer(e, v)}
              />
            ))}
          </Groupe>
        ))}
        {visibles.length === 0 && <Erreur message="Aucune donnée d’entrée trouvée dans « Synthèse »." />}
      </div>
      {masquees > 0 && (
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
          {masquees} ligne{masquees > 1 ? 's' : ''} de revenus et charges masquée{masquees > 1 ? 's' : ''}.{' '}
          <Link to="/reglages" className="font-medium text-teal-800 underline dark:text-teal-300">
            Les afficher dans Réglages
          </Link>
          .
        </p>
      )}
    </div>
  );
}
