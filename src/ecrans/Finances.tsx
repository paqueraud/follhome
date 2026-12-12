// Finances : chiffres clés, synthèse du simulateur, courbe du capital restant dû,
// prochains décaissements et tables de référence. Lecture seule : les données
// d'entrée se modifient dans l'écran dédié (/finances/entrees).
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Carte, Chargement, Erreur, Pastille, TitreEcran } from '../composants/Base.tsx';
import { IconeAlerte, IconeChevron, IconeCoche } from '../composants/Icones.tsx';
import { cellule, date, euros, pourcent } from '../composants/format.ts';
import { useModele } from '../data/donnees.ts';
import { aujourdhuiParis } from '../data/temps.ts';
import { enDate, estVide, type Cellule } from '../noyau/cellules.ts';
import { versJour } from '../noyau/dates.ts';
import { commencePar, memeLibelle, normaliser } from '../noyau/libelles.ts';
import type { ChiffreCle, LigneEcheancier, Modele, TableReference } from '../noyau/modele.ts';
import type { CleChiffre, LigneSynthese } from '../noyau/synthese.ts';

const TEXTE_MASQUE = 'Masqué (revenus et charges désactivés dans Réglages)';
const ENTETE_B = 'Salaires uniquement';
const ENTETE_C = 'Tous revenus';
/** Onglets de référence utiles aux finances. */
const ONGLETS_FINANCES = ['Taux actuels', 'Frais de notaire'];
const NB_DECAISSEMENTS = 12;

// ---------------------------------------------------------------------------
// Mise en forme selon le contexte (libellé de ligne ou en-tête de colonne)

const MOTS_POURCENT = ['taux', 'endettement', '%'];
const MOTS_SANS_UNITE = ['durée', 'duree', 'mois', '(ans)', 'années', 'annees', 'nombre', 'n°'];

/** Une cellule mise en forme d'après le libellé qui la décrit. */
function valeurEnClair(c: Cellule | undefined, contexte: string): string {
  if (c === null || c === undefined || estVide(c)) return '—';
  const d = enDate(c);
  if (d) return date(d);
  if (typeof c === 'number') {
    const n = normaliser(contexte);
    if (Math.abs(c) < 1 && MOTS_POURCENT.some((m) => n.includes(m))) return pourcent(c);
    if (MOTS_SANS_UNITE.some((m) => n.includes(m))) return cellule(c);
    return euros(c);
  }
  return cellule(c);
}

function estNombre(c: Cellule | undefined): boolean {
  return typeof c === 'number';
}

// ---------------------------------------------------------------------------
// Briques locales

function Section({
  titre,
  compte,
  children,
  ouvert = false,
}: {
  titre: string;
  compte?: string;
  children: ReactNode;
  ouvert?: boolean;
}) {
  return (
    <details
      open={ouvert}
      className="group rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2">
        <span className="text-base font-semibold">{titre}</span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          {compte}
          <IconeChevron className="transition-transform group-open:rotate-90" />
        </span>
      </summary>
      <div className="space-y-3 px-4 pb-4">{children}</div>
    </details>
  );
}

function Masque() {
  return <p className="text-sm text-slate-600 italic dark:text-slate-400">{TEXTE_MASQUE}</p>;
}

