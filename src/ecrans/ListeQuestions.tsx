// Liste de questions à poser lors d'un rendez-vous (compromis, courtier…), à cocher sur place,
// avec la réponse obtenue notée sous chaque question, synchronisée entre appareils.
import { useState } from 'react';
import { BarreProgression, TitreEcran } from '../composants/Base.tsx';
import {
  useNotes,
  versTexteNotes,
  type EtatQuestions as EtatCompromis,
  type EtatSynchro,
  type PointQuestion as PointCompromis,
  type RubriqueQuestions,
} from '../data/questions.ts';

type Filtre = 'tout' | 'a-poser' | 'essentiel';

const FILTRES: { id: Filtre; libelle: string }[] = [
  { id: 'tout', libelle: 'Tout' },
  { id: 'a-poser', libelle: 'À poser' },
  { id: 'essentiel', libelle: 'Essentiel' },
];

function Question({
  p,
  etat,
  changer,
  supprimer,
}: {
  p: PointCompromis;
  etat: EtatCompromis;
  changer: (id: string, modif: { fait?: boolean; note?: string }) => void;
  supprimer?: () => void;
}) {
  const r = etat.reponses[p.id] ?? { fait: false, note: '' };
  const [ouverte, setNoteOuverte] = useState(false);
  const noteOuverte = ouverte || r.note !== '';
  return (
    <li
      className={`rounded-2xl p-3 ring-1 ${
        r.fait
          ? 'bg-emerald-50 ring-emerald-200 dark:bg-emerald-950/40 dark:ring-emerald-900'
          : 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'
      }`}
    >
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-0.5 size-6 shrink-0 accent-emerald-700"
          checked={r.fait}
          onChange={(e) => changer(p.id, { fait: e.target.checked })}
        />
        <span
          className={`font-medium ${r.fait ? 'text-slate-600 line-through decoration-1 dark:text-slate-400' : ''}`}
        >
          {p.essentiel && (
            <span className="mr-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 align-middle text-xs font-semibold text-amber-900 no-underline dark:bg-amber-900 dark:text-amber-100">
              essentiel
            </span>
          )}
          {p.question}
        </span>
      </label>
      {p.detail && (
        <details className="mt-1 ml-9 text-sm text-slate-700 dark:text-slate-300">
          <summary className="min-h-9 cursor-pointer py-1 font-medium text-teal-800 dark:text-teal-300">
            Pourquoi, et quoi obtenir
          </summary>
          <p className="pb-1">{p.detail}</p>
        </details>
      )}
      <div className="mt-1 ml-9">
        {noteOuverte ? (
          <textarea
            value={r.note}
            onChange={(e) => changer(p.id, { note: e.target.value })}
            rows={2}
            placeholder="Réponse obtenue…"
            aria-label={`Réponse : ${p.question}`}
            className="w-full rounded-xl bg-slate-50 p-2 text-base ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700"
          />
        ) : (
          <button
            type="button"
            onClick={() => setNoteOuverte(true)}
            className="min-h-11 text-sm font-medium text-teal-800 dark:text-teal-300"
          >
            + Noter la réponse
          </button>
        )}
        {supprimer && (
          <button
            type="button"
            onClick={supprimer}
            className="ml-4 min-h-11 text-sm text-red-700 dark:text-red-300"
          >
            Retirer
          </button>
        )}
      </div>
    </li>
  );
}

const TEXTE_SYNCHRO: Record<EtatSynchro, string> = {
  demo: 'démonstration : gardé sur cet appareil',
  'en-cours': 'synchronisation…',
  ok: 'synchronisé ✓',
  'hors-ligne': 'hors ligne : envoi au retour du réseau',
  'script-ancien': 'script à mettre à jour (1.6.0)',
  erreur: 'synchronisation impossible',
};

function Synchro({ etat, relancer }: { etat: EtatSynchro; relancer: () => void }) {
  const probleme = etat === 'hors-ligne' || etat === 'script-ancien' || etat === 'erreur';
  return (
    <button
      type="button"
      onClick={relancer}
      disabled={etat === 'demo' || etat === 'en-cours'}
      className={`min-h-9 text-right text-xs ${
        probleme ? 'font-medium text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'
      }`}
      aria-live="polite"
    >
      {TEXTE_SYNCHRO[etat]}
    </button>
  );
}

export interface ProprietesListe {
  /** Nom de la liste pour la synchronisation (fichier follhome/notes/<cle>.json). */
  cle: string;
  titre: string;
  sousTitre: string;
  rubriques: RubriqueQuestions[];
  /** Titre du texte partagé. */
  titrePartage: string;
}

