// Tableau de bord : l'essentiel en quelques secondes.
import { Link } from 'react-router-dom';
import { BarreProgression, Carte, Chargement, Erreur, Pastille, Repliable } from '../composants/Base.tsx';
import { IconeAlerte, IconeChevron, IconeCoche } from '../composants/Icones.tsx';
import { LigneEcheance } from '../composants/LigneEcheance.tsx';
import { date, dateCourte, ecartEnClair, euros, montant, pourcent } from '../composants/format.ts';
import { STYLE_NIVEAU } from '../composants/niveaux.ts';
import { useModele } from '../data/donnees.ts';
import { aujourdhuiParis } from '../data/temps.ts';
import { enNombre, type Cellule } from '../noyau/cellules.ts';
import { normaliser } from '../noyau/libelles.ts';
import type { Modele } from '../noyau/modele.ts';
import { avancement, echeancesCritiques, elementsSuivis, prochaineEtape } from '../noyau/urgences.ts';

const MAX_CRITIQUES = 8;

function Verdict({ libelle, valeur }: { libelle: string; valeur: Cellule }) {
  const ok = normaliser(valeur) === 'ok';
  const connu = valeur !== null;
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-slate-700 dark:text-slate-300">{libelle}</span>
      {connu ? (
        <Pastille
          className={
            ok
              ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
              : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
          }
        >
          {ok ? <IconeCoche /> : <IconeAlerte />}
          {String(valeur)}
        </Pastille>
      ) : (
        <span className="text-sm">—</span>
      )}
    </div>
  );
}

function Chiffre({ libelle, valeur, note }: { libelle: string; valeur: string; note?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <p className="text-xs text-slate-600 dark:text-slate-400">{libelle}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{valeur}</p>
      {note && <p className="text-xs text-slate-600 dark:text-slate-400">{note}</p>}
    </div>
  );
}

function ChiffresCles({ m }: { m: Modele }) {
  const c = m.chiffres;
  const endettement = enNombre(c.tauxEndettementRelais?.b ?? null);
  return (
    <Carte titre="Le crédit">
      <div className="space-y-2">
        <Verdict libelle="Passe pendant le relais" valeur={c.creditPendantRelais?.b ?? null} />
        <Verdict libelle="Passe après la vente" valeur={c.creditApresVente?.b ?? null} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Chiffre
          libelle="Mensualité pendant le relais"
          valeur={montant(c.mensualiteRelais?.b)}
          {...(endettement !== null ? { note: `endettement ${pourcent(endettement)}` } : {})}
        />
        <Chiffre libelle="Mensualité après la vente" valeur={montant(c.mensualiteApresVente?.b)} />
        <Chiffre libelle="Coût total du crédit" valeur={montant(c.coutCredit?.b)} />
        <Chiffre libelle="Coût du prêt relais" valeur={montant(c.coutRelais?.b)} />
      </div>
    </Carte>
  );
}

function ProchaineEtape({ m, aujourdhui }: { m: Modele; aujourdhui: string }) {
  const e = prochaineEtape(m.jalons, aujourdhui);
  if (!e) {
    return (
      <Carte titre="Prochaine étape">
        <p className="text-sm">Tous les jalons sont faits.</p>
      </Carte>
    );
  }
  const style = STYLE_NIVEAU[e.niveau];
  return (
    <Carte titre="Prochaine étape">
      <p className="text-lg leading-snug font-semibold">{e.libelle}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <Pastille className={style.pastille}>{ecartEnClair(e.ecart)}</Pastille>
        <span>{date(e.date)}</span>
        {e.qui && <span className="text-slate-600 dark:text-slate-400">· {e.qui}</span>}
      </div>
      {e.decalage && (
        <p className="mt-2 text-sm">
          Tombe un jour non ouvré ({e.decalage}) : à faire au plus tard le {dateCourte(e.dateAction)}.
        </p>
      )}
      {e.avertissement && (
        <p className="mt-2 flex gap-1.5 text-sm text-orange-900 dark:text-orange-200">
          <IconeAlerte className="mt-0.5 shrink-0" />
          {e.avertissement}
        </p>
      )}
      {e.commentFaire && (
        <div className="mt-3">
          <Repliable resume="Comment faire">{e.commentFaire}</Repliable>
        </div>
      )}
    </Carte>
  );
}

