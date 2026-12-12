// Ajout d'un jalon, d'une démarche ou d'un point de vigilance depuis le téléphone.
// Les listes déroulantes viennent du classeur (repères, catégories, responsables) :
// elles disent où ranger l'élément, et la date reste calée sur un repère quand c'est possible.
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Carte, Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { SelecteurStatut } from '../composants/Statut.tsx';
import { date as formatDate, dateCourte, ecartEnClair } from '../composants/format.ts';
import { useContexteAjout, useModele } from '../data/donnees.ts';
import { useAjouter } from '../data/ecritures.ts';
import { aujourdhuiParis } from '../data/temps.ts';
import {
  dateDemande,
  validerAjout,
  type ContexteAjout,
  type DateAjout,
  type DemandeAjout,
  type TypeAjout,
} from '../noyau/ajout.ts';
import type { Statut } from '../noyau/cellules.ts';
import { ecartJours } from '../noyau/dates.ts';
import { memeLibelle } from '../noyau/libelles.ts';
import type { Modele } from '../noyau/modele.ts';

const TYPES: { type: TypeAjout; libelle: string; onglet: string; aide: string }[] = [
  { type: 'jalon', libelle: 'Jalon', onglet: 'Jalons', aide: 'Une grande étape datée du projet.' },
  {
    type: 'demarche',
    libelle: 'Démarche',
    onglet: 'À faire et Planification',
    aide: 'Une tâche à faire, rangée dans une catégorie.',
  },
  {
    type: 'vigilance',
    libelle: 'Vigilance',
    onglet: 'Points de vigilance',
    aide: 'Un risque à surveiller, avec sa parade.',
  },
];
const AUTRE = '__autre__';
const RETOUR: Record<TypeAjout, string> = { jalon: '/jalons', demarche: '/a-faire', vigilance: '/vigilance' };
const DECALAGES_RAPIDES = [-30, -14, -7, 0, 7, 14, 30];

const champ =
  'block w-full min-h-11 rounded-xl bg-white px-3 text-base ring-1 ring-slate-300 focus:ring-2 focus:ring-teal-600 focus:outline-none dark:bg-slate-900 dark:ring-slate-700';

function Champ({
  libelle,
  aide,
  children,
}: {
  libelle: string;
  aide?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {libelle}
      </label>
      {children(id)}
      {aide && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{aide}</p>}
    </div>
  );
}

function Texte({
  libelle,
  valeur,
  onChange,
  lignes,
  aide,
}: {
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
  lignes?: number;
  aide?: string;
}) {
  return (
    <Champ libelle={libelle} aide={aide}>
      {(id) =>
        lignes ? (
          <textarea
            id={id}
            rows={lignes}
            maxLength={2000}
            value={valeur}
            onChange={(e) => onChange(e.target.value)}
            className={`${champ} py-2`}
          />
        ) : (
          <input
            id={id}
            value={valeur}
            maxLength={300}
            onChange={(e) => onChange(e.target.value)}
            className={champ}
          />
        )
      }
    </Champ>
  );
}

/** Où l'élément sera rangé, en clair. */
function emplacement(type: TypeAjout, m: Modele, categorie: string, date: string | null): string {
  if (type === 'demarche') {
    const dans = m.demarches.filter((d) => memeLibelle(d.categorie, categorie));
    const derniere = dans[dans.length - 1];
    return derniere
      ? `Onglet « À faire », à la fin de « ${categorie} » (après « ${derniere.libelle} »), et une ligne dans « Planification ».`
      : `Onglet « À faire », catégorie « ${categorie} ».`;
  }
  const liste =
    type === 'jalon'
      ? m.jalons.map((j) => ({ libelle: j.libelle, date: j.date }))
      : m.vigilance.map((p) => ({ libelle: p.libelle, date: p.echeance }));
  const onglet = type === 'jalon' ? 'Jalons' : 'Points de vigilance';
  if (!date) return `Onglet « ${onglet} ».`;
  const avant = liste.filter((x) => x.date && x.date <= date);
  const precedent = avant[avant.length - 1];
  return precedent
    ? `Onglet « ${onglet} », après « ${precedent.libelle} » (ordre des dates).`
    : `Onglet « ${onglet} », en tête du tableau (ordre des dates).`;
}

