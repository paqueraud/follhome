// Frise chronologique verticale : du plus ancien (en haut) au plus lointain (en bas).
// Jalons, démarches et points de vigilance sur un même fil, regroupés par mois.
// La forme dit le type (losange : jalon, rond : démarche, carré : vigilance),
// la couleur et l'icône disent le statut (jamais la couleur seule).
import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { BoutonAjouter } from '../composants/BoutonAjouter.tsx';
import { Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { dateCourte, ecartEnClair, moisAnnee } from '../composants/format.ts';
import { IconeAlerte } from '../composants/Icones.tsx';
import { useModele } from '../data/donnees.ts';
import { aujourdhuiParis } from '../data/temps.ts';
import { estOuvert } from '../noyau/cellules.ts';
import { dernierJourOuvre, ecartJours } from '../noyau/dates.ts';
import { elementsSuivis, type ElementSuivi, type TypeElement } from '../noyau/urgences.ts';

/** État affiché : le statut du classeur, plus « en retard » pour ce qui est ouvert et dépassé. */
type Etat = 'fait' | 'enCours' | 'aFaire' | 'retard' | 'sansObjet';

const ETATS: Record<Etat, { libelle: string; noeud: string; pastille: string; legende: string }> = {
  fait: {
    libelle: 'Fait',
    noeud: 'bg-emerald-600 text-white ring-emerald-600',
    pastille: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
    legende: 'bg-emerald-600',
  },
  enCours: {
    libelle: 'En cours',
    noeud: 'bg-sky-500 text-white ring-sky-500 shadow-[0_0_0_4px] shadow-sky-500/25',
    pastille: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
    legende: 'bg-sky-500',
  },
  aFaire: {
    libelle: 'À faire',
    noeud: 'bg-white text-slate-500 ring-slate-400 dark:bg-slate-950 dark:ring-slate-500',
    pastille: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
    legende: 'bg-slate-300 dark:bg-slate-600',
  },
  retard: {
    libelle: 'En retard',
    noeud: 'bg-red-600 text-white ring-red-600 shadow-[0_0_0_4px] shadow-red-600/20',
    pastille: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
    legende: 'bg-red-600',
  },
  sansObjet: {
    libelle: 'Sans objet',
    noeud: 'bg-slate-200 text-slate-500 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700',
    pastille: 'bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400',
    legende: 'bg-slate-200 dark:bg-slate-700',
  },
};
const ORDRE_ETATS: Etat[] = ['fait', 'enCours', 'aFaire', 'retard', 'sansObjet'];
const TYPES: { type: TypeElement; libelle: string }[] = [
  { type: 'jalon', libelle: 'Jalons' },
  { type: 'demarche', libelle: 'Démarches' },
  { type: 'vigilance', libelle: 'Vigilance' },
];
const NOM_TYPE: Record<TypeElement, string> = {
  jalon: 'Jalon',
  demarche: 'Démarche',
  vigilance: 'Vigilance',
};
const ORDRE_TYPE: Record<TypeElement, number> = { jalon: 0, demarche: 1, vigilance: 2 };

function etatDe(e: ElementSuivi, aujourdhui: string): Etat {
  if (e.statut === 'Fait') return 'fait';
  if (e.statut === 'Sans objet') return 'sansObjet';
  if (e.date && dernierJourOuvre(e.date) < aujourdhui) return 'retard';
  return e.statut === 'En cours' ? 'enCours' : 'aFaire';
}

function lien(e: ElementSuivi): string {
  if (e.type === 'jalon') return `/jalons/${encodeURIComponent(e.n)}`;
  if (e.type === 'demarche') return `/a-faire/${encodeURIComponent(e.n)}`;
  return '/vigilance';
}

/** Nœud posé sur le fil : forme selon le type, couleur et symbole selon l'état. */
function Noeud({ type, etat }: { type: TypeElement; etat: Etat }) {
  const symbole = etat === 'fait' ? '✓' : etat === 'retard' ? '!' : etat === 'enCours' ? '•' : '';
  const forme =
    type === 'jalon'
      ? 'size-5 rotate-45 rounded-[3px]'
      : type === 'vigilance'
        ? 'size-4 rounded-[4px]'
        : 'size-4 rounded-full';
  return (
    <span className={`flex items-center justify-center ring-2 ${forme} ${ETATS[etat].noeud}`} aria-hidden>
      <span className={`text-[10px] leading-none font-bold ${type === 'jalon' ? '-rotate-45' : ''}`}>
        {symbole}
      </span>
    </span>
  );
}

function Puce({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={`flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium ring-1 ${
        actif
          ? 'bg-slate-900 text-white ring-slate-900 dark:bg-white dark:text-slate-900 dark:ring-white'
          : 'bg-white text-slate-600 ring-slate-300 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-700'
      }`}
    >
      {children}
    </button>
  );
}

/** Barre de synthèse : part de chaque état, avec les nombres en clair. */
function Synthese({ comptes, total }: { comptes: Record<Etat, number>; total: number }) {
  return (
    <section
      aria-label="Synthèse des statuts"
      className="mb-4 rounded-2xl bg-gradient-to-br from-teal-800 to-slate-900 p-4 text-white shadow-sm"
    >
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-teal-100">Avancement global</p>
        <p className="text-sm text-teal-100 tabular-nums">{total} éléments</p>
      </div>
      <p className="mt-1 text-3xl font-bold tabular-nums">
        {total ? Math.round((comptes.fait / total) * 100) : 0}
        <span className="text-lg font-semibold"> % fait</span>
      </p>
      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
        {ORDRE_ETATS.map((e) =>
          comptes[e] ? (
            <span key={e} className={ETATS[e].legende} style={{ width: `${(comptes[e] / total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        {ORDRE_ETATS.filter((e) => e !== 'sansObjet' || comptes[e] > 0).map((e) => (
          <li key={e} className="flex items-center gap-2">
            <span className={`size-2.5 rounded-full ring-1 ring-white/40 ${ETATS[e].legende}`} aria-hidden />
            <span className="text-teal-50">{ETATS[e].libelle}</span>
            <span className="ml-auto font-semibold tabular-nums">{comptes[e]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Legende() {
  return (
    <details className="mb-4 text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-teal-800 dark:text-teal-300">
        Lire la frise
      </summary>
      <div className="mt-1 space-y-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <p className="flex items-center gap-3">
          <Noeud type="jalon" etat="aFaire" /> Jalon : grande étape du projet
        </p>
        <p className="flex items-center gap-3">
          <Noeud type="demarche" etat="aFaire" /> Démarche de la liste « À faire »
        </p>
        <p className="flex items-center gap-3">
          <Noeud type="vigilance" etat="aFaire" /> Point de vigilance
        </p>
        <p className="text-slate-600 dark:text-slate-400">
          Vert coché : fait. Bleu : en cours. Blanc : à faire. Rouge avec « ! » : date dépassée. Le fil est
          plein jusqu’à aujourd’hui, en pointillés ensuite.
        </p>
      </div>
    </details>
  );
}

interface Ligne {
  e: ElementSuivi;
  etat: Etat;
}

function Element({ e, etat, aujourdhui }: Ligne & { aujourdhui: string }) {
  const jalon = e.type === 'jalon';
  const ouvert = estOuvert(e.statut);
  const ecart = e.date && ouvert ? ecartJours(aujourdhui, dernierJourOuvre(e.date)) : null;
  return (
    <li className="relative pl-10">
      <span className="absolute top-4 left-[13px] flex w-5 justify-center">
        <Noeud type={e.type} etat={etat} />
      </span>
      <Link
        to={lien(e)}
        className={`block min-h-11 rounded-2xl px-3.5 py-2.5 ring-1 transition-colors active:scale-[0.99] ${
          jalon
            ? 'bg-teal-50 ring-teal-200 dark:bg-teal-950/60 dark:ring-teal-900'
            : 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'
        } ${etat === 'fait' || etat === 'sansObjet' ? 'opacity-75' : ''}`}
      >
        <span className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-800 tabular-nums dark:text-slate-200">
            {e.date ? dateCourte(e.date) : 'Sans date'}
          </span>
          <span>·</span>
          <span
            className={jalon ? 'font-semibold tracking-wide text-teal-800 uppercase dark:text-teal-300' : ''}
          >
            {NOM_TYPE[e.type]}
          </span>
          {e.qui && <span className="truncate">· {e.qui}</span>}
        </span>
        <span
          className={`mt-0.5 block leading-snug ${jalon ? 'font-semibold' : 'font-medium'} ${
            etat === 'fait' || etat === 'sansObjet' ? 'text-slate-500 line-through dark:text-slate-400' : ''
          }`}
        >
          {e.libelle}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ETATS[etat].pastille}`}>
            {ETATS[etat].libelle}
          </span>
          {ecart !== null && etat !== 'retard' && ecart <= 30 && (
            <span className="text-xs text-slate-600 dark:text-slate-400">{ecartEnClair(ecart)}</span>
          )}
          {etat === 'retard' && ecart !== null && (
            <span className="text-xs font-medium text-red-700 dark:text-red-300">{ecartEnClair(ecart)}</span>
          )}
          {e.avertissement && (
            <IconeAlerte
              className="text-orange-700 dark:text-orange-300"
              titre="Avertissement de cohérence"
            />
          )}
        </span>
      </Link>
    </li>
  );
}

function MarqueurAujourdhui({
  aujourdhui,
  refMarqueur,
}: {
  aujourdhui: string;
  refMarqueur: Ref<HTMLLIElement>;
}) {
  return (
    <li ref={refMarqueur} className="relative scroll-mt-24 py-2 pl-10" aria-label="Aujourd’hui">
      <span
        className="absolute top-1/2 left-[9px] size-7 -translate-y-1/2 rounded-full bg-amber-400/30"
        aria-hidden
      />
      <span
        className="absolute top-1/2 left-[16px] size-3.5 -translate-y-1/2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-950"
        aria-hidden
      />
      <span className="flex items-center gap-2">
        <span className="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950 shadow-sm">
          Aujourd’hui · {dateCourte(aujourdhui)}
        </span>
        <span className="h-px flex-1 bg-amber-500/60" aria-hidden />
      </span>
    </li>
  );
}

export default function Frise() {
  const { data: m, isPending, error } = useModele();
  const aujourdhui = aujourdhuiParis();
  const [types, setTypes] = useState<Set<TypeElement>>(new Set(['jalon', 'demarche', 'vigilance']));
  const [masquerFaits, setMasquerFaits] = useState(false);
  const refAujourdhui = useRef<HTMLLIElement>(null);
  const dejaPlace = useRef(false);

  const tout = useMemo<Ligne[]>(
    () => (m ? elementsSuivis(m).map((e) => ({ e, etat: etatDe(e, aujourdhui) })) : []),
    [m, aujourdhui],
  );

  const visibles = tout.filter(
    ({ e, etat }) => types.has(e.type) && !(masquerFaits && (etat === 'fait' || etat === 'sansObjet')),
  );
  const dates = visibles
    .filter((l) => l.e.date)
    .sort(
      (a, b) =>
        a.e.date!.localeCompare(b.e.date!) ||
        ORDRE_TYPE[a.e.type] - ORDRE_TYPE[b.e.type] ||
        a.e.n.localeCompare(b.e.n, 'fr', { numeric: true }),
    );
  const sansDate = visibles.filter((l) => !l.e.date);

  // Regroupement par mois, avec le marqueur « aujourd'hui » à sa place.
  const mois: { cle: string; lignes: (Ligne | 'aujourdhui')[] }[] = [];
  let marqueurPose = false;
  const moisCourant = aujourdhui.slice(0, 7);
  for (const l of dates) {
    const cle = l.e.date!.slice(0, 7);
    if (!marqueurPose && l.e.date! > aujourdhui) {
      if (cle !== moisCourant && !mois.some((x) => x.cle === moisCourant)) {
        mois.push({ cle: moisCourant, lignes: [] });
      }
      mois.find((x) => x.cle === moisCourant)?.lignes.push('aujourdhui');
      marqueurPose = true;
    }
    let groupe = mois[mois.length - 1];
    if (!groupe || groupe.cle !== cle) {
      groupe = { cle, lignes: [] };
      mois.push(groupe);
    }
    groupe.lignes.push(l);
  }
  if (!marqueurPose) {
    if (!mois.some((x) => x.cle === moisCourant)) mois.push({ cle: moisCourant, lignes: [] });
    mois.find((x) => x.cle === moisCourant)!.lignes.push('aujourdhui');
  }

  // À l'ouverture, la frise se place sur aujourd'hui.
  useEffect(() => {
    if (m && !dejaPlace.current && refAujourdhui.current) {
      dejaPlace.current = true;
      refAujourdhui.current.scrollIntoView?.({ block: 'center' });
    }
  }, [m]);

  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;

  const comptes = Object.fromEntries(ORDRE_ETATS.map((e) => [e, 0])) as Record<Etat, number>;
  for (const l of tout) comptes[l.etat]++;

  const basculer = (t: TypeElement) =>
    setTypes((avant) => {
      const s = new Set(avant);
      if (s.has(t)) {
        if (s.size > 1) s.delete(t);
      } else s.add(t);
      return s;
    });

  return (
    <div>
      <TitreEcran sousTitre="Du plus ancien, en haut, au plus lointain, en bas">Frise</TitreEcran>
      <Synthese comptes={comptes} total={tout.length} />

      <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Types affichés">
        {TYPES.map(({ type, libelle }) => (
          <Puce key={type} actif={types.has(type)} onClick={() => basculer(type)}>
            <Noeud type={type} etat="aFaire" />
            {libelle}
          </Puce>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4">
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-teal-700"
            checked={masquerFaits}
            onChange={(e) => setMasquerFaits(e.target.checked)}
          />
          Masquer ce qui est fait
        </label>
        <button
          type="button"
          onClick={() => refAujourdhui.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })}
          className="min-h-11 text-sm font-medium text-teal-800 dark:text-teal-300"
        >
          Aller à aujourd’hui
        </button>
      </div>
      <Legende />

      <ol className="space-y-6">
        {mois.map(({ cle, lignes }) => {
          const passe = cle < moisCourant;
          const present = cle === moisCourant;
          const nb = lignes.filter((l) => l !== 'aujourdhui').length;
          return (
            <li key={cle}>
              <h2 className="mb-2 flex items-baseline gap-2 pl-10">
                <span
                  className={`text-lg font-bold capitalize ${present ? 'text-amber-700 dark:text-amber-300' : ''}`}
                >
                  {moisAnnee(`${cle}-01`)}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  {nb === 0 ? 'rien de prévu' : nb === 1 ? '1 élément' : `${nb} éléments`}
                </span>
              </h2>
              <ol className="relative space-y-2.5">
                {/* Le fil : plein dans le passé, en pointillés dans le futur. */}
                <span
                  aria-hidden
                  className={`absolute top-0 bottom-0 left-[22px] border-l-2 ${
                    passe
                      ? 'border-solid border-teal-600/70'
                      : present
                        ? 'border-solid border-amber-500/60'
                        : 'border-dashed border-slate-300 dark:border-slate-700'
                  }`}
                />
                {lignes.map((l) =>
                  l === 'aujourdhui' ? (
                    <MarqueurAujourdhui
                      key="aujourdhui"
                      aujourdhui={aujourdhui}
                      refMarqueur={refAujourdhui}
                    />
                  ) : (
                    <Element key={`${l.e.type}-${l.e.n}`} {...l} aujourdhui={aujourdhui} />
                  ),
                )}
              </ol>
            </li>
          );
        })}
      </ol>

      {sansDate.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 pl-10 text-lg font-bold">Sans date</h2>
          <ol className="space-y-2.5">
            {sansDate.map((l) => (
              <Element key={`${l.e.type}-${l.e.n}`} {...l} aujourdhui={aujourdhui} />
            ))}
          </ol>
        </section>
      )}
      <BoutonAjouter />
    </div>
  );
}