function Critiques({ m, aujourdhui }: { m: Modele; aujourdhui: string }) {
  const liste = echeancesCritiques(elementsSuivis(m), aujourdhui);
  const retards = liste.filter((e) => e.niveau === 'retard').length;
  return (
    <Carte
      titre={`Échéances critiques (${liste.length})`}
      action={
        liste.length > MAX_CRITIQUES && (
          <Link
            to="/echeances"
            className="flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
          >
            Tout voir
          </Link>
        )
      }
    >
      {retards > 0 && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200">
          <IconeAlerte />
          {retards === 1 ? '1 élément en retard' : `${retards} éléments en retard`}
        </p>
      )}
      {liste.length === 0 ? (
        <p className="text-sm">Rien d’urgent dans les 30 prochains jours.</p>
      ) : (
        <ul className="space-y-2">
          {liste.slice(0, MAX_CRITIQUES).map((e) => (
            <LigneEcheance key={`${e.type}-${e.n}`} e={e} />
          ))}
        </ul>
      )}
      {liste.length > MAX_CRITIQUES && (
        <Link
          to="/echeances"
          className="mt-3 flex min-h-11 items-center justify-center gap-1 rounded-xl bg-slate-100 text-sm font-medium dark:bg-slate-800"
        >
          Voir les {liste.length - MAX_CRITIQUES} autres <IconeChevron />
        </Link>
      )}
    </Carte>
  );
}

function Avancement({ m }: { m: Modele }) {
  const jalons = avancement(m.jalons.map((j) => j.statut));
  const demarches = avancement(m.demarches.map((d) => d.statut));
  return (
    <Carte titre="Avancement">
      {[
        { libelle: 'Jalons', a: jalons, lien: '/jalons' },
        { libelle: 'Démarches', a: demarches, lien: '/a-faire' },
      ].map(({ libelle, a, lien }) => (
        <Link key={libelle} to={lien} className="block py-2">
          <div className="mb-1.5 flex justify-between text-sm">
            <span>{libelle}</span>
            <span className="tabular-nums">
              {a.fermes} sur {a.total} · {pourcent(a.part)}
            </span>
          </div>
          <BarreProgression part={a.part} libelle={`Avancement des ${libelle.toLowerCase()}`} />
        </Link>
      ))}
    </Carte>
  );
}

function Budget({ m }: { m: Modele }) {
  const total = m.travaux.lots.find((l) => l.genre === 'total');
  const resume = (debut: string) =>
    enNombre(
      m.travaux.resume.find((r) => normaliser(r.libelle).startsWith(normaliser(debut)))?.valeur ?? null,
    );
  const lignes = [
    { libelle: 'Enveloppe', valeur: resume('Enveloppe') ?? total?.enveloppe ?? null },
    { libelle: 'Chiffrage', valeur: resume('Chiffrage') ?? total?.chiffrage ?? null },
    { libelle: 'Devis retenus', valeur: resume('Devis retenus') ?? total?.devis ?? null },
    { libelle: 'Facturé', valeur: resume('Facturé') ?? total?.facture ?? null },
  ];
  return (
    <Carte titre="Budget des travaux">
      <div className="grid grid-cols-2 gap-2">
        {lignes.map((l) => (
          <Chiffre key={l.libelle} libelle={l.libelle} valeur={euros(l.valeur)} />
        ))}
      </div>
    </Carte>
  );
}

export default function TableauDeBord() {
  const { data: m, isPending, error } = useModele();
  const aujourdhui = aujourdhuiParis();
  // Les données gardées restent affichées même si l'actualisation échoue (hors connexion).
  if (!m)
    return isPending && !error ? (
      <Chargement />
    ) : (
      <Erreur message={`Lecture impossible : ${error?.message ?? ''}`} />
    );
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Tableau de bord</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {dateCourte(aujourdhui)} · données lues le {date(m.luLe.slice(0, 10))} à {m.luLe.slice(11, 16)}
        </p>
      </header>
      <ChiffresCles m={m} />
      <ProchaineEtape m={m} aujourdhui={aujourdhui} />
      <Critiques m={m} aujourdhui={aujourdhui} />
      <Avancement m={m} />
      <Budget m={m} />
    </div>
  );
}
