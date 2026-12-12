// Points de vigilance : classés par échéance, avec le risque, la parade et le statut.
import { useState } from 'react';
import { BoutonAjouter } from '../composants/BoutonAjouter.tsx';
import { Chargement, Erreur, Repliable, TitreEcran } from '../composants/Base.tsx';
import { NoteJourOuvre, TexteEcheance } from '../composants/Echeance.tsx';
import { PastilleStatut, SelecteurStatut } from '../composants/Statut.tsx';
import { useModele } from '../data/donnees.ts';
import { useEcrire } from '../data/ecritures.ts';
import { estOuvert } from '../noyau/cellules.ts';
import type { PointVigilance } from '../noyau/modele.ts';

function trier(a: PointVigilance, b: PointVigilance) {
  const oa = estOuvert(a.statut) ? 0 : 1;
  const ob = estOuvert(b.statut) ? 0 : 1;
  if (oa !== ob) return oa - ob;
  if (a.echeance && b.echeance) return a.echeance.localeCompare(b.echeance);
  return a.echeance ? -1 : b.echeance ? 1 : 0;
}

export default function Vigilance() {
  const { data: m, isPending, error } = useModele();
  const ecrire = useEcrire();
  const [ouvert, setOuvert] = useState<string | null>(null);
  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;
  const points = [...m.vigilance].sort(trier);
  const actifs = points.filter((p) => estOuvert(p.statut)).length;
  return (
    <div>
      <TitreEcran sousTitre={`${actifs} points à surveiller`}>Vigilance</TitreEcran>
      <ul className="space-y-2">
        {points.map((p) => (
          <li
            key={p.n}
            className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
          >
            <div className="flex items-start justify-between gap-2">
              <p
                className={`leading-snug font-medium ${!estOuvert(p.statut) ? 'text-slate-500 line-through' : ''}`}
              >
                {p.libelle}
              </p>
              <PastilleStatut statut={p.statut} brut={p.statutBrut} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <TexteEcheance iso={p.echeance} statut={p.statut} />
              {p.qui && <span>· {p.qui}</span>}
            </div>
            <div className="mt-1">
              <NoteJourOuvre iso={p.echeance} />
            </div>
            <div className="mt-3 space-y-2">
              {p.risque && <Repliable resume="Risque si on le rate">{p.risque}</Repliable>}
              {p.parade && <Repliable resume="Parade">{p.parade}</Repliable>}
            </div>
            {ouvert === p.n ? (
              <div className="mt-3">
                <SelecteurStatut
                  statut={p.statut}
                  onChange={(s) => {
                    ecrire({
                      tableau: 'vigilance',
                      cle: { n: p.n },
                      libelle: p.libelle,
                      colonne: 'statut',
                      valeur: s,
                    });
                    setOuvert(null);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setOuvert(p.n)}
                className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
              >
                Changer le statut
              </button>
            )}
          </li>
        ))}
      </ul>
      <BoutonAjouter type="vigilance" />
    </div>
  );
}
