// Travaux des deux maisons : chiffres clés de chacune, puis un onglet par maison avec ses postes
// (lots du classeur, repliables) et leurs tâches (lignes de « Détail »), et la fiche d'une tâche
// avec la saisie des colonnes modifiables.
// Vocabulaire : un « poste » de l'application est un lot du classeur, une « tâche » est une ligne
// de « Détail » (colonne « Poste » du classeur).
import { valeurSelonLibelle } from '../noyau/genres.ts';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Maison } from '../noyau/schemas.ts';
import { cheminListe, cheminPoste, maisonDeLAdresse, TAUX_TVA, travauxDe } from './travaux-chemins.ts';
import { BarreProgression, Carte, Chargement, Erreur, Repliable, TitreEcran } from '../composants/Base.tsx';
import { IconeAlerte, IconeChevron } from '../composants/Icones.tsx';
import { cellule, date, euros, pourcent } from '../composants/format.ts';
import { useContexteModifTravaux, useModele } from '../data/donnees.ts';
import { GestionTache } from './ModifTravaux.tsx';
import { PiecesTache } from './Medias.tsx';
import { idCategorieTache } from '../noyau/medias.ts';
import { useEcrire } from '../data/ecritures.ts';
import { STATUTS_TRAVAUX, type Cellule, type StatutTravaux } from '../noyau/cellules.ts';
import { normaliser } from '../noyau/libelles.ts';
import { validerEcriture } from '../noyau/ecriture.ts';
import type { LotTravaux, Poste, TravauxMaison } from '../noyau/modele.ts';

// ---------------------------------------------------------------------------
// Petites briques

const STYLE_STATUT_TRAVAUX: Record<StatutTravaux, string> = {
  'À chiffrer': 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'Devis demandé': 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  'Devis signé': 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  'En cours': 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  Terminé: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  Abandonné: 'bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400',
};