function Formulaire({ c, m, typeInitial }: { c: ContexteAjout; m: Modele; typeInitial: TypeAjout }) {
  const ajouter = useAjouter();
  const naviguer = useNavigate();
  const aujourdhui = aujourdhuiParis();
  const [type, setType] = useState<TypeAjout>(typeInitial);
  const [libelle, setLibelle] = useState('');
  const [categorie, setCategorie] = useState(c.categories[0] ?? '');
  const [modeDate, setModeDate] = useState<'repere' | 'fixe'>('repere');
  const reperes = type === 'demarche' ? c.reperesDemarche : c.reperes;
  const [repere, setRepere] = useState('');
  const [decalage, setDecalage] = useState('0');
  const [dateFixe, setDateFixe] = useState(aujourdhui);
  const [statut, setStatut] = useState<Statut>('À faire');
  const [qui, setQui] = useState('');
  const [quiAutre, setQuiAutre] = useState('');
  const [commentFaire, setCommentFaire] = useState('');
  const [regle, setRegle] = useState('');
  const [avecQui, setAvecQui] = useState('');
  const [impact, setImpact] = useState('');
  const [notes, setNotes] = useState('');
  const [risque, setRisque] = useState('');
  const [parade, setParade] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);

  const mode = type === 'demarche' ? 'repere' : modeDate;
  const repereChoisi = reperes.find((r) => memeLibelle(r.libelle, repere)) ?? reperes[0];
  const dateAjout: DateAjout =
    mode === 'repere'
      ? { mode: 'repere', repere: repereChoisi?.libelle ?? '', decalage: Number(decalage) }
      : { mode: 'fixe', valeur: dateFixe };
  const dateCalculee =
    mode === 'fixe' || Number.isInteger(Number(decalage)) ? dateDemande(type, dateAjout, c) : null;
  const quiFinal = qui === AUTRE ? quiAutre : qui;

  const demande: DemandeAjout = {
    type,
    libelle,
    date: dateAjout,
    statut,
    qui: quiFinal,
    commentFaire,
    ...(type === 'jalon' ? { regle } : {}),
    ...(type === 'demarche' ? { categorie, avecQui, impact, notes } : {}),
    ...(type === 'vigilance' ? { risque, parade } : {}),
  };

  const MESSAGES: Record<string, string> = {
    libelle_manquant: 'Donnez un intitulé.',
    decalage_invalide: 'Le décalage doit être un nombre entier de jours.',
    repere_introuvable: 'Choisissez un repère.',
    date_invalide: 'Choisissez une date.',
    categorie_inconnue: 'Choisissez une catégorie.',
  };

  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    const v = validerAjout(demande, c);
    if (!v.ok) {
      setErreur(MESSAGES[v.erreur] ?? 'Formulaire incomplet.');
      return;
    }
    ajouter(v.demande);
    naviguer(RETOUR[type]);
  };

  const infoType = TYPES.find((t) => t.type === type)!;
  const ecart = dateCalculee ? ecartJours(aujourdhui, dateCalculee) : null;

  return (
    <form onSubmit={enregistrer} className="space-y-4" noValidate>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Que voulez-vous ajouter ?</legend>
        <div className="grid grid-cols-3 gap-2">
          {TYPES.map((t) => (
            <button
              key={t.type}
              type="button"
              aria-pressed={type === t.type}
              onClick={() => {
                setType(t.type);
                setRepere('');
                setErreur(null);
              }}
              className={`min-h-12 rounded-xl px-2 text-sm font-semibold ring-1 ${
                type === t.type
                  ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-400 dark:text-slate-950 dark:ring-teal-400'
                  : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700'
              }`}
            >
              {t.libelle}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {infoType.aide} Rangé dans l’onglet « {infoType.onglet} ».
        </p>
      </fieldset>

      <Carte>
        <div className="space-y-4">
          <Texte
            libelle={type === 'vigilance' ? 'Point de vigilance' : type === 'jalon' ? 'Jalon' : 'À faire'}
            valeur={libelle}
            onChange={setLibelle}
          />
          {type === 'demarche' && (
            <Champ libelle="Catégorie">
              {(id) => (
                <select
                  id={id}
                  value={categorie}
                  onChange={(e) => setCategorie(e.target.value)}
                  className={champ}
                >
                  {c.categories.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              )}
            </Champ>
          )}
        </div>
      </Carte>

      <Carte titre="Date">
        <div className="space-y-4">
          {type !== 'demarche' && (
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Façon de dater">
              {(
                [
                  ['repere', 'Calée sur un repère'],
                  ['fixe', 'Date fixe'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={modeDate === v}
                  onClick={() => setModeDate(v)}
                  className={`min-h-11 rounded-xl px-2 text-sm font-medium ring-1 ${
                    modeDate === v
                      ? 'bg-slate-900 text-white ring-slate-900 dark:bg-white dark:text-slate-900'
                      : 'ring-slate-300 dark:ring-slate-700'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {mode === 'repere' ? (
            <>
              <Champ libelle="Repère" aide="La date suivra le repère si les hypothèses du classeur changent.">
                {(id) => (
                  <select
                    id={id}
                    value={repereChoisi?.libelle ?? ''}
                    onChange={(e) => setRepere(e.target.value)}
                    className={champ}
                  >
                    {reperes.map((r) => (
                      <option key={r.libelle} value={r.libelle}>
                        {r.libelle}
                        {r.date ? ` — ${formatDate(r.date)}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </Champ>
              <Champ libelle="Décalage en jours" aide="Négatif : avant le repère. Positif : après.">
                {(id) => (
                  <>
                    <input
                      id={id}
                      type="number"
                      inputMode="numeric"
                      step={1}
                      value={decalage}
                      onChange={(e) => setDecalage(e.target.value)}
                      className={champ}
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {DECALAGES_RAPIDES.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDecalage(String(d))}
                          className={`min-h-11 min-w-11 rounded-full px-3 text-sm tabular-nums ring-1 ${
                            Number(decalage) === d
                              ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-400 dark:text-slate-950'
                              : 'ring-slate-300 dark:ring-slate-700'
                          }`}
                        >
                          {d > 0 ? `+${d}` : d === 0 ? 'le jour même' : d}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </Champ>
            </>
          ) : (
            <Champ libelle="Date">
              {(id) => (
                <input
                  id={id}
                  type="date"
                  value={dateFixe}
                  onChange={(e) => setDateFixe(e.target.value)}
                  className={champ}
                />
              )}
            </Champ>
          )}
          <p className="rounded-xl bg-teal-50 px-3 py-2 text-sm text-teal-950 dark:bg-teal-950 dark:text-teal-100">
            {dateCalculee ? (
              <>
                Date :{' '}
                <strong>
                  {dateCourte(dateCalculee)} {dateCalculee.slice(0, 4)}
                </strong>
                {ecart !== null && <> ({ecartEnClair(ecart)})</>}
              </>
            ) : (
              'Date calculée par le classeur après l’ajout.'
            )}
          </p>
        </div>
      </Carte>

      <Carte>
        <div className="space-y-4">
          <SelecteurStatut statut={statut} onChange={setStatut} />
          <Champ libelle={type === 'vigilance' ? 'Qui' : 'Responsable'}>
            {(id) => (
              <>
                <select id={id} value={qui} onChange={(e) => setQui(e.target.value)} className={champ}>
                  <option value="">— Non renseigné —</option>
                  {c.responsables.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                  <option value={AUTRE}>Autre…</option>
                </select>
                {qui === AUTRE && (
                  <input
                    aria-label="Autre responsable"
                    value={quiAutre}
                    maxLength={100}
                    onChange={(e) => setQuiAutre(e.target.value)}
                    className={`${champ} mt-2`}
                    placeholder="Nom ou rôle"
                  />
                )}
              </>
            )}
          </Champ>
        </div>
      </Carte>

      <Carte titre="Détails (facultatif)">
        <div className="space-y-4">
          {type === 'vigilance' && (
            <>
              <Texte libelle="Risque si on le rate" valeur={risque} onChange={setRisque} lignes={2} />
              <Texte libelle="Parade" valeur={parade} onChange={setParade} lignes={2} />
            </>
          )}
          {type === 'demarche' && <Texte libelle="Avec qui" valeur={avecQui} onChange={setAvecQui} />}
          {type !== 'vigilance' && (
            <Texte libelle="Comment faire" valeur={commentFaire} onChange={setCommentFaire} lignes={3} />
          )}
          {type === 'jalon' && (
            <Texte libelle="Règle ou délai à respecter" valeur={regle} onChange={setRegle} />
          )}
          {type === 'demarche' && (
            <>
              <Texte
                libelle="Impact si ce n’est pas fait à temps"
                valeur={impact}
                onChange={setImpact}
                lignes={2}
              />
              <Texte libelle="Notes" valeur={notes} onChange={setNotes} lignes={2} />
            </>
          )}
        </div>
      </Carte>

      <p className="text-sm text-slate-700 dark:text-slate-300">
        <strong>Emplacement :</strong> {emplacement(type, m, categorie, dateCalculee)}
      </p>
      {erreur && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {erreur}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => naviguer(-1)}
          className="min-h-12 flex-1 rounded-xl px-4 font-semibold ring-1 ring-slate-300 dark:ring-slate-700"
        >
          Annuler
        </button>
        <button
          type="submit"
          className="min-h-12 flex-[2] rounded-xl bg-teal-700 px-4 font-semibold text-white dark:bg-teal-400 dark:text-slate-950"
        >
          Ajouter au classeur
        </button>
      </div>
    </form>
  );
}

export default function Ajouter() {
  const [params] = useSearchParams();
  const t = params.get('type');
  const typeInitial: TypeAjout = t === 'demarche' || t === 'vigilance' ? t : 'jalon';
  const { data: c, isPending, error } = useContexteAjout();
  const { data: m } = useModele();
  if (!c || !m) return isPending && !error ? <Chargement /> : <Erreur message={error?.message ?? ''} />;
  if (c.reperes.length === 0 && c.categories.length === 0) {
    return <Erreur message="Le classeur ne permet pas d’ajout : repères et catégories introuvables." />;
  }
  return (
    <div>
      <TitreEcran sousTitre="Ajouté au classeur, au bon endroit, dès que le réseau le permet">
        Ajouter
      </TitreEcran>
      <Formulaire c={c} m={m} typeInitial={typeInitial} />
    </div>
  );
}
