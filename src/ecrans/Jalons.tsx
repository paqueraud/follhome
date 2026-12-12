// Jalons : liste chronologique, puis fiche détaillée avec changement de statut.
import { Link, useParams } from 'react-router-dom';
import { BoutonAjouter } from '../composants/BoutonAjouter.tsx';
import { Carte, Chargement, Erreur, Repliable, TitreEcran } from '../composants/Base.tsx';
import { NoteJourOuvre, TexteEcheance } from '../composants/Echeance.tsx';
import { IconeAlerte, IconeChevron } from '../composants/Icones.tsx';
import { CaseFait, PastilleStatut, SelecteurStatut } from '../composants/Statut.tsx';
import { date } from '../composants/format.ts';
import { useModele } from '../data/donnees.ts';
import { useEcrire } from '../data/ecritures.ts';
import type { Statut } from '../noyau/cellules.ts';
import type { Jalon } from '../noyau/modele.ts';
import { avancement } from '../noyau/urgences.ts';

function useChangerStatut() {
  const ecrire = useEcrire();
  return (j: Jalon, statut: Statut) =>
    ecrire({ tableau: 'jalons', cle: { n: j.n }, libelle: j.libelle, colonne: 'statut', valeur: statut });
}

function trierParDate(a: Jalon, b: Jalon) {
  if (a.date && b.date) return a.date.localeCompare(b.date);
  if (a.date) return -1;
  if (b.date) return 1;
  return a.n.localeCompare(b.n, 'fr', { numeric: true });
}

export function ListeJalons() {
  const { data: m, isPending, error } = useModele();
  const changer = useChangerStatut();
  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;
  const a = avancement(m.jalons.map((j) => j.statut));
  const jalons = [...m.jalons].sort(trierParDate);
  return (
    <div>
      <TitreEcran sousTitre={`${a.fermes} faits sur ${a.total}`}>Jalons</TitreEcran>
      <ul className="space-y-2">
        {jalons.map((j) => (
          <li
            key={j.n}
            className="flex items-center gap-1 rounded-xl bg-white py-1 pr-2 pl-1 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
          >
            <CaseFait statut={j.statut} libelle={j.libelle} onChange={(s) => changer(j, s)} />
            <Link
              to={`/jalons/${encodeURIComponent(j.n)}`}
              className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2"
            >
              <span className="min-w-0 flex-1">
                <span
                  className={`block leading-snug font-medium ${j.statut === 'Fait' || j.statut === 'Sans objet' ? 'text-slate-500 line-through dark:text-slate-400' : ''}`}
                >
                  {j.libelle}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <TexteEcheance iso={j.date} statut={j.statut} />
                  {j.statut === 'En cours' && <PastilleStatut statut={j.statut} brut={j.statutBrut} />}
                  {j.avertissement && (
                    <IconeAlerte
                      className="text-orange-700 dark:text-orange-300"
                      titre="Avertissement de cohérence"
                    />
                  )}
                </span>
              </span>
              <IconeChevron className="shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
      <BoutonAjouter type="jalon" />
    </div>
  );
}

export function FicheJalon() {
  const { n } = useParams();
  const { data: m, isPending, error } = useModele();
  const changer = useChangerStatut();
  if (!m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;
  const j = m.jalons.find((x) => x.n === n);
  if (!j) return <Erreur message="Ce jalon n’existe plus dans le classeur." />;
  return (
    <div className="space-y-4">
      <Link
        to="/jalons"
        className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
      >
        ‹ Jalons
      </Link>
      <TitreEcran sousTitre={`Jalon n° ${j.n}`}>{j.libelle}</TitreEcran>
      <Carte>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-slate-600 dark:text-slate-400">Date</dt>
            <dd className="mt-0.5">
              <TexteEcheance iso={j.date} statut={j.statut} />
            </dd>
          </div>
          <NoteJourOuvre iso={j.date} />
          <div>
            <dt className="text-slate-600 dark:text-slate-400">Responsable</dt>
            <dd className="mt-0.5">{j.responsable ?? '—'}</dd>
          </div>
          {j.regle && (
            <div>
              <dt className="text-slate-600 dark:text-slate-400">Règle ou délai à respecter</dt>
              <dd className="mt-0.5">{j.regle}</dd>
            </div>
          )}
        </dl>
        {j.avertissement && (
          <p className="mt-3 flex gap-2 rounded-xl bg-orange-50 p-3 text-sm text-orange-900 dark:bg-orange-950 dark:text-orange-100">
            <IconeAlerte className="mt-0.5 shrink-0" />
            <span>
              <strong>Contrôle de cohérence :</strong> {j.avertissement}
            </span>
          </p>
        )}
      </Carte>
      <Carte>
        <SelecteurStatut statut={j.statut} onChange={(s) => changer(j, s)} />
        {!j.statut && j.statutBrut && (
          <p className="mt-2 text-sm text-amber-800">
            Statut actuel non reconnu dans le classeur : « {j.statutBrut} ».
          </p>
        )}
      </Carte>
      {j.commentFaire && <Repliable resume="Comment faire">{j.commentFaire}</Repliable>}
      {j.date && (
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Date calculée par le classeur ({date(j.date)}).
        </p>
      )}
    </div>
  );
}