function PastilleStatutTravaux({ statut, brut }: { statut: StatutTravaux | null; brut: string | null }) {
  if (!statut) {
    return brut ? (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
        {brut} (statut inconnu)
      </span>
    ) : (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
        Sans statut
      </span>
    );
  }
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STYLE_STATUT_TRAVAUX[statut]}`}
    >
      {statut}
    </span>
  );
}

/** Montant avec centimes seulement s'il en a. */
function eurosExact(n: number | null): string {
  return euros(n, n !== null && !Number.isInteger(n));
}

/** Écart en clair : le dépassement est dit en texte, la couleur ne fait que le souligner. */
function TexteEcart({ libelle, ecart }: { libelle: string; ecart: number | null }) {
  if (ecart === null) return null;
  let texte: ReactNode;
  let style: string;
  if (ecart > 0.5) {
    style = 'text-red-700 dark:text-red-300';
    texte = (
      <>
        <IconeAlerte className="inline size-4 align-text-bottom" /> Dépassement de {euros(ecart)}
      </>
    );
  } else if (ecart < -0.5) {
    style = 'text-emerald-800 dark:text-emerald-300';
    texte = <>En dessous de {euros(-ecart)}</>;
  } else {
    style = 'text-slate-700 dark:text-slate-300';
    texte = <>Pile dans la cible</>;
  }
  return (
    <p className="text-sm">
      <span className="text-slate-600 dark:text-slate-400">{libelle} : </span>
      <span className={`font-medium ${style}`}>{texte}</span>
    </p>
  );
}

/** Liste « libellé : montant » sur deux colonnes, sans tableau. */
function Montants({ lignes }: { lignes: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
      {lignes.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-slate-600 dark:text-slate-400">{k}</dt>
          <dd className="font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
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

const memeLot = (a: string, b: string) => normaliser(a) === normaliser(b);

// ---------------------------------------------------------------------------
// Liste

interface Bloc {
  nom: string;
  /** Ligne de « Suivi » correspondante, si elle existe. */
  lot: LotTravaux | null;
  postes: Poste[];
}

/** Regroupe les postes par lot, dans l'ordre de « Suivi », puis les lots absents de « Suivi » (options…). */
function regrouper(lots: LotTravaux[], postes: Poste[]): Bloc[] {
  const blocs: Bloc[] = lots
    .filter((l) => l.genre === 'lot')
    .map((l) => ({ nom: l.lot, lot: l, postes: postes.filter((p) => memeLot(p.lot, l.lot)) }));
  const option = lots.find((l) => l.genre === 'option') ?? null;
  for (const p of postes) {
    if (blocs.some((b) => memeLot(b.nom, p.lot))) continue;
    const estOption = normaliser(p.lot).includes('option');
    blocs.push({
      nom: p.lot || 'Sans lot',
      lot: estOption ? option : null,
      postes: postes.filter((x) => memeLot(x.lot, p.lot)),
    });
  }
  return blocs;
}

/** Chiffres clés d'une maison : ligne TOTAL du classeur en priorité, sinon somme des tâches. */
function chiffresMaison(t: TravauxMaison) {
  const total = t.lots.find((l) => l.genre === 'total');
  const comptees = t.postes.filter((p) => p.statut !== 'Abandonné' && !normaliser(p.lot).includes('option'));
  const somme = (f: (p: Poste) => number | null) => comptees.reduce((s, p) => s + (f(p) ?? 0), 0);
  const devis = total?.devis ?? somme((p) => p.devis);
  const paye = total?.paye ?? somme((p) => p.paye);
  const taches = total?.postes ?? comptees.length;
  const terminees = total?.postesTermines ?? comptees.filter((p) => p.statut === 'Terminé').length;
  return {
    total,
    enveloppe: total?.enveloppe ?? null,
    chiffrage: total?.chiffrage ?? somme((p) => p.totalTtc),
    devis,
    facture: total?.facture ?? somme((p) => p.facture),
    paye,
    resteAPayer: devis - paye,
    partPaye: devis ? Math.min(1, paye / devis) : null,
    taches,
    terminees,
    avancement: total?.avancement ?? (taches ? terminees / taches : null),
    depassements: t.lots.filter((l) => l.genre === 'lot' && estEnDepassement(l)).length,
    postes: t.lots.filter((l) => l.genre === 'lot').length,
  };
}

function estEnDepassement(l: LotTravaux): boolean {
  return (l.ecartChiffrage ?? 0) > 0.5 || (l.devis ? (l.ecartDevis ?? 0) > 0.5 : false);
}

const ROLE_MAISON: Record<Maison, string> = { achat: 'Maison achetée', vente: 'Maison vendue' };

/** Carte des chiffres clés d'une maison (première page des travaux). */
function ChiffresMaison({
  t,
  choisie,
  onChoisir,
}: {
  t: TravauxMaison;
  choisie: boolean;
  onChoisir: () => void;
}) {
  const c = chiffresMaison(t);
  return (
    <section
      aria-label={`Chiffres clés : ${t.nom}`}
      className={`rounded-2xl bg-white p-4 ring-1 dark:bg-slate-900 ${
        choisie ? 'ring-2 ring-teal-600 dark:ring-teal-400' : 'ring-slate-200 dark:ring-slate-800'
      }`}
    >
      <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
        {ROLE_MAISON[t.maison]}
      </p>
      <h2 className="text-lg font-semibold">{t.nom}</h2>
      <div className="mt-3">
        <p className="mb-1 flex items-baseline justify-between gap-2">
          <span className="text-sm">
            Avancement
            <span className="text-slate-600 dark:text-slate-400">
              {' '}
              · {c.terminees} {c.terminees > 1 ? 'tâches terminées' : 'tâche terminée'} sur {c.taches}
            </span>
          </span>
          <span className="text-xl font-bold tabular-nums">{pourcent(c.avancement)}</span>
        </p>
        <BarreProgression part={c.avancement} libelle={`Avancement : ${t.nom}`} />
      </div>
      <div className="mt-4">
        <Montants
          lignes={[
            ['Enveloppe', euros(c.enveloppe)],
            ['Chiffrage détaillé', euros(c.chiffrage)],
            ['Devis retenus', euros(c.devis)],
            ['Facturé', euros(c.facture)],
            ['Payé', euros(c.paye)],
            ['Reste à payer', euros(c.resteAPayer)],
          ]}
        />
      </div>
      <div className="mt-3 space-y-1">
        <TexteEcart libelle="Chiffrage par rapport à l’enveloppe" ecart={c.total?.ecartChiffrage ?? null} />
        {c.devis > 0 && (
          <TexteEcart libelle="Devis par rapport au chiffrage" ecart={c.total?.ecartDevis ?? null} />
        )}
        <p className="mb-1 flex justify-between pt-2 text-sm">
          <span>Payé sur les devis retenus</span>
          <span className="tabular-nums">{pourcent(c.partPaye)}</span>
        </p>
        <BarreProgression part={c.partPaye} libelle={`Payé sur les devis : ${t.nom}`} />
        <p className="pt-2 text-sm text-slate-700 dark:text-slate-300">
          {c.postes} {c.postes > 1 ? 'postes' : 'poste'}
          {c.depassements > 0 && (
            <span className="font-medium text-red-700 dark:text-red-300">
              {' '}
              · <IconeAlerte className="inline size-4 align-text-bottom" /> {c.depassements} en dépassement
            </span>
          )}
        </p>
      </div>
      {!choisie && (
        <button
          type="button"
          onClick={onChoisir}
          className="mt-3 min-h-11 w-full rounded-xl px-3 text-sm font-semibold text-teal-800 ring-1 ring-slate-300 dark:text-teal-300 dark:ring-slate-700"
        >
          Voir les postes de {t.nom}
        </button>
      )}
    </section>
  );
}

/** Maison vendue sans classeur : comment le brancher. */
function VenteNonConfiguree() {
  return (
    <section className="rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
        Maison vendue
      </p>
      <p className="mt-2">
        Son classeur des travaux n’est pas encore branché : renseignez son identifiant dans la propriété
        <strong> ID_TRAVAUX_VENTE</strong> du script (voir le LISEZ-MOI du script), puis actualisez.
      </p>
    </section>
  );
}

function BlocLot({
  bloc,
  visibles,
  ouvert,
  maison,
}: {
  bloc: Bloc;
  visibles: Poste[];
  ouvert: boolean;
  maison: Maison;
}) {
  const l = bloc.lot;
  const nb = l?.postes ?? bloc.postes.filter((p) => p.statut !== 'Abandonné').length;
  const termines = l?.postesTermines ?? bloc.postes.filter((p) => p.statut === 'Terminé').length;
  const avancement = l?.avancement ?? (nb ? termines / nb : null);
  const depasse = l ? estEnDepassement(l) : false;
  return (
    <details
      open={ouvert}
      className="group rounded-2xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
    >
      <summary className="flex min-h-14 cursor-pointer list-none flex-col justify-center gap-1.5 px-4 py-2">
        <span className="flex items-center justify-between gap-2 font-semibold">
          <span className="min-w-0">{bloc.nom}</span>
          <span className="shrink-0 text-sm font-normal text-slate-600 tabular-nums dark:text-slate-400">
            {termines}/{nb}
          </span>
        </span>
        {depasse && (
          <span className="text-xs font-medium text-red-700 dark:text-red-300">
            <IconeAlerte className="inline size-4 align-text-bottom" /> Dépassement
          </span>
        )}
        <BarreProgression part={avancement} libelle={`Avancement : ${bloc.nom}`} />
      </summary>
      <div className="space-y-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
        {l ? (
          <>
            <Montants
              lignes={[
                ['Enveloppe', euros(l.enveloppe)],
                ['Chiffrage', euros(l.chiffrage)],
                ['Devis retenus', euros(l.devis)],
                ['Payé', euros(l.paye)],
              ]}
            />
            <TexteEcart libelle="Chiffrage / enveloppe" ecart={l.ecartChiffrage} />
            {(l.devis ?? 0) > 0 && <TexteEcart libelle="Devis / chiffrage" ecart={l.ecartDevis} />}
            <p className="text-sm text-slate-600 dark:text-slate-400">Avancement : {pourcent(avancement)}</p>
          </>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Hors suivi par poste · chiffrage {euros(bloc.postes.reduce((s, p) => s + (p.totalTtc ?? 0), 0))}
          </p>
        )}
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
        {visibles.map((p) => (
          <li key={`${p.lot}|${p.poste}|${p.ligne}`}>
            <Link to={cheminPoste(p, maison)} className="flex min-h-14 items-center gap-2 px-4 py-2">
              <span className="min-w-0 flex-1">
                <span
                  className={`block leading-snug ${
                    p.statut === 'Terminé' || p.statut === 'Abandonné'
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'font-medium'
                  }`}
                >
                  {p.poste}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                  <PastilleStatutTravaux statut={p.statut} brut={p.statutBrut} />
                  <span className="tabular-nums">{eurosExact(p.devis ?? p.totalTtc)}</span>
                  {p.devis === null && p.totalTtc !== null && <span>(chiffrage)</span>}
                </span>
              </span>
              <IconeChevron className="shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
        {visibles.length === 0 && (
          <li className="px-4 py-3 text-sm">Aucune tâche à afficher dans ce poste.</li>
        )}
        <li>
          <Link
            to={`/travaux/ajouter-tache?${new URLSearchParams({ maison, lot: bloc.nom }).toString()}`}
            aria-label={`Ajouter une tâche au poste ${bloc.nom}`}
            className="flex min-h-12 items-center gap-2 px-4 text-sm font-semibold text-teal-800 dark:text-teal-300"
          >
            <span aria-hidden>+</span> Ajouter une tâche
          </Link>
        </li>
        <li>
          <Link
            to={`/travaux/modifier-poste?${new URLSearchParams({ maison, lot: bloc.nom }).toString()}`}
            aria-label={`Modifier ou supprimer le poste ${bloc.nom}`}
            className="flex min-h-12 items-center gap-2 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            <span aria-hidden>✎</span> Modifier le poste
          </Link>
        </li>
      </ul>
    </details>
  );
}

export function ListeTravaux() {
  const { data: m, isPending, error } = useModele();
  const [params, setParams] = useSearchParams();
  const maison = maisonDeLAdresse(params);
  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;

  const choisir = (x: Maison) => setParams(x === 'vente' ? { maison: 'vente' } : {}, { replace: true });
  const t = travauxDe(m, maison);
  const onglets: { maison: Maison; t: TravauxMaison | null }[] = [
    { maison: 'achat', t: m.travaux },
    { maison: 'vente', t: m.travauxVente },
  ];

  return (
    <div>
      <TitreEcran sousTitre="Maison achetée et maison vendue">Travaux</TitreEcran>
      <div className="grid gap-3 md:grid-cols-2">
        <ChiffresMaison t={m.travaux} choisie={maison === 'achat'} onChoisir={() => choisir('achat')} />
        {m.travauxVente ? (
          <ChiffresMaison
            t={m.travauxVente}
            choisie={maison === 'vente'}
            onChoisir={() => choisir('vente')}
          />
        ) : (
          <VenteNonConfiguree />
        )}
      </div>

      <div role="tablist" aria-label="Maison" className="mt-6 grid grid-cols-2 gap-2">
        {onglets.map((o) => {
          const actif = o.maison === maison;
          return (
            <button
              key={o.maison}
              type="button"
              role="tab"
              id={`onglet-${o.maison}`}
              aria-selected={actif}
              aria-controls="postes-maison"
              onClick={() => choisir(o.maison)}
              className={`flex min-h-14 flex-col items-center justify-center rounded-xl px-2 text-sm font-semibold ring-1 ${
                actif
                  ? 'bg-slate-900 text-white ring-slate-900 dark:bg-white dark:text-slate-900 dark:ring-white'
                  : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
              }`}
            >
              <span className="text-xs font-normal opacity-80">{ROLE_MAISON[o.maison]}</span>
              <span className="leading-tight">{o.t?.nom ?? 'Non branchée'}</span>
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id="postes-maison" aria-labelledby={`onglet-${maison}`} className="mt-4">
        {t ? <PostesMaison key={maison} t={t} /> : <VenteNonConfiguree />}
      </div>
    </div>
  );
}

/** Liste des postes d'une maison, avec filtres et ajout. */
function PostesMaison({ t }: { t: TravauxMaison }) {
  const [filtre, setFiltre] = useState<StatutTravaux | null>(null);
  const [masquerTermines, setMasquerTermines] = useState(false);
  const { lots, postes, aChiffrer, maison } = t;
  const blocs = regrouper(lots, postes);
  const garder = (p: Poste) =>
    (filtre === null || p.statut === filtre) && !(masquerTermines && p.statut === 'Terminé');
  const enFiltre = filtre !== null;
  const lienAjoutPoste = (
    <Link
      to={`/travaux/ajouter-poste?maison=${maison}`}
      className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white dark:bg-teal-400 dark:text-slate-950"
    >
      <span aria-hidden>+</span> Ajouter un poste
    </Link>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Postes de {t.nom}</h2>
        {lienAjoutPoste}
      </div>
      {lots.length === 0 && postes.length === 0 ? (
        <Erreur message="Le classeur des travaux de cette maison n’a pas pu être lu (onglets « Suivi » et « Détail »)." />
      ) : (
        <>
          <div className="mb-1 flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
            <Puce actif={filtre === null} onClick={() => setFiltre(null)}>
              Tous
            </Puce>
            {STATUTS_TRAVAUX.map((s) => (
              <Puce key={s} actif={filtre === s} onClick={() => setFiltre(filtre === s ? null : s)}>
                {s}
              </Puce>
            ))}
          </div>
          <label className="mb-3 flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-teal-700"
              checked={masquerTermines}
              onChange={(e) => setMasquerTermines(e.target.checked)}
            />
            Masquer les tâches terminées
          </label>

          <div className="space-y-3">
            {blocs.map((b) => {
              const visibles = b.postes.filter(garder);
              if (enFiltre && visibles.length === 0) return null;
              return (
                <BlocLot
                  key={`${b.nom}-${enFiltre ? 'f' : ''}`}
                  bloc={b}
                  visibles={visibles}
                  ouvert={enFiltre}
                  maison={maison}
                />
              );
            })}
            {enFiltre && blocs.every((b) => b.postes.filter(garder).length === 0) && (
              <p className="text-sm text-slate-600 dark:text-slate-400">Aucune tâche « {filtre} ».</p>
            )}
          </div>
          {(() => {
            const aleas = lots.find((l) => l.genre === 'aleas');
            const option = lots.find((l) => l.genre === 'option');
            if (!aleas && !option) return null;
            return (
              <ul className="mt-4 space-y-1 text-sm">
                {aleas && (
                  <li className="flex justify-between gap-2">
                    <span>{aleas.lot} (inclus)</span>
                    <span className="tabular-nums">{euros(aleas.enveloppe ?? aleas.chiffrage)}</span>
                  </li>
                )}
                {option && (
                  <li className="flex justify-between gap-2">
                    <span>{option.lot}</span>
                    <span className="tabular-nums">{euros(option.chiffrage ?? option.enveloppe)}</span>
                  </li>
                )}
              </ul>
            );
          })()}
        </>
      )}

      {aChiffrer.length > 0 && (
        <Carte titre="À chiffrer en plus" className="mt-6">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {aChiffrer.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Carte>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fiche d'un poste

type ColonneDetail =
  | 'statut'
  | 'entreprise'
  | 'devis'
  | 'facture'
  | 'paye'
  | 'datePrevue'
  | 'notes'
  | 'quantite'
  | 'unite'
  | 'puFourniture'
  | 'heuresParUnite'
  | 'metier'
  | 'tva'
  | 'hypothese';

const MESSAGES_VALIDATION: Record<string, string> = {
  montant_invalide: 'Montant invalide : saisissez un nombre positif, par exemple 1 234,50.',
  date_invalide: 'Date invalide.',
  statut_invalide: 'Statut inconnu.',
  colonne_interdite: 'Ce champ ne se modifie pas depuis l’application.',
  cle_manquante: 'Cette tâche n’a pas de poste ou de libellé : modification impossible.',
  nombre_invalide: 'Nombre invalide : saisissez un nombre positif, par exemple 12,5.',
  tva_invalide: 'TVA invalide : saisissez par exemple 10 %, 20 % ou 5,5 %.',
};

const NOMBRE_SAISIE = new Intl.NumberFormat('fr-FR', { useGrouping: false, maximumFractionDigits: 2 });

function useEnregistrer(p: Poste, maison: Maison) {
  const ecrire = useEcrire();
  /** Valide puis envoie ; renvoie un message d'erreur, ou null si c'est parti. */
  return (colonne: ColonneDetail, brut: Cellule): string | null => {
    const demande = {
      tableau: 'detail' as const,
      cle: { lot: p.lot, poste: p.poste },
      libelle: p.poste,
      colonne,
      valeur: brut,
      ...(maison === 'vente' ? { maison } : {}),
    };
    const v = validerEcriture(demande);
    if (!v.ok) return MESSAGES_VALIDATION[v.erreur] ?? 'Valeur refusée.';
    ecrire({ ...demande, valeur: v.valeur });
    return null;
  };
}

function BoutonEnregistrer({ actif, champ }: { actif: boolean; champ: string }) {
  return (
    <button
      type="submit"
      disabled={!actif}
      className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-teal-400 dark:text-slate-950"
    >
      Enregistrer<span className="sr-only"> : {champ}</span>
    </button>
  );
}

const CHAMP =
  'block min-h-11 w-full min-w-0 rounded-xl bg-white px-3 text-base ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700';

/** Un champ d'une ligne, avec son bouton « Enregistrer » ; Entrée valide aussi. */
function Champ({
  libelle,
  initial,
  actuel,
  enregistrer,
  rendu,
  empile = false,
}: {
  empile?: boolean;
  libelle: string;
  initial: string;
  actuel?: string;
  enregistrer: (v: string) => string | null;
  rendu: (props: {
    id: string;
    value: string;
    onChange: (v: string) => void;
    invalide: boolean;
    descr: string;
  }) => ReactNode;
}) {
  const id = useId();
  const [valeur, setValeur] = useState(initial);
  const [erreur, setErreur] = useState<string | null>(null);
  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    setErreur(enregistrer(valeur));
  };
  return (
    <form onSubmit={soumettre} noValidate>
      <label htmlFor={id} className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span className="font-medium">{libelle}</span>
        {actuel !== undefined && (
          <span className="text-slate-600 tabular-nums dark:text-slate-400">Enregistré : {actuel}</span>
        )}
      </label>
      <div className={empile ? 'space-y-2' : 'flex items-start gap-2'}>
        <div className="min-w-0 flex-1">
          {rendu({
            id,
            value: valeur,
            onChange: (v) => {
              setValeur(v);
              setErreur(null);
            },
            invalide: erreur !== null,
            descr: `${id}-erreur`,
          })}
        </div>
        <BoutonEnregistrer actif={valeur !== initial} champ={libelle} />
      </div>
      {erreur && (
        <p
          id={`${id}-erreur`}
          role="alert"
          className="mt-1 text-sm font-medium text-red-700 dark:text-red-300"
        >
          {erreur}
        </p>
      )}
    </form>
  );
}

function ChampMontant({
  libelle,
  valeur,
  enregistrer,
}: {
  libelle: string;
  valeur: number | null;
  enregistrer: (v: string) => string | null;
}) {
  return (
    <Champ
      libelle={libelle}
      initial={valeur === null ? '' : NOMBRE_SAISIE.format(valeur)}
      actuel={eurosExact(valeur)}
      enregistrer={enregistrer}
      rendu={({ id, value, onChange, invalide, descr }) => (
        <div className="relative">
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={invalide}
            aria-describedby={invalide ? descr : undefined}
            className={`${CHAMP} pr-8 tabular-nums`}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-500"
          >
            €
          </span>
        </div>
      )}
    />
  );
}

function SelecteurStatutTravaux({
  statut,
  onChange,
}: {
  statut: StatutTravaux | null;
  onChange: (s: StatutTravaux) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">Statut</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {STATUTS_TRAVAUX.map((s) => {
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

export function FichePoste() {
  const [params] = useSearchParams();
  const lot = params.get('lot') ?? '';
  const nom = params.get('poste') ?? '';
  const { data: m, isPending, error } = useModele();
  const idListe = useId();
  // Trouvé plus bas ; le hook a besoin d'un poste, on lui passe un substitut tant qu'il manque.
  const maison = maisonDeLAdresse(params);
  const t = m ? travauxDe(m, maison) : null;
  const p = t?.postes.find((x) => memeLot(x.lot, lot) && normaliser(x.poste) === normaliser(nom));
  const enregistrer = useEnregistrer(p ?? POSTE_VIDE, maison);
  const contexteModif = useContexteModifTravaux(maison);
  const [erreurStatut, setErreurStatut] = useState<string | null>(null);

  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;
  const retour = (
    <Link
      to={cheminListe(maison)}
      className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
    >
      ‹ Travaux{t ? ` : ${t.nom}` : ''}
    </Link>
  );
  if (!p || !t) {
    return (
      <div className="space-y-4">
        {retour}
        <Erreur message="Cette tâche n’existe plus dans le classeur des travaux." />
      </div>
    );
  }

  const entreprises = [...new Set(t.postes.map((x) => x.entreprise).filter((e): e is string => !!e))].sort(
    (a, b) => a.localeCompare(b, 'fr'),
  );
  const lecture: [string, string][] = [
    ['Quantité', p.quantite === null ? '—' : `${cellule(p.quantite)}${p.unite ? ` ${p.unite}` : ''}`],
    ['Total TTC (chiffrage)', eurosExact(p.totalTtc)],
  ];
  const unites = [
    ...new Set(['forfait', 'm²', 'ml', 'u', ...t.postes.map((x) => x.unite).filter((u): u is string => !!u)]),
  ];
  const detailChiffrage = Object.entries(p.chiffrage);
  // La clé force la remise à zéro des champs quand la valeur enregistrée change.
  const k = (v: unknown) => `${p.lot}|${p.poste}|${String(v)}`;

  return (
    <div className="space-y-4">
      {retour}
      <TitreEcran sousTitre={p.lot}>{p.poste}</TitreEcran>
      <Carte>
        <SelecteurStatutTravaux
          statut={p.statut}
          onChange={(s) => setErreurStatut(enregistrer('statut', s))}
        />
        {erreurStatut && (
          <p role="alert" className="mt-1 text-sm font-medium text-red-700 dark:text-red-300">
            {erreurStatut}
          </p>
        )}
      </Carte>
      {p.datePrevue && (
        <p className="text-sm text-slate-600 dark:text-slate-400">Prévu le {date(p.datePrevue)}</p>
      )}

      <Carte titre="Chiffrage">
        <Montants lignes={lecture} />
        {detailChiffrage.length > 0 && (
          <div className="mt-3">
            <Repliable resume="Détail du chiffrage">
              <dl className="space-y-1 whitespace-normal">
                {detailChiffrage.map(([libelle, v]) => (
                  <div key={libelle} className="flex justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-400">{libelle}</dt>
                    <dd className="tabular-nums">{valeurSelonLibelle(libelle, v)}</dd>
                  </div>
                ))}
              </dl>
            </Repliable>
          </div>
        )}
      </Carte>

      <Carte titre="Détails de la tâche">
        <div className="space-y-4">
          <Champ
            key={k(p.quantite) + 'q'}
            libelle="Quantité"
            initial={p.quantite === null ? '' : NOMBRE_SAISIE.format(p.quantite)}
            enregistrer={(v) => enregistrer('quantite', v)}
            rendu={({ id, value, onChange, invalide, descr }) => (
              <input
                id={id}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={invalide}
                aria-describedby={invalide ? descr : undefined}
                className={`${CHAMP} tabular-nums`}
              />
            )}
          />
          <Champ
            key={k(p.unite) + 'u'}
            libelle="Unité"
            initial={p.unite ?? ''}
            enregistrer={(v) => enregistrer('unite', v.trim())}
            rendu={({ id, value, onChange }) => (
              <>
                <input
                  id={id}
                  type="text"
                  list={`${idListe}-unites`}
                  autoComplete="off"
                  maxLength={40}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  className={CHAMP}
                />
                <datalist id={`${idListe}-unites`}>
                  {unites.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </>
            )}
          />
          <ChampMontant
            key={k(p.puFourniture) + 'pu'}
            libelle="Prix unitaire des fournitures HT"
            valeur={p.puFourniture}
            enregistrer={(v) => enregistrer('puFourniture', v)}
          />
          <Champ
            key={k(p.heuresParUnite) + 'h'}
            libelle="Heures de main-d’œuvre par unité"
            initial={p.heuresParUnite === null ? '' : NOMBRE_SAISIE.format(p.heuresParUnite)}
            enregistrer={(v) => enregistrer('heuresParUnite', v)}
            rendu={({ id, value, onChange, invalide, descr }) => (
              <input
                id={id}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={invalide}
                aria-describedby={invalide ? descr : undefined}
                className={`${CHAMP} tabular-nums`}
              />
            )}
          />
          <Champ
            key={k(p.metier) + 'm'}
            libelle="Métier (taux horaire de l’onglet « Taux »)"
            initial={p.metier ?? ''}
            enregistrer={(v) => enregistrer('metier', v)}
            rendu={({ id, value, onChange }) =>
              t.metiers.length > 0 ? (
                <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={CHAMP}>
                  <option value="">Aucun (pas de main-d’œuvre)</option>
                  {[...new Set([...t.metiers, ...(p.metier ? [p.metier] : [])])].map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  type="text"
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  className={CHAMP}
                />
              )
            }
          />
          <Champ
            key={k(p.tva) + 't'}
            libelle="TVA"
            initial={p.tva === null ? '' : String(p.tva)}
            enregistrer={(v) => enregistrer('tva', v)}
            rendu={({ id, value, onChange }) => (
              <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={CHAMP}>
                <option value="">Non renseignée</option>
                {[...new Set([...TAUX_TVA, ...(p.tva !== null ? [p.tva] : [])])].map((x) => (
                  <option key={x} value={String(x)}>
                    {pourcent(x)}
                  </option>
                ))}
              </select>
            )}
          />
          <Champ
            key={k(p.hypothese) + 'hy'}
            libelle="Hypothèse"
            initial={p.hypothese ?? ''}
            empile
            enregistrer={(v) => enregistrer('hypothese', v)}
            rendu={({ id, value, onChange }) => (
              <textarea
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                rows={2}
                maxLength={2000}
                className="block w-full rounded-xl bg-white p-3 text-base ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
              />
            )}
          />
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
          Le total TTC se recalcule dans le classeur après l’envoi.
        </p>
      </Carte>

      <Carte titre="Suivi">
        <div className="space-y-4">
          <Champ
            key={k(p.entreprise)}
            libelle="Entreprise (ou « nous-mêmes »)"
            initial={p.entreprise ?? ''}
            enregistrer={(v) => enregistrer('entreprise', v.trim())}
            rendu={({ id, value, onChange, invalide, descr }) => (
              <>
                <input
                  id={id}
                  type="text"
                  list={idListe}
                  autoComplete="off"
                  maxLength={2000}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  aria-invalid={invalide}
                  aria-describedby={invalide ? descr : undefined}
                  className={CHAMP}
                />
                <datalist id={idListe}>
                  {entreprises.map((e) => (
                    <option key={e} value={e} />
                  ))}
                </datalist>
              </>
            )}
          />
          <ChampMontant
            key={k(p.devis) + 'd'}
            libelle="Devis retenu TTC"
            valeur={p.devis}
            enregistrer={(v) => enregistrer('devis', v)}
          />
          <ChampMontant
            key={k(p.facture) + 'f'}
            libelle="Facturé TTC"
            valeur={p.facture}
            enregistrer={(v) => enregistrer('facture', v)}
          />
          <ChampMontant
            key={k(p.paye) + 'p'}
            libelle="Payé TTC"
            valeur={p.paye}
            enregistrer={(v) => enregistrer('paye', v)}
          />
          <Champ
            key={k(p.datePrevue)}
            libelle="Date prévue"
            initial={p.datePrevue ?? ''}
            actuel={date(p.datePrevue)}
            enregistrer={(v) => enregistrer('datePrevue', v)}
            rendu={({ id, value, onChange, invalide, descr }) => (
              <input
                id={id}
                type="date"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={invalide}
                aria-describedby={invalide ? descr : undefined}
                className={CHAMP}
              />
            )}
          />
        </div>
      </Carte>

      <Carte titre="Notes de suivi">
        <Champ
          key={k(p.notes)}
          libelle="Notes"
          initial={p.notes ?? ''}
          empile
          enregistrer={(v) => enregistrer('notes', v)}
          rendu={({ id, value, onChange }) => (
            <textarea
              id={id}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              rows={4}
              maxLength={2000}
              className="block w-full rounded-xl bg-white p-3 text-base ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
            />
          )}
        />
      </Carte>

      <PiecesTache cat={idCategorieTache({ maison, lot: p.lot, poste: p.poste })} />

      <GestionTache key={`${p.lot}|${p.poste}`} p={p} maison={maison} contexte={contexteModif.data ?? null} />
    </div>
  );
}

const POSTE_VIDE: Poste = {
  ligne: 0,
  lot: '',
  poste: '',
  quantite: null,
  unite: null,
  totalTtc: null,
  metier: null,
  puFourniture: null,
  heuresParUnite: null,
  tva: null,
  hypothese: null,
  statut: null,
  statutBrut: null,
  entreprise: null,
  devis: null,
  facture: null,
  paye: null,
  datePrevue: null,
  notes: null,
  chiffrage: {},
};
