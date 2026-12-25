// Ajout d'un poste (lot du classeur) ou d'une tâche (ligne de « Détail ») aux travaux d'une maison.
// L'ajout s'affiche tout de suite, part vers le script, et attend en file s'il n'y a pas de réseau.
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Carte, Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { pourcent } from '../composants/format.ts';
import { useContexteAjoutTravaux, useModele } from '../data/donnees.ts';
import { useAjouterTravaux } from '../data/ecritures.ts';
import { prochainNumeroLot, validerAjoutTravaux } from '../noyau/ajoutTravaux.ts';
import { STATUTS_TRAVAUX, type StatutTravaux } from '../noyau/cellules.ts';
import { memeLibelle } from '../noyau/libelles.ts';
import { cheminListe, cheminPoste, maisonDeLAdresse, TAUX_TVA, travauxDe } from './travaux-chemins.ts';

const CHAMP =
  'block w-full min-h-11 rounded-xl bg-white px-3 text-base ring-1 ring-slate-300 focus:ring-2 focus:ring-teal-600 focus:outline-none dark:bg-slate-900 dark:ring-slate-700';

const MESSAGES: Record<string, string> = {
  libelle_manquant: 'Donnez un nom.',
  lot_existant: 'Ce poste existe déjà.',
  nom_reserve: 'Ce nom est réservé par le classeur (TOTAL, Aléas, Option) : choisissez-en un autre.',
  montant_invalide: 'Montant invalide : saisissez un nombre positif, par exemple 1 234,50.',
  nombre_invalide: 'Nombre invalide : saisissez un nombre positif, par exemple 12,5.',
  tva_invalide: 'TVA invalide.',
  lot_inconnu: 'Choisissez un poste existant.',
  poste_existant: 'Une tâche de ce nom existe déjà dans ce poste.',
  metier_inconnu: 'Ce métier n’est pas dans l’onglet « Taux » du classeur.',
  statut_invalide: 'Statut inconnu.',
  date_invalide: 'Date invalide.',
  maison_invalide: 'Maison inconnue.',
};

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

function Boutons({ annuler }: { annuler: string }) {
  return (
    <div className="flex gap-2">
      <button
        type="submit"
        className="min-h-12 flex-1 rounded-xl bg-teal-700 px-4 font-semibold text-white dark:bg-teal-400 dark:text-slate-950"
      >
        Ajouter
      </button>
      <Link
        to={annuler}
        className="flex min-h-12 items-center rounded-xl px-4 font-medium ring-1 ring-slate-300 dark:ring-slate-700"
      >
        Annuler
      </Link>
    </div>
  );
}

function MessageErreur({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
      {MESSAGES[code] ?? 'Ajout refusé.'}
    </p>
  );
}

/** Écran commun : chargement, maison non branchée, retour. */
function useCadre() {
  const [params] = useSearchParams();
  const maison = maisonDeLAdresse(params);
  const modele = useModele();
  const contexte = useContexteAjoutTravaux(maison);
  const t = modele.data ? travauxDe(modele.data, maison) : null;
  let attente: ReactNode = null;
  if (!modele.data || contexte.data === undefined) {
    attente =
      (modele.isPending && !modele.error) || contexte.isPending ? (
        <Chargement />
      ) : (
        <Erreur message={modele.error?.message ?? contexte.error?.message ?? ''} />
      );
  } else if (!t || !contexte.data) {
    attente = (
      <Erreur message="Le classeur des travaux de cette maison n’est pas branché (propriété ID_TRAVAUX_VENTE du script)." />
    );
  }
  return { params, maison, t, contexte: contexte.data ?? null, attente };
}

