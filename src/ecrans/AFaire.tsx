// À faire : démarches regroupées par catégorie, cochables, avec la fiche issue de « Planification ».
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BoutonAjouter } from '../composants/BoutonAjouter.tsx';
import { BarreProgression, Carte, Chargement, Erreur, Repliable, TitreEcran } from '../composants/Base.tsx';
import { NoteJourOuvre, TexteEcheance } from '../composants/Echeance.tsx';
import { IconeChevron } from '../composants/Icones.tsx';
import { CaseFait, SelecteurStatut } from '../composants/Statut.tsx';
import { date } from '../composants/format.ts';
import { useModele } from '../data/donnees.ts';
import { useEcrire } from '../data/ecritures.ts';
import { estOuvert, type Statut } from '../noyau/cellules.ts';
import type { Demarche } from '../noyau/modele.ts';
import { avancement } from '../noyau/urgences.ts';

function useActions() {
  const ecrire = useEcrire();
  return {
    statut: (d: Demarche, valeur: Statut) =>
      ecrire({ tableau: 'aFaire', cle: { n: d.n }, libelle: d.libelle, colonne: 'statut', valeur }),
    notes: (d: Demarche, valeur: string) =>
      ecrire({ tableau: 'aFaire', cle: { n: d.n }, libelle: d.libelle, colonne: 'notes', valeur }),
  };
}

export function ListeAFaire() {
  const { data: m, isPending, error } = useModele();
  const actions = useActions();
  const [masquerFaits, setMasquerFaits] = useState(false);
  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;

  const categories = new Map<string, Demarche[]>();
  for (const d of m.demarches) {
    const c = d.categorie ?? 'Sans catégorie';
    categories.set(c, [...(categories.get(c) ?? []), d]);
  }
  const a = avancement(m.demarches.map((d) => d.statut));

  return (
    <div>
      <TitreEcran sousTitre={`${a.fermes} faites sur ${a.total}`}>À faire</TitreEcran>
      <label className="mb-3 flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          className="size-5 accent-teal-700"
          checked={masquerFaits}
          onChange={(e) => setMasquerFaits(e.target.checked)}
        />
        Masquer les démarches faites
      </label>
      <div className="space-y-3">
        {[...categories.entries()].map(([categorie, liste]) => {
          const av = avancement(liste.map((d) => d.statut));
          const visibles = masquerFaits ? liste.filter((d) => estOuvert(d.statut)) : liste;
          return (
            <details
              key={categorie}
              open={liste.some((d) => estOuvert(d.statut))}
              className="group rounded-2xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
            >
              <summary className="flex min-h-14 cursor-pointer list-none flex-col justify-center gap-1.5 px-4 py-2">
                <span className="flex items-center justify-between gap-2 font-semibold">
                  {categorie}
                  <span className="text-sm font-normal text-slate-600 tabular-nums dark:text-slate-400">
                    {av.fermes}/{av.total}
                  </span>
                </span>
                <BarreProgression part={av.part} libelle={`Avancement : ${categorie}`} />
              </summary>
              <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                {visibles.map((d) => (
                  <li key={d.n} className="flex items-center gap-1 py-1 pr-2 pl-1">
                    <CaseFait statut={d.statut} libelle={d.libelle} onChange={(s) => actions.statut(d, s)} />
                    <Link
                      to={`/a-faire/${encodeURIComponent(d.n)}`}
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2"
                    >
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block leading-snug ${!estOuvert(d.statut) ? 'text-slate-500 line-through dark:text-slate-400' : 'font-medium'}`}
                        >
                          {d.libelle}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                          <TexteEcheance iso={d.dateCible} statut={d.statut} />
                          {d.responsable && <span>· {d.responsable}</span>}
                          {d.statut === 'En cours' && <span>· en cours</span>}
                        </span>
                      </span>
                      <IconeChevron className="shrink-0 text-slate-400" />
                    </Link>
                  </li>
                ))}
                {visibles.length === 0 && (
                  <li className="px-4 py-3 text-sm">Tout est fait dans cette catégorie.</li>
                )}
              </ul>
            </details>
          );
        })}
      </div>
      <BoutonAjouter type="demarche" />
    </div>
  );
}

function Notes({ d, enregistrer }: { d: Demarche; enregistrer: (v: string) => void }) {
  const [texte, setTexte] = useState(d.notes ?? '');
  const modifie = texte !== (d.notes ?? '');
  return (
    <Carte titre="Notes">
      <textarea
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        rows={4}
        maxLength={2000}
        aria-label="Notes"
        className="block w-full rounded-xl bg-white p-3 text-sm ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
      />
      <button
        type="button"
        disabled={!modifie}
        onClick={() => enregistrer(texte)}
        className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-teal-400 dark:text-slate-950"
      >
        Enregistrer les notes
      </button>
    </Carte>
  );
}

export function FicheDemarche() {
  const { n } = useParams();
  const { data: m, isPending, error } = useModele();
  const actions = useActions();
  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;
  const d = m.demarches.find((x) => x.n === n);
  if (!d) return <Erreur message="Cette démarche n’existe plus dans le classeur." />;
  const lignes: [string, string | null][] = [
    ['Responsable', d.responsable],
    ['Avec qui', d.avecQui],
    ['Repère', d.repere],
  ];
  return (
    <div className="space-y-4">
      <Link
        to="/a-faire"
        className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
      >
        ‹ À faire
      </Link>
      <TitreEcran sousTitre={`${d.categorie ?? ''} · n° ${d.n}`}>{d.libelle}</TitreEcran>
      <Carte>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-slate-600 dark:text-slate-400">Date cible</dt>
            <dd className="mt-0.5">
              <TexteEcheance iso={d.dateCible} statut={d.statut} />
            </dd>
          </div>
          <NoteJourOuvre iso={d.dateCible} />
          {lignes
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt className="text-slate-600 dark:text-slate-400">{k}</dt>
                <dd className="mt-0.5">{v}</dd>
              </div>
            ))}
          {d.faitLe && (
            <div>
              <dt className="text-slate-600 dark:text-slate-400">Fait le</dt>
              <dd className="mt-0.5">{date(d.faitLe)}</dd>
            </div>
          )}
        </dl>
      </Carte>
      <Carte>
        <SelecteurStatut statut={d.statut} onChange={(s) => actions.statut(d, s)} />
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
          Passer à « Fait » renseigne « Fait le » avec la date du jour.
        </p>
      </Carte>
      {d.commentFaire && <Repliable resume="Comment faire">{d.commentFaire}</Repliable>}
      {d.impact && <Repliable resume="Impact si ce n’est pas fait à temps">{d.impact}</Repliable>}
      <Notes key={`${d.n}-${d.notes ?? ''}`} d={d} enregistrer={(v) => actions.notes(d, v)} />
    </div>
  );
}