export default function ListeQuestions({ cle, titre, sousTitre, rubriques, titrePartage }: ProprietesListe) {
  const { etat, maj, synchro, synchroniser } = useNotes(cle);
  const [filtre, setFiltre] = useState<Filtre>('tout');
  const [nouvelle, setNouvelle] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [confirmerRaz, setConfirmerRaz] = useState(false);

  const changer = (id: string, modif: { fait?: boolean; note?: string }) => {
    const avant = etat.reponses[id] ?? { fait: false, note: '' };
    maj({ ...etat, reponses: { ...etat.reponses, [id]: { ...avant, ...modif, modifieLe: Date.now() } } });
  };

  const tous: PointCompromis[] = [
    ...rubriques.flatMap((r) => r.points),
    ...etat.perso.filter((p) => !p.supprime).map((p) => ({ id: p.id, question: p.question, detail: '' })),
  ];
  const faits = tous.filter((p) => etat.reponses[p.id]?.fait).length;
  const garder = (p: PointCompromis) =>
    filtre === 'tout' ? true : filtre === 'essentiel' ? Boolean(p.essentiel) : !etat.reponses[p.id]?.fait;

  const ajouter = () => {
    const q = nouvelle.trim();
    if (!q) return;
    maj({
      ...etat,
      perso: [...etat.perso, { id: `perso-${Date.now()}`, question: q, modifieLe: Date.now() }],
    });
    setNouvelle('');
  };

  const partager = async () => {
    const texte = versTexteNotes(titrePartage, rubriques, etat);
    try {
      if (navigator.share) {
        await navigator.share({ title: titrePartage, text: texte });
        return;
      }
      await navigator.clipboard.writeText(texte);
      setMessage('Copié : vous pouvez le coller dans un message ou une note.');
    } catch {
      setMessage(null);
    }
  };

  const persoVisibles = etat.perso.filter(
    (p) => !p.supprime && garder({ id: p.id, question: p.question, detail: '' }),
  );

  return (
    <div className="space-y-4">
      <TitreEcran sousTitre={sousTitre}>{titre}</TitreEcran>

      <div className="sticky top-0 z-10 -mx-4 space-y-2 bg-slate-50/95 px-4 py-2 backdrop-blur dark:bg-slate-950/95">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold">
            {faits} / {tous.length} vérifiés
          </span>
          <Synchro etat={synchro} relancer={synchroniser} />
        </div>
        <BarreProgression part={tous.length ? faits / tous.length : 0} libelle="Questions vérifiées" />
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Filtrer">
          {FILTRES.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtre === f.id}
              onClick={() => setFiltre(f.id)}
              className={`min-h-11 rounded-xl text-sm font-semibold ring-1 ${
                filtre === f.id
                  ? 'bg-slate-900 text-white ring-slate-900 dark:bg-white dark:text-slate-900 dark:ring-white'
                  : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
              }`}
            >
              {f.libelle}
            </button>
          ))}
        </div>
      </div>

      {rubriques.map((rub) => {
        const points = rub.points.filter(garder);
        if (points.length === 0) return null;
        const faitsRub = rub.points.filter((p) => etat.reponses[p.id]?.fait).length;
        return (
          <section key={rub.id} aria-labelledby={`rub-${rub.id}`}>
            <h2 id={`rub-${rub.id}`} className="flex items-baseline justify-between gap-2 text-lg font-bold">
              {rub.titre}
              <span className="shrink-0 text-sm font-normal text-slate-600 tabular-nums dark:text-slate-400">
                {faitsRub}/{rub.points.length}
              </span>
            </h2>
            <p className="mb-2 text-sm text-slate-600 dark:text-slate-400">{rub.resume}</p>
            <ul className="space-y-2">
              {points.map((p) => (
                <Question key={p.id} p={p} etat={etat} changer={changer} />
              ))}
            </ul>
          </section>
        );
      })}

      <section aria-labelledby="rub-perso">
        <h2 id="rub-perso" className="text-lg font-bold">
          Nos questions
        </h2>
        {persoVisibles.length > 0 && (
          <ul className="mt-2 space-y-2">
            {persoVisibles.map((p) => (
              <Question
                key={p.id}
                p={{ id: p.id, question: p.question, detail: '' }}
                etat={etat}
                changer={changer}
                supprimer={() => {
                  const t = Date.now();
                  maj({
                    ...etat,
                    perso: etat.perso.map((x) =>
                      x.id === p.id ? { ...x, supprime: true, modifieLe: t } : x,
                    ),
                  });
                }}
              />
            ))}
          </ul>
        )}
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ajouter();
          }}
        >
          <input
            value={nouvelle}
            onChange={(e) => setNouvelle(e.target.value)}
            placeholder="Ajouter une question…"
            aria-label="Nouvelle question"
            className="min-h-12 flex-1 rounded-xl bg-white px-3 text-base ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
          />
          <button
            type="submit"
            disabled={!nouvelle.trim()}
            className="min-h-12 rounded-xl bg-teal-700 px-4 font-semibold text-white disabled:opacity-40 dark:bg-teal-400 dark:text-slate-950"
          >
            Ajouter
          </button>
        </form>
      </section>

      <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        <button
          type="button"
          onClick={() => void partager()}
          className="min-h-12 w-full rounded-xl font-semibold ring-1 ring-teal-700/50 text-teal-900 dark:text-teal-200"
        >
          Partager les questions et réponses
        </button>
        {message && (
          <p role="status" className="text-sm text-slate-700 dark:text-slate-300">
            {message}
          </p>
        )}
        {confirmerRaz ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmerRaz(false)}
              className="min-h-11 flex-1 rounded-xl ring-1 ring-slate-300 dark:ring-slate-700"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                const t = Date.now();
                maj({
                  reponses: Object.fromEntries(
                    Object.keys(etat.reponses).map((id) => [id, { fait: false, note: '', modifieLe: t }]),
                  ),
                  perso: etat.perso.map((x) => ({ ...x, supprime: true, modifieLe: t })),
                });
                setConfirmerRaz(false);
              }}
              className="min-h-11 flex-1 rounded-xl bg-red-700 font-semibold text-white"
            >
              Tout effacer
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmerRaz(true)}
            className="min-h-11 text-sm font-medium text-red-700 dark:text-red-300"
          >
            Effacer les cases et les réponses…
          </button>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Repères généraux, à faire confirmer par le notaire et la banque pour votre situation.
        </p>
      </div>
    </div>
  );
}
