// Modification d'un poste (renommer, enveloppe, supprimer) et d'une tâche (renommer, changer de
// poste, supprimer). La modification s'affiche tout de suite, part vers le script, et attend en
// file s'il n'y a pas de réseau. Une suppression se confirme d'abord.
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Carte, Chargement, Erreur, TitreEcran } from '../composants/Base.tsx';
import { euros } from '../composants/format.ts';
import { useContexteModifTravaux, useModele } from '../data/donnees.ts';
import { useModifierTravaux } from '../data/ecritures.ts';
import { memeLibelle, normaliser } from '../noyau/libelles.ts';
import type { Poste } from '../noyau/modele.ts';
import { validerModifTravaux, type ContexteModifTravaux } from '../noyau/modifTravaux.ts';
import type { Maison } from '../noyau/schemas.ts';
import { cheminListe, cheminPoste, maisonDeLAdresse, travauxDe } from './travaux-chemins.ts';

const CHAMP =
  'block w-full min-h-11 rounded-xl bg-white px-3 text-base ring-1 ring-slate-300 focus:ring-2 focus:ring-teal-600 focus:outline-none dark:bg-slate-900 dark:ring-slate-700';
const BOUTON_PRINCIPAL =
  'min-h-12 flex-1 rounded-xl bg-teal-700 px-4 font-semibold text-white disabled:opacity-50 dark:bg-teal-400 dark:text-slate-950';
const BOUTON_SECONDAIRE =
  'flex min-h-12 items-center justify-center rounded-xl px-4 font-medium ring-1 ring-slate-300 dark:ring-slate-700';
const BOUTON_DANGER =
  'min-h-12 rounded-xl bg-red-700 px-4 font-semibold text-white dark:bg-red-500 dark:text-slate-950';

const MESSAGES: Record<string, string> = {
  libelle_manquant: 'Donnez un nom.',
  lot_existant: 'Un poste de ce nom existe déjà.',
  lot_inconnu: 'Ce poste n’existe plus dans le classeur.',
  nom_reserve: 'Ce nom est réservé par le classeur (TOTAL, Aléas, Option) : choisissez-en un autre.',
  option_requise: 'Un groupe d’options doit garder un nom commençant par « Option ».',
  montant_invalide: 'Montant invalide : saisissez un nombre positif, par exemple 1 234,50.',
  tache_inconnue: 'Cette tâche n’existe plus dans le classeur.',
  poste_existant: 'Une tâche de ce nom existe déjà dans ce poste.',
  rien_a_modifier: 'Rien n’a changé.',
  derniere_tache:
    'Impossible : l’onglet « Détail » doit garder au moins une tâche, qui sert de modèle aux ajouts.',
  dernier_poste: 'Impossible : le classeur doit garder au moins un poste.',
  maison_invalide: 'Maison inconnue.',
};

function MessageErreur({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
      {MESSAGES[code] ?? 'Modification refusée.'}
    </p>
  );
}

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

/** Bouton de suppression en deux temps : « Supprimer… », puis confirmation explicite. */
function Suppression({
  libelle,
  avertissement,
  confirmer,
  erreur,
}: {
  libelle: string;
  avertissement: ReactNode;
  confirmer: () => void;
  erreur: string | null;
}) {
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="min-h-11 rounded-xl px-4 text-sm font-semibold text-red-700 ring-1 ring-red-300 dark:text-red-300 dark:ring-red-800"
      >
        {libelle}…
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-label="Confirmer la suppression"
      className="space-y-3 rounded-xl bg-red-50 p-3 dark:bg-red-950"
    >
      <div className="text-sm">{avertissement}</div>
      <MessageErreur code={erreur} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={confirmer} className={BOUTON_DANGER}>
          Oui, supprimer
        </button>
        <button type="button" onClick={() => setOuvert(false)} className={BOUTON_SECONDAIRE}>
          Non, garder
        </button>
      </div>
    </div>
  );
}

const NOTE_HISTORIQUE = (
  <p className="text-xs text-slate-600 dark:text-slate-400">
    En cas d’erreur, le classeur garde ses anciennes versions : Fichier → Historique des versions.
  </p>
);