export function AjoutPosteTravaux() {
  const { maison, t, contexte, attente } = useCadre();
  const ajouter = useAjouterTravaux();
  const navigate = useNavigate();
  const [nom, setNom] = useState<string | null>(null);
  const [enveloppe, setEnveloppe] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  if (attente || !t || !contexte) return attente;
  const valeurNom = nom ?? `${prochainNumeroLot(contexte.lots)} `;

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const v = validerAjoutTravaux({ sorte: 'lot', maison, nom: valeurNom, enveloppe }, contexte);
    if (!v.ok) return setErreur(v.erreur);
    ajouter(v.demande);
    navigate(cheminListe(maison));
  };

  return (
    <div className="space-y-4">
      <TitreEcran sousTitre={t.nom}>Ajouter un poste</TitreEcran>
      <Carte>
        <form onSubmit={soumettre} noValidate className="space-y-4">
          <Champ
            libelle="Nom du poste"
            aide="Le numéro en tête garde les postes dans l’ordre, comme dans le classeur."
          >
            {(id) => (
              <input
                id={id}
                value={valeurNom}
                maxLength={120}
                autoComplete="off"
                onChange={(e) => {
                  setNom(e.target.value);
                  setErreur(null);
                }}
                className={CHAMP}
              />
            )}
          </Champ>
          <Champ
            libelle="Enveloppe de 1re passe TTC (facultatif)"
            aide="Budget prévu pour ce poste, en euros."
          >
            {(id) => (
              <input
                id={id}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={enveloppe}
                onChange={(e) => {
                  setEnveloppe(e.target.value);
                  setErreur(null);
                }}
                className={`${CHAMP} tabular-nums`}
              />
            )}
          </Champ>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Le poste est ajouté après « {contexte.lots[contexte.lots.length - 1] ?? '—'} » dans les onglets «
            Synthèse » et « Suivi » du classeur ; ses montants se calculent à partir de ses tâches.
          </p>
          <MessageErreur code={erreur} />
          <Boutons annuler={cheminListe(maison)} />
        </form>
      </Carte>
    </div>
  );
}

interface Tache {
  lot: string;
  poste: string;
  quantite: string;
  unite: string;
  puFourniture: string;
  heuresParUnite: string;
  metier: string;
  tva: string;
  hypothese: string;
  statut: StatutTravaux;
  entreprise: string;
  devis: string;
  datePrevue: string;
  notes: string;
}

