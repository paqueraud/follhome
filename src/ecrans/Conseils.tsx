// Conseils : astuces groupées par thème (statut modifiable) puis idées de l'onglet « Divers ».
import { useState } from 'react';
import {
  BarreProgression,
  Carte,
  Chargement,
  Erreur,
  Pastille,
  Repliable,
  TitreEcran,
} from '../composants/Base.tsx';
import { CaseFait, PastilleStatut, SelecteurStatut } from '../composants/Statut.tsx';
import { useModele } from '../data/donnees.ts';
import { useEcrire } from '../data/ecritures.ts';
import { estOuvert, type Statut } from '../noyau/cellules.ts';
import type { Astuce, Idee } from '../noyau/modele.ts';
import { avancement } from '../noyau/urgences.ts';
import { sansAccents } from './recherche-moteur.ts';

/** Texte à afficher, ou null pour une cellule vide ou un simple tiret. */
function utile(t: string | null): string | null {
  if (!t) return null;
  return /^[\s—–-]*$/.test(t) ? null : t;
}

/** Rang d'une priorité : haute d'abord, puis moyenne, basse, inconnue, vide. */
function rangPriorite(p: string | null): number {
  if (!p) return 99;
  const t = sansAccents(p);
  const n = Number(t.replace(',', '.'));
  if (t !== '' && Number.isFinite(n)) return n;
  if (/^(tres haute|urgent|critique)/.test(t)) return -1;
  if (/^(haute|elevee|forte|important)/.test(t)) return 0;
  if (/^(moyen|normal)/.test(t)) return 1;
  if (/^(basse|faible|plus tard)/.test(t)) return 2;
  return 50;
}

const STYLE_PRIORITE = [
  'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
  'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
];

function styleDe(p: string): string {
  const r = rangPriorite(p);
  return STYLE_PRIORITE[Math.max(0, Math.min(2, r))] ?? '';
}

function LigneAstuce({ a, onStatut }: { a: Astuce; onStatut: (s: Statut) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const commentFaire = utile(a.commentFaire);
  const vigilance = utile(a.vigilance);
  return (
    <li className="py-2 pr-3 pl-1">
      <div className="flex items-start gap-1">
        <CaseFait statut={a.statut} libelle={a.libelle} onChange={onStatut} />
        <div className="min-w-0 flex-1 pt-2.5">
          <div className="flex items-start justify-between gap-2">
            <p
              className={`leading-snug ${!estOuvert(a.statut) ? 'text-slate-500 line-through dark:text-slate-400' : 'font-medium'}`}
            >
              {a.libelle}
            </p>
            <PastilleStatut statut={a.statut} brut={a.statutBrut} />
          </div>
          {(utile(a.quand) || utile(a.gain)) && (
            <dl className="mt-1 space-y-0.5 text-sm text-slate-600 dark:text-slate-400">
              {utile(a.quand) && (
                <div>
                  <dt className="inline font-medium">Quand : </dt>
                  <dd className="inline">{a.quand}</dd>
                </div>
              )}
              {utile(a.gain) && (
                <div>
                  <dt className="inline font-medium">Gain possible : </dt>
                  <dd className="inline">{a.gain}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </div>
      <div className="mt-2 space-y-2 pl-12">
        {commentFaire && <Repliable resume="Comment faire concrètement">{commentFaire}</Repliable>}
        {vigilance && <Repliable resume="Vigilance">{vigilance}</Repliable>}
        {ouvert ? (
          <SelecteurStatut
            statut={a.statut}
            libelle={`Statut : ${a.libelle}`}
            onChange={(s) => {
              onStatut(s);
              setOuvert(false);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setOuvert(true)}
            className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
          >
            Changer le statut
          </button>
        )}
      </div>
    </li>
  );
}

function CarteIdee({ i }: { i: Idee }) {
  const pourquoi = utile(i.pourquoi);
  const comment = utile(i.comment);
  return (
    <li className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-start justify-between gap-2">
        <p className="leading-snug font-medium">{i.libelle}</p>
        {i.priorite && <Pastille className={styleDe(i.priorite)}>{i.priorite}</Pastille>}
      </div>
      {i.theme && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{i.theme}</p>}
      {(pourquoi || comment) && (
        <div className="mt-3 space-y-2">
          {pourquoi && <Repliable resume="Pourquoi">{pourquoi}</Repliable>}
          {comment && <Repliable resume="Comment s’y prendre">{comment}</Repliable>}
        </div>
      )}
    </li>
  );
}

export default function Conseils() {
  const { data: m, isPending, error } = useModele();
  const ecrire = useEcrire();
  const [masquerFaits, setMasquerFaits] = useState(false);
  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;

  const themes = new Map<string, Astuce[]>();
  for (const a of m.astuces) {
    const t = a.theme ?? 'Sans thème';
    themes.set(t, [...(themes.get(t) ?? []), a]);
  }
  const av = avancement(m.astuces.map((a) => a.statut));
  const idees = m.idees
    .map((i, k) => ({ i, k }))
    .sort((x, y) => rangPriorite(x.i.priorite) - rangPriorite(y.i.priorite) || x.k - y.k)
    .map(({ i }) => i);

  const changer = (a: Astuce, valeur: Statut) =>
    ecrire({ tableau: 'astuces', cle: { n: a.n }, libelle: a.libelle, colonne: 'statut', valeur });

  return (
    <div>
      <TitreEcran sousTitre={`${av.fermes} astuces faites sur ${av.total}`}>Conseils</TitreEcran>
      <label className="mb-3 flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          className="size-5 accent-teal-700"
          checked={masquerFaits}
          onChange={(e) => setMasquerFaits(e.target.checked)}
        />
        Masquer ce qui est fait
      </label>

      <section aria-labelledby="titre-astuces" className="mb-6">
        <h2 id="titre-astuces" className="mb-2 text-lg font-semibold">
          Astuces
        </h2>
        {m.astuces.length === 0 ? (
          <Carte>
            <p className="text-sm text-slate-600 dark:text-slate-400">Aucune astuce dans le classeur.</p>
          </Carte>
        ) : (
          <div className="space-y-3">
            {[...themes.entries()].map(([theme, liste]) => {
              const a = avancement(liste.map((x) => x.statut));
              const visibles = masquerFaits ? liste.filter((x) => estOuvert(x.statut)) : liste;
              return (
                <details
                  key={theme}
                  open={liste.some((x) => estOuvert(x.statut))}
                  className="group rounded-2xl bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
                >
                  <summary className="flex min-h-14 cursor-pointer list-none flex-col justify-center gap-1.5 px-4 py-2">
                    <span className="flex items-center justify-between gap-2 font-semibold">
                      {theme}
                      <span className="text-sm font-normal text-slate-600 tabular-nums dark:text-slate-400">
                        {a.fermes}/{a.total}
                      </span>
                    </span>
                    <BarreProgression part={a.part} libelle={`Avancement : ${theme}`} />
                  </summary>
                  {visibles.length === 0 ? (
                    <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      Tout est fait dans ce thème.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                      {visibles.map((x) => (
                        <LigneAstuce key={x.n} a={x} onStatut={(s) => changer(x, s)} />
                      ))}
                    </ul>
                  )}
                </details>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="titre-idees">
        <h2 id="titre-idees" className="mb-2 text-lg font-semibold">
          Idées et recommandations
        </h2>
        {idees.length === 0 ? (
          <Carte>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Aucune idée dans l’onglet « Divers ».
            </p>
          </Carte>
        ) : (
          <ul className="space-y-2">
            {idees.map((i) => (
              <CarteIdee key={i.n} i={i} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