// ---------------------------------------------------------------------------
// Poste

export function ModifPosteTravaux() {
  const [params] = useSearchParams();
  const maison = maisonDeLAdresse(params);
  const lotDemande = params.get('lot') ?? '';
  const modele = useModele();
  const contexte = useContexteModifTravaux(maison);
  const modifier = useModifierTravaux();
  const navigate = useNavigate();
  const [nom, setNom] = useState<string | null>(null);
  const [enveloppe, setEnveloppe] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurSuppr, setErreurSuppr] = useState<string | null>(null);

  if (!modele.data || contexte.data === undefined) {
    return (modele.isPending && !modele.error) || contexte.isPending ? (
      <Chargement />
    ) : (
      <Erreur message={modele.error?.message ?? contexte.error?.message ?? ''} />
    );
  }
  const t = travauxDe(modele.data, maison);
  const c = contexte.data;
  const retour = (
    <Link
      to={cheminListe(maison)}
      className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800 dark:text-teal-300"
    >
      ‹ Travaux{t ? ` : ${t.nom}` : ''}
    </Link>
  );
  const lot = c?.lotsTaches.find((x) => memeLibelle(x, lotDemande));
  if (!t || !c || !lot) {
    return (
      <div className="space-y-4">
        {retour}
        <Erreur message="Ce poste n’existe plus dans le classeur des travaux." />
      </div>
    );
  }
  const ligneSuivi = t.lots.find((l) => memeLibelle(l.lot, lot));
  const estSuivi = c.lots.some((x) => memeLibelle(x, lot));
  const nbTaches = c.tachesParLot[normaliser(lot)] ?? 0;
  const valeurNom = nom ?? lot;
  const enveloppeInitiale =
    ligneSuivi?.enveloppe == null ? '' : String(ligneSuivi.enveloppe).replace('.', ',');
  const valeurEnveloppe = enveloppe ?? enveloppeInitiale;
  const change = valeurNom.trim() !== lot || (estSuivi && valeurEnveloppe !== enveloppeInitiale);

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const v = validerModifTravaux(
      {
        sorte: 'modifierLot',
        maison,
        lot,
        nouveauNom: valeurNom,
        ...(estSuivi && valeurEnveloppe !== enveloppeInitiale ? { enveloppe: valeurEnveloppe } : {}),
      },
      c,
    );
    if (!v.ok) return setErreur(v.erreur);
    modifier(v.demande);
    navigate(cheminListe(maison));
  };

  const supprimer = () => {
    const v = validerModifTravaux({ sorte: 'supprimerLot', maison, lot }, c);
    if (!v.ok) return setErreurSuppr(v.erreur);
    modifier(v.demande);
    navigate(cheminListe(maison));
  };

  return (
    <div className="space-y-4">
      {retour}
      <TitreEcran sousTitre={t.nom}>Modifier le poste</TitreEcran>
      <Carte>
        <form onSubmit={soumettre} noValidate className="space-y-4">
          <Champ
            libelle="Nom du poste"
            aide={
              nbTaches > 0
                ? `Le nouveau nom est reporté dans « Synthèse », « Suivi » et sur ses ${nbTaches} tâche${nbTaches > 1 ? 's' : ''}.`
                : 'Le nouveau nom est reporté dans « Synthèse » et « Suivi ».'
            }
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
          {estSuivi && (
            <Champ
              libelle="Enveloppe de 1re passe TTC"
              aide={`Enregistrée : ${euros(ligneSuivi?.enveloppe ?? null)}. Vide : pas d’enveloppe.`}
            >
              {(id) => (
                <input
                  id={id}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={valeurEnveloppe}
                  onChange={(e) => {
                    setEnveloppe(e.target.value);
                    setErreur(null);
                  }}
                  className={`${CHAMP} tabular-nums`}
                />
              )}
            </Champ>
          )}
          <MessageErreur code={erreur} />
          <div className="flex gap-2">
            <button type="submit" disabled={!change} className={BOUTON_PRINCIPAL}>
              Enregistrer
            </button>
            <Link to={cheminListe(maison)} className={BOUTON_SECONDAIRE}>
              Annuler
            </Link>
          </div>
        </form>
      </Carte>

      <Carte titre="Supprimer le poste">
        <div className="space-y-3">
          <Suppression
            libelle="Supprimer ce poste"
            erreur={erreurSuppr}
            confirmer={supprimer}
            avertissement={
              <p>
                Supprimer « {lot} »
                {nbTaches > 0 ? (
                  <>
                    {' '}
                    <strong>
                      et ses {nbTaches} tâche{nbTaches > 1 ? 's' : ''}
                    </strong>
                  </>
                ) : null}{' '}
                {estSuivi
                  ? 'des onglets « Détail », « Suivi » et « Synthèse » du classeur ?'
                  : 'de l’onglet « Détail » du classeur ?'}
              </p>
            }
          />
          {NOTE_HISTORIQUE}
        </div>
      </Carte>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tâche (carte de la fiche d'une tâche)

export function GestionTache({
  p,
  maison,
  contexte,
}: {
  p: Poste;
  maison: Maison;
  contexte: ContexteModifTravaux | null;
}) {
  const modifier = useModifierTravaux();
  const navigate = useNavigate();
  const [libelle, setLibelle] = useState(p.poste);
  const [lot, setLot] = useState(p.lot);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurSuppr, setErreurSuppr] = useState<string | null>(null);
  if (!contexte) return null;
  const choix = contexte.lotsTaches.some((x) => memeLibelle(x, p.lot))
    ? contexte.lotsTaches
    : [p.lot, ...contexte.lotsTaches];
  const change = libelle.trim() !== p.poste || lot !== p.lot;

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const v = validerModifTravaux(
      { sorte: 'modifierTache', maison, lot: p.lot, poste: p.poste, nouveauLot: lot, nouveauPoste: libelle },
      contexte,
    );
    if (!v.ok) return setErreur(v.erreur);
    modifier(v.demande);
    if (v.demande.sorte === 'modifierTache')
      navigate(cheminPoste({ lot: v.demande.nouveauLot, poste: v.demande.nouveauPoste }, maison), {
        replace: true,
      });
  };

  const supprimer = () => {
    const v = validerModifTravaux({ sorte: 'supprimerTache', maison, lot: p.lot, poste: p.poste }, contexte);
    if (!v.ok) return setErreurSuppr(v.erreur);
    modifier(v.demande);
    navigate(cheminListe(maison), { replace: true });
  };

  return (
    <Carte titre="Tâche">
      <form onSubmit={soumettre} noValidate className="space-y-4">
        <Champ libelle="Libellé de la tâche">
          {(id) => (
            <input
              id={id}
              value={libelle}
              maxLength={300}
              autoComplete="off"
              onChange={(e) => {
                setLibelle(e.target.value);
                setErreur(null);
              }}
              className={CHAMP}
            />
          )}
        </Champ>
        <Champ libelle="Poste" aide="Changer de poste déplace le chiffrage de la tâche vers ce poste.">
          {(id) => (
            <select
              id={id}
              value={lot}
              onChange={(e) => {
                setLot(e.target.value);
                setErreur(null);
              }}
              className={CHAMP}
            >
              {choix.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          )}
        </Champ>
        <MessageErreur code={erreur} />
        <button type="submit" disabled={!change} className={`${BOUTON_PRINCIPAL} w-full`}>
          Enregistrer le libellé et le poste
        </button>
      </form>
      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
        <Suppression
          libelle="Supprimer cette tâche"
          erreur={erreurSuppr}
          confirmer={supprimer}
          avertissement={
            <p>
              Supprimer « {p.poste} » de l’onglet « Détail » du classeur ?
              {(p.devis ?? 0) > 0 || (p.paye ?? 0) > 0 ? (
                <strong> Elle a un devis ou des paiements enregistrés.</strong>
              ) : null}
            </p>
          }
        />
        {NOTE_HISTORIQUE}
      </div>
    </Carte>
  );
}