/** Paire « libellé / valeur » empilée, sans largeur imposée. */
function Paire({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="min-w-0 text-sm text-slate-600 dark:text-slate-400">{libelle}</dt>
      <dd className="shrink-0 text-right text-sm font-medium tabular-nums">{valeur}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Chiffres clés

function Verdict({ libelle, chiffre }: { libelle: string; chiffre: ChiffreCle | undefined }) {
  const valeurs: { entete: string; valeur: Cellule }[] = [{ entete: ENTETE_B, valeur: chiffre?.b ?? null }];
  if (chiffre && !estVide(chiffre.c)) valeurs.push({ entete: ENTETE_C, valeur: chiffre.c });
  return (
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <p className="text-sm text-slate-700 dark:text-slate-300">{libelle}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {valeurs.map(({ entete, valeur }) => {
          if (estVide(valeur)) return <span key={entete}>—</span>;
          const ok = normaliser(valeur) === 'ok';
          return (
            <Pastille
              key={entete}
              className={
                ok
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                  : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
              }
            >
              {ok ? <IconeCoche /> : <IconeAlerte />}
              {valeurs.length > 1 ? `${entete} : ${String(valeur)}` : String(valeur)}
            </Pastille>
          );
        })}
      </div>
    </div>
  );
}

function TuileChiffre({ libelle, chiffre }: { libelle: string; chiffre: ChiffreCle | undefined }) {
  const contexte = chiffre?.libelle ?? libelle;
  const avecC = chiffre !== undefined && !estVide(chiffre.c);
  return (
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <p className="text-xs text-slate-600 dark:text-slate-400">{libelle}</p>
      {avecC ? (
        <dl className="mt-1 space-y-0.5">
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">{ENTETE_B}</dt>
            <dd className="font-semibold tabular-nums">{valeurEnClair(chiffre.b, contexte)}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">{ENTETE_C}</dt>
            <dd className="font-semibold tabular-nums">{valeurEnClair(chiffre.c, contexte)}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1 text-lg font-semibold tabular-nums">{valeurEnClair(chiffre?.b, contexte)}</p>
      )}
    </div>
  );
}

const TUILES: { cle: CleChiffre; libelle: string }[] = [
  { cle: 'tauxEndettementRelais', libelle: 'Taux d’endettement pendant le relais' },
  { cle: 'mensualiteRelais', libelle: 'Mensualité pendant le relais' },
  { cle: 'mensualiteApresVente', libelle: 'Mensualité après la vente' },
  { cle: 'coutRelais', libelle: 'Coût total du prêt relais' },
  { cle: 'coutCredit', libelle: 'Coût total du crédit' },
  { cle: 'venteVisee', libelle: 'Vente visée (fin du relais)' },
  { cle: 'derniereEcheance', libelle: 'Dernière échéance du prêt classique' },
];

function ChiffresCles({ m }: { m: Modele }) {
  const c = m.chiffres;
  return (
    <Carte titre="Chiffres clés">
      <div className="space-y-2">
        <Verdict libelle="Le crédit passe-t-il pendant le relais ?" chiffre={c.creditPendantRelais} />
        <Verdict libelle="Le crédit passe-t-il après la vente ?" chiffre={c.creditApresVente} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {TUILES.map((t) => (
          <TuileChiffre key={t.cle} libelle={t.libelle} chiffre={c[t.cle]} />
        ))}
      </div>
    </Carte>
  );
}

// ---------------------------------------------------------------------------
// 3. Blocs de « Synthèse »

interface SousBloc {
  titre: string | null;
  lignes: LigneSynthese[];
}

interface Bloc {
  titre: string;
  sousBlocs: SousBloc[];
}

/** Regroupe les lignes par bloc puis par sous-bloc, dans l'ordre de l'onglet. */
function regrouper(synthese: LigneSynthese[]): Bloc[] {
  const blocs: Bloc[] = [];
  for (const l of synthese) {
    if (!l.bloc || memeLibelle(l.bloc, 'TABLEAU DE BORD')) continue;
    let bloc = blocs[blocs.length - 1];
    if (!bloc || bloc.titre !== l.bloc) {
      bloc = { titre: l.bloc, sousBlocs: [] };
      blocs.push(bloc);
    }
    if (l.genre === 'titre') continue;
    if (l.genre === 'sousTitre') {
      bloc.sousBlocs.push({ titre: l.libelle, lignes: [] });
      continue;
    }
    let sb = bloc.sousBlocs[bloc.sousBlocs.length - 1];
    if (!sb) {
      sb = { titre: null, lignes: [] };
      bloc.sousBlocs.push(sb);
    }
    sb.lignes.push(l);
  }
  return blocs;
}

function nonVides(cellules: Cellule[]): number {
  return cellules.filter((c) => !estVide(c)).length;
}

/**
 * Tableau de sensibilité : la première ligne ne contient que du texte (les en-têtes)
 * et une ligne suivante commence par un nombre ou compte au moins trois valeurs.
 */
function enTetesTableau(lignes: LigneSynthese[]): Cellule[] | null {
  const [premiere, ...suite] = lignes;
  if (!premiere || suite.length === 0) return null;
  const remplies = premiere.cellules.filter((c) => !estVide(c));
  if (remplies.length < 2 || remplies.some((c) => typeof c !== 'string')) return null;
  const donnees = suite.some((l) => estNombre(l.cellules[0]) || nonVides(l.cellules) >= 3);
  return donnees ? premiere.cellules : null;
}

function TableauEmpile({ entetes, lignes }: { entetes: Cellule[]; lignes: LigneSynthese[] }) {
  const titreColonne = (k: number) => cellule(entetes[k] ?? null);
  const premiere = titreColonne(0);
  return (
    <ul className="space-y-2">
      {lignes.map((l) => (
        <li key={l.ligne} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <p className="text-sm font-semibold">
            {premiere !== '—' ? `${premiere} : ` : ''}
            {valeurEnClair(l.cellules[0], premiere)}
          </p>
          <dl className="mt-1 space-y-1">
            {l.cellules.slice(1).map((c, i) => {
              const k = i + 1;
              if (estVide(c) && estVide(entetes[k] ?? null)) return null;
              const entete = titreColonne(k);
              return (
                <Paire
                  key={k}
                  libelle={entete === '—' ? `Colonne ${k + 1}` : entete}
                  valeur={valeurEnClair(c, entete)}
                />
              );
            })}
          </dl>
        </li>
      ))}
    </ul>
  );
}

function LigneValeur({ l, avecC }: { l: LigneSynthese; avecC: boolean }) {
  const toutVide = estVide(l.b) && estVide(l.c);
  const commentaire = estVide(l.d) ? null : cellule(l.d);
  // Valeurs textuelles au-delà de D (ex. « ET SI… ») : rendues à la suite.
  const autres = l.cellules.slice(4).filter((c) => !estVide(c));
  const masque = l.sensible && toutVide;
  const simple = !masque && !avecC && autres.length === 0;
  return (
    <li className="py-2">
      {simple ? (
        <dl>
          <Paire libelle={l.libelle || '—'} valeur={valeurEnClair(l.b, l.libelle)} />
        </dl>
      ) : (
        <>
          <p className="text-sm">{l.libelle || '—'}</p>
          {masque ? (
            <Masque />
          ) : (
            <dl className="mt-1 space-y-0.5">
              <Paire libelle={avecC ? ENTETE_B : 'Valeur'} valeur={valeurEnClair(l.b, l.libelle)} />
              {avecC && !estVide(l.c) && <Paire libelle={ENTETE_C} valeur={valeurEnClair(l.c, l.libelle)} />}
              {autres.map((c, i) => (
                <Paire key={i} libelle="Suite" valeur={valeurEnClair(c, l.libelle)} />
              ))}
            </dl>
          )}
        </>
      )}
      {commentaire && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{commentaire}</p>}
    </li>
  );
}

function ContenuSousBloc({ sb }: { sb: SousBloc }) {
  const entetes = enTetesTableau(sb.lignes);
  if (entetes) return <TableauEmpile entetes={entetes} lignes={sb.lignes.slice(1)} />;
  if (sb.lignes.length === 0) return null;
  const avecC = sb.lignes.some((l) => !estVide(l.c));
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {sb.lignes.map((l) => (
        <LigneValeur key={l.ligne} l={l} avecC={avecC} />
      ))}
    </ul>
  );
}

function estBlocDonneesEntree(titre: string): boolean {
  return commencePar(titre, '1.') || normaliser(titre).includes('données d’entrée');
}

function estBlocCreditPasse(titre: string): boolean {
  return commencePar(titre, '3.') || normaliser(titre).includes('le crédit passe-t-il');
}

function BlocSynthese({ bloc, revenus }: { bloc: Bloc; revenus: boolean }) {
  const sousBlocs = [...bloc.sousBlocs];
  // Sans l'option, le sous-bloc « Revenus et charges » n'arrive pas du tout : le signaler.
  const ajoutMasque = !revenus && estBlocDonneesEntree(bloc.titre);
  const noteMasque = !revenus && estBlocCreditPasse(bloc.titre);
  const nbLignes = sousBlocs.reduce((n, sb) => n + sb.lignes.length, 0);
  return (
    <Section titre={bloc.titre} compte={nbLignes > 0 ? `${nbLignes}` : ''}>
      {sousBlocs.map((sb, i) => (
        <div key={`${sb.titre ?? ''}-${i}`}>
          {sb.titre && (
            <h3 className="mb-1 text-sm font-semibold text-teal-800 dark:text-teal-300">{sb.titre}</h3>
          )}
          {sb.lignes.length === 0 && sb.titre ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">—</p>
          ) : (
            <ContenuSousBloc sb={sb} />
          )}
        </div>
      ))}
      {ajoutMasque && (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-teal-800 dark:text-teal-300">Revenus et charges</h3>
          <Masque />
        </div>
      )}
      {noteMasque && (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-teal-800 dark:text-teal-300">
            Revenus, mensualité maximale, reste à vivre et soldes
          </h3>
          <Masque />
        </div>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 5. Courbe du capital restant dû

interface Point {
  jour: number;
  iso: string;
  capital: number;
  relais: boolean;
}

const L = 360;
const H = 200;
const MARGE = { gauche: 46, droite: 10, haut: 12, bas: 26 };

function kiloEuros(n: number): string {
  if (n >= 1000) return `${Math.round(n / 1000).toLocaleString('fr-FR')} k€`;
  return `${Math.round(n)} €`;
}

/** Arrondit vers le haut à un multiple « rond » (1, 2, 5 × 10^n). */
function plafondRond(n: number): number {
  if (n <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= n) return f * p;
  return 10 * p;
}

function capitalA(points: Point[], jour: number): number | null {
  let dernier: Point | null = null;
  for (const p of points) {
    if (p.jour > jour) break;
    dernier = p;
  }
  return dernier?.capital ?? null;
}

export function CourbeCapital({
  echeancier,
  aujourdhui,
}: {
  echeancier: LigneEcheancier[];
  aujourdhui: string;
}) {
  const points: Point[] = echeancier
    .filter((l): l is LigneEcheancier & { date: string; capitalRestant: number } =>
      Boolean(l.date && l.capitalRestant !== null),
    )
    .map((l) => ({
      jour: versJour(l.date),
      iso: l.date,
      capital: l.capitalRestant,
      relais: normaliser(l.phase).includes('relais'),
    }))
    .sort((a, b) => a.jour - b.jour);

  const premier = points[0];
  const dernier = points[points.length - 1];
  if (!premier || !dernier || points.length < 2) {
    return <p className="text-sm">Échéancier non disponible.</p>;
  }

  const max = plafondRond(Math.max(...points.map((p) => p.capital)));
  const largeurUtile = L - MARGE.gauche - MARGE.droite;
  const hauteurUtile = H - MARGE.haut - MARGE.bas;
  const etendue = Math.max(1, dernier.jour - premier.jour);
  const x = (jour: number) => MARGE.gauche + ((jour - premier.jour) / etendue) * largeurUtile;
  const y = (v: number) => MARGE.haut + (1 - v / max) * hauteurUtile;
  const bas = MARGE.haut + hauteurUtile;

  const trace = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.jour).toFixed(1)},${y(p.capital).toFixed(1)}`)
    .join(' ');
  const aire = `${trace} L${x(dernier.jour).toFixed(1)},${bas} L${x(premier.jour).toFixed(1)},${bas} Z`;

  // Période du relais : du premier au dernier mois marqué « relais ».
  const moisRelais = points.filter((p) => p.relais);
  const debutRelais = moisRelais[0];
  const finRelais = moisRelais[moisRelais.length - 1];

  const anneeDebut = Number(premier.iso.slice(0, 4));
  const anneeFin = Number(dernier.iso.slice(0, 4));
  const pas = Math.max(1, Math.ceil((anneeFin - anneeDebut) / 4));
  const annees: number[] = [];
  for (let a = anneeDebut + 1; a <= anneeFin; a += pas) annees.push(a);

  const jourAujourdhui = versJour(aujourdhui);
  const dansPeriode = jourAujourdhui >= premier.jour && jourAujourdhui <= dernier.jour;
  const capitalAujourdhui = dansPeriode ? capitalA(points, jourAujourdhui) : null;

  const resume =
    `Capital restant dû : ${euros(premier.capital)} le ${date(premier.iso)}, ` +
    `${euros(dernier.capital)} le ${date(dernier.iso)}` +
    (debutRelais && finRelais ? `. Prêt relais du ${date(debutRelais.iso)} au ${date(finRelais.iso)}` : '') +
    (capitalAujourdhui !== null ? `. Aujourd’hui : ${euros(capitalAujourdhui)}.` : '.');

  return (
    <figure>
      <svg
        role="img"
        aria-label="Courbe du capital restant dû"
        aria-describedby="courbe-capital-resume"
        viewBox={`0 0 ${L} ${H}`}
        width="100%"
        className="h-auto overflow-visible text-slate-500 dark:text-slate-400"
      >
        <title>Courbe du capital restant dû</title>
        {debutRelais && finRelais && (
          <rect
            x={x(debutRelais.jour)}
            y={MARGE.haut}
            width={Math.max(2, x(finRelais.jour) - x(debutRelais.jour))}
            height={hauteurUtile}
            className="fill-amber-100 dark:fill-amber-950"
          />
        )}
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line
              x1={MARGE.gauche}
              x2={L - MARGE.droite}
              y1={y(v)}
              y2={y(v)}
              className="stroke-slate-200 dark:stroke-slate-700"
              strokeWidth={1}
            />
            <text x={MARGE.gauche - 4} y={y(v) + 4} textAnchor="end" fontSize={11} fill="currentColor">
              {kiloEuros(v)}
            </text>
          </g>
        ))}
        {annees.map((a) => {
          const j = versJour(`${a}-01-01`);
          return (
            <text key={a} x={x(j)} y={H - 8} textAnchor="middle" fontSize={11} fill="currentColor">
              {a}
            </text>
          );
        })}
        <path d={aire} className="fill-teal-600/15 dark:fill-teal-400/15" />
        <path
          d={trace}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          className="stroke-teal-700 dark:stroke-teal-300"
        />
        {dansPeriode && (
          <g>
            <line
              x1={x(jourAujourdhui)}
              x2={x(jourAujourdhui)}
              y1={MARGE.haut}
              y2={bas}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              className="stroke-red-600 dark:stroke-red-400"
            />
            <text
              x={x(jourAujourdhui)}
              y={MARGE.haut - 2}
              textAnchor={x(jourAujourdhui) > L - 60 ? 'end' : 'start'}
              fontSize={11}
              className="fill-red-700 dark:fill-red-300"
            >
              Aujourd’hui
            </text>
          </g>
        )}
      </svg>
      <figcaption id="courbe-capital-resume" className="mt-2 text-xs text-slate-600 dark:text-slate-400">
        {resume}
      </figcaption>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4 bg-teal-700 dark:bg-teal-300" />
          Capital restant dû
        </li>
        {debutRelais && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-3 w-4 bg-amber-100 dark:bg-amber-950" />
            Période du relais
          </li>
        )}
        {dansPeriode && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-3 w-0 border-l-2 border-dashed border-red-600" />
            Aujourd’hui
          </li>
        )}
      </ul>
    </figure>
  );
}

function ProchainsDecaissements({
  echeancier,
  aujourdhui,
}: {
  echeancier: LigneEcheancier[];
  aujourdhui: string;
}) {
  const debutMois = `${aujourdhui.slice(0, 7)}-01`;
  const lignes = echeancier
    .filter((l): l is LigneEcheancier & { date: string } => l.date !== null && l.date >= debutMois)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, NB_DECAISSEMENTS);
  if (lignes.length === 0) return <p className="text-sm">Aucun décaissement à venir dans l’échéancier.</p>;
  return (
    <ul aria-label="Prochains décaissements" className="divide-y divide-slate-100 dark:divide-slate-800">
      {lignes.map((l) => (
        <li key={`${l.n}-${l.date}`} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
          <div className="min-w-0">
            <p className="text-sm tabular-nums">{date(l.date)}</p>
            {l.phase && <p className="truncate text-xs text-slate-600 dark:text-slate-400">{l.phase}</p>}
          </div>
          <p className="shrink-0 text-right text-sm font-semibold tabular-nums">{euros(l.totalDecaisse)}</p>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// 6–7. Tables de référence (dont « Charges »)

/** Liste empilée d'une table : titre éventuel, en-têtes repérés, une carte par ligne. */
function ListeReference({ table }: { table: TableReference }) {
  const lignes = [...table.lignes];
  let titre: string | null = null;
  // Première ligne à une seule cellule de texte : titre de la table.
  const l0 = lignes[0];
  if (l0 && nonVides(l0) === 1 && typeof l0[0] === 'string' && lignes.length > 1) {
    titre = l0[0];
    lignes.shift();
  }
  // Ligne d'en-têtes : que du texte, au moins deux cellules, suivie de nombres ou de dates.
  let entetes: Cellule[] | null = null;
  const l1 = lignes[0];
  if (
    l1 &&
    nonVides(l1) >= 2 &&
    l1.every((c) => estVide(c) || (typeof c === 'string' && !enDate(c))) &&
    lignes.slice(1).some((l) => l.slice(1).some((c) => estNombre(c) || enDate(c)))
  ) {
    entetes = l1;
    lignes.shift();
  }
  return (
    <div className="space-y-2">
      {titre && <p className="text-xs font-medium text-slate-600 uppercase dark:text-slate-400">{titre}</p>}
      <ul className="space-y-2">
        {lignes.map((l, i) => {
          const tete = entetes ? cellule(entetes[0] ?? null) : '';
          const libelle = valeurEnClair(l[0], tete);
          const reste = l.slice(1);
          if (!entetes && nonVides(reste) <= 1) {
            const v = reste.find((c) => !estVide(c)) ?? null;
            return (
              <li key={i} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                <dl>
                  <Paire libelle={libelle} valeur={v === null ? '' : valeurEnClair(v, libelle)} />
                </dl>
              </li>
            );
          }
          return (
            <li key={i} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <p className="text-sm font-semibold">{libelle}</p>
              <dl className="mt-1 space-y-1">
                {reste.map((c, k) => {
                  const entete = entetes ? cellule(entetes[k + 1] ?? null) : '';
                  if (estVide(c) && (entete === '' || entete === '—')) return null;
                  return (
                    <Paire
                      key={k}
                      libelle={entete && entete !== '—' ? entete : `Colonne ${k + 2}`}
                      valeur={valeurEnClair(c, entete || libelle)}
                    />
                  );
                })}
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------

export default function Finances() {
  const { data: m, isPending, error } = useModele();
  const aujourdhui = aujourdhuiParis();
  if (!m)
    return isPending && !error ? (
      <Chargement />
    ) : (
      <Erreur message={`Lecture impossible : ${error?.message ?? ''}`} />
    );

  const blocs = regrouper(m.synthese);
  const references = ONGLETS_FINANCES.flatMap((onglet) =>
    m.references.filter((r) => r.classeur === 'principal' && memeLibelle(r.onglet, onglet)),
  );

  return (
    <div className="space-y-4">
      <TitreEcran sousTitre={`Données lues le ${date(m.luLe.slice(0, 10))} à ${m.luLe.slice(11, 16)}`}>
        Finances
      </TitreEcran>

      <Link
        to="/finances/entrees"
        className="flex min-h-12 items-center justify-between gap-2 rounded-2xl bg-teal-700 px-4 py-3 font-semibold text-white shadow-sm hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500"
      >
        Modifier les données d’entrée
        <IconeChevron />
      </Link>

      <ChiffresCles m={m} />

      <Carte titre="Capital restant dû">
        <CourbeCapital echeancier={m.echeancier} aujourdhui={aujourdhui} />
      </Carte>

      <Carte titre="Prochains décaissements">
        <ProchainsDecaissements echeancier={m.echeancier} aujourdhui={aujourdhui} />
      </Carte>

      {blocs.length > 0 && (
        <div className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-400">
            Simulateur (Synthèse)
          </h2>
          {blocs.map((b) => (
            <BlocSynthese key={b.titre} bloc={b} revenus={m.revenus} />
          ))}
        </div>
      )}

      {(references.length > 0 || m.charges || !m.revenus) && (
        <div className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-400">Références</h2>
          {references.map((r) => (
            <Section key={r.onglet} titre={r.onglet}>
              <ListeReference table={r} />
            </Section>
          ))}
          {m.charges ? (
            <Section titre="Charges">
              <ListeReference table={m.charges} />
            </Section>
          ) : (
            !m.revenus && (
              <Section titre="Charges">
                <Masque />
              </Section>
            )
          )}
        </div>
      )}
    </div>
  );
}