export function AjoutTacheTravaux() {
  const { params, maison, t, contexte, attente } = useCadre();
  const ajouter = useAjouterTravaux();
  const navigate = useNavigate();
  const idUnites = useId();
  const [saisie, setSaisie] = useState<Partial<Tache>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  if (attente || !t || !contexte) return attente;

  const demande = params.get('lot') ?? '';
  const lotParDefaut = contexte.lotsTaches.find((l) => memeLibelle(l, demande)) ?? contexte.lots[0] ?? '';
  const f: Tache = {
    lot: lotParDefaut,
    poste: '',
    quantite: '1',
    unite: 'forfait',
    puFourniture: '',
    heuresParUnite: '',
    metier: '',
    tva: '0.1',
    hypothese: '',
    statut: 'À chiffrer',
    entreprise: '',
    devis: '',
    datePrevue: '',
    notes: '',
    ...saisie,
  };
  const changer = (cle: keyof Tache) => (v: string) => {
    setSaisie((s) => ({ ...s, [cle]: v }));
    setErreur(null);
  };
  const unites = [
    ...new Set(['forfait', 'm²', 'ml', 'u', ...t.postes.map((p) => p.unite).filter((u): u is string => !!u)]),
  ];
  const entreprises = [...new Set(t.postes.map((p) => p.entreprise).filter((e): e is string => !!e))];

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const v = validerAjoutTravaux({ sorte: 'poste', maison, ...f }, contexte);
    if (!v.ok) return setErreur(v.erreur);
    ajouter(v.demande);
    if (v.demande.sorte === 'poste') navigate(cheminPoste(v.demande, maison), { replace: true });
  };

  const texte = (cle: keyof Tache, libelle: string, options: { aide?: string; decimal?: boolean } = {}) => (
    <Champ libelle={libelle} {...(options.aide ? { aide: options.aide } : {})}>
      {(id) => (
        <input
          id={id}
          value={f[cle]}
          autoComplete="off"
          maxLength={300}
          {...(options.decimal ? { inputMode: 'decimal' as const } : {})}
          onChange={(e) => changer(cle)(e.target.value)}
          className={`${CHAMP} ${options.decimal ? 'tabular-nums' : ''}`}
        />
      )}
    </Champ>
  );

  return (
    <div className="space-y-4">
      <TitreEcran sousTitre={t.nom}>Ajouter une tâche</TitreEcran>
      <form onSubmit={soumettre} noValidate className="space-y-4">
        <Carte>
          <div className="space-y-4">
            <Champ libelle="Poste">
              {(id) => (
                <select
                  id={id}
                  value={f.lot}
                  onChange={(e) => changer('lot')(e.target.value)}
                  className={CHAMP}
                >
                  {contexte.lotsTaches.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
            </Champ>
            {texte('poste', 'Tâche', { aide: 'Par exemple : « Remplacer la porte de garage ».' })}
          </div>
        </Carte>

        <Carte titre="Chiffrage">
          <div className="grid grid-cols-2 gap-3">
            {texte('quantite', 'Quantité', { decimal: true })}
            <Champ libelle="Unité">
              {(id) => (
                <>
                  <input
                    id={id}
                    list={idUnites}
                    value={f.unite}
                    maxLength={40}
                    autoComplete="off"
                    onChange={(e) => changer('unite')(e.target.value)}
                    className={CHAMP}
                  />
                  <datalist id={idUnites}>
                    {unites.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </>
              )}
            </Champ>
          </div>
          <div className="mt-4 space-y-4">
            {texte('puFourniture', 'Prix unitaire des fournitures HT (€)', { decimal: true })}
            {texte('heuresParUnite', 'Heures de main-d’œuvre par unité', { decimal: true })}
            <Champ libelle="Métier" aide="Donne le taux horaire (onglet « Taux » du classeur).">
              {(id) =>
                contexte.metiers.length > 0 ? (
                  <select
                    id={id}
                    value={f.metier}
                    onChange={(e) => changer('metier')(e.target.value)}
                    className={CHAMP}
                  >
                    <option value="">Aucun (pas de main-d’œuvre)</option>
                    {contexte.metiers.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={id}
                    value={f.metier}
                    onChange={(e) => changer('metier')(e.target.value)}
                    className={CHAMP}
                  />
                )
              }
            </Champ>
            <Champ libelle="TVA">
              {(id) => (
                <select
                  id={id}
                  value={f.tva}
                  onChange={(e) => changer('tva')(e.target.value)}
                  className={CHAMP}
                >
                  {TAUX_TVA.map((x) => (
                    <option key={x} value={String(x)}>
                      {pourcent(x)}
                    </option>
                  ))}
                </select>
              )}
            </Champ>
            <Champ libelle="Hypothèse (facultatif)">
              {(id) => (
                <textarea
                  id={id}
                  rows={2}
                  maxLength={2000}
                  value={f.hypothese}
                  onChange={(e) => changer('hypothese')(e.target.value)}
                  className={`${CHAMP} py-2`}
                />
              )}
            </Champ>
          </div>
        </Carte>

        <Carte titre="Suivi">
          <div className="space-y-4">
            <Champ libelle="Statut">
              {(id) => (
                <select
                  id={id}
                  value={f.statut}
                  onChange={(e) => changer('statut')(e.target.value)}
                  className={CHAMP}
                >
                  {STATUTS_TRAVAUX.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}
            </Champ>
            <Champ libelle="Entreprise (ou « nous-mêmes »)">
              {(id) => (
                <>
                  <input
                    id={id}
                    list={`${idUnites}-e`}
                    value={f.entreprise}
                    maxLength={200}
                    autoComplete="off"
                    onChange={(e) => changer('entreprise')(e.target.value)}
                    className={CHAMP}
                  />
                  <datalist id={`${idUnites}-e`}>
                    {entreprises.map((x) => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                </>
              )}
            </Champ>
            {texte('devis', 'Devis retenu TTC (€)', { decimal: true })}
            <Champ libelle="Date prévue">
              {(id) => (
                <input
                  id={id}
                  type="date"
                  value={f.datePrevue}
                  onChange={(e) => changer('datePrevue')(e.target.value)}
                  className={CHAMP}
                />
              )}
            </Champ>
            <Champ libelle="Notes de suivi">
              {(id) => (
                <textarea
                  id={id}
                  rows={3}
                  maxLength={2000}
                  value={f.notes}
                  onChange={(e) => changer('notes')(e.target.value)}
                  className={`${CHAMP} py-2`}
                />
              )}
            </Champ>
          </div>
        </Carte>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          La tâche est ajoutée dans l’onglet « Détail », après la dernière tâche du poste ; son total TTC se
          calcule dans le classeur.
        </p>
        <MessageErreur code={erreur} />
        <Boutons annuler={cheminListe(maison)} />
      </form>
    </div>
  );
}
