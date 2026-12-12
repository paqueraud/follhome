// Recherche : un champ, des résultats à la frappe, regroupés par type. Le terme vit dans « ?q= ».
import { useDeferredValue, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Carte, Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { IconeLoupe } from '../composants/Icones.tsx';
import { useModele } from '../data/donnees.ts';
import { LONGUEUR_MIN, rechercher, type Segment } from './recherche-moteur.ts';

function Texte({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((s, k) =>
        s.marque ? (
          <mark
            key={k}
            className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-700/70 dark:text-white"
          >
            {s.texte}
          </mark>
        ) : (
          <span key={k}>{s.texte}</span>
        ),
      )}
    </>
  );
}

function pluriel(n: number, un: string, plusieurs: string) {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

export default function Recherche() {
  const { data: m, isPending, error } = useModele();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const qDiffere = useDeferredValue(q);
  const reponse = useMemo(() => (m ? rechercher(m, qDiffere) : null), [m, qDiffere]);

  return (
    <div>
      <TitreEcran>Recherche</TitreEcran>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="mb-4">
        <label htmlFor="champ-recherche" className="sr-only">
          Rechercher
        </label>
        <div className="relative">
          <IconeLoupe className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-500" />
          <input
            id="champ-recherche"
            type="search"
            autoFocus
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Notaire, diagnostic, assurance…"
            value={q}
            onChange={(e) => {
              const v = e.target.value;
              setParams(v ? { q: v } : {}, { replace: true });
            }}
            className="min-h-12 w-full rounded-2xl bg-white py-2 pr-3 pl-10 text-base ring-1 ring-slate-300 outline-none focus:ring-2 focus:ring-teal-600 dark:bg-slate-900 dark:ring-slate-700 dark:focus:ring-teal-400"
          />
        </div>
      </form>

      {!m ? (
        isPending && !error ? (
          <Chargement />
        ) : (
          <Erreur message={error?.message ?? ''} />
        )
      ) : !reponse || reponse.tropCourt ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Tapez au moins {LONGUEUR_MIN} caractères pour chercher dans les jalons, démarches, points de
          vigilance, conseils, travaux et finances.
        </p>
      ) : reponse.total === 0 ? (
        <Carte>
          <p role="status">Aucun résultat pour « {qDiffere.trim()} ».</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Essayez un mot plus court ou une autre orthographe.
          </p>
        </Carte>
      ) : (
        <div className="space-y-5">
          <p role="status" className="text-sm text-slate-600 dark:text-slate-400">
            {pluriel(reponse.total, 'résultat', 'résultats')}
          </p>
          {reponse.groupes.map((g) => (
            <section key={g.type} aria-labelledby={`groupe-${g.type}`}>
              <h2
                id={`groupe-${g.type}`}
                className="mb-2 flex items-baseline justify-between text-lg font-semibold"
              >
                {g.libelle}
                <span className="text-sm font-normal text-slate-600 tabular-nums dark:text-slate-400">
                  {g.total}
                </span>
              </h2>
              <ul className="divide-y divide-slate-100 rounded-2xl bg-white ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
                {g.resultats.map((r) => (
                  <li key={r.id}>
                    <Link to={r.lien} className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2">
                      <span className="leading-snug font-medium">
                        <Texte segments={r.titre} />
                      </span>
                      {r.contexte && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">{r.contexte}</span>
                      )}
                      {r.passage && (
                        <span className="text-sm break-words text-slate-700 dark:text-slate-300">
                          <span className="font-medium">{r.passage.champ} : </span>
                          <Texte segments={r.passage.segments} />
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
              {g.total > g.resultats.length && (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  et {pluriel(g.total - g.resultats.length, 'autre', 'autres')} : précisez la recherche.
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
