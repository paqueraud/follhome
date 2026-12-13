// Réglages : adresse du script et jeton, lien de configuration, actualisation, diagnostic.
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Carte, TitreEcran } from '../composants/Base.tsx';
import { IconeAlerte, IconeCoche } from '../composants/Icones.tsx';
import { date } from '../composants/format.ts';
import { diagnostiquer, type ReponseDiagnostic } from '../data/client.ts';
import { oublierDonnees, useActualiser, useModele } from '../data/donnees.ts';
import {
  enregistrerReglages,
  estModeDemo,
  lienConfiguration,
  REGLAGES_VIDES,
  useReglages,
  verifierUrlScript,
} from '../data/reglages.ts';

const champ =
  'mt-1 block min-h-11 w-full rounded-xl bg-white px-3 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700';
const bouton =
  'inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50';
const boutonPrincipal = `${bouton} bg-teal-700 text-white dark:bg-teal-400 dark:text-slate-950`;
const boutonSecondaire = `${bouton} bg-slate-100 text-slate-900 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700`;

function lienClasseurValide(u: string): boolean {
  return u === '' || u.startsWith('https://docs.google.com/spreadsheets/');
}

/** Propriétés facultatives : [texte si renseignée, texte sinon]. */
const PROPRIETES_FACULTATIVES: Record<string, [string, string]> = {
  DESTINATAIRES: ['renseignée', 'pas encore (étape des rappels)'],
  AGENDA_ID: ['renseignée', 'pas encore (option agenda)'],
  BLOQUER_REVENUS: ['revenus bloqués', 'revenus disponibles sur demande'],
};

function Diagnostic({ d }: { d: ReponseDiagnostic }) {
  const ok = (v: boolean) =>
    v ? (
      <IconeCoche className="text-emerald-700 dark:text-emerald-400" titre="oui" />
    ) : (
      <IconeAlerte className="text-red-700 dark:text-red-400" titre="non" />
    );
  return (
    <div className="space-y-4 text-sm">
      <p>
        Script version {d.version}, interrogé le {date(d.luLe.slice(0, 10))} à {d.luLe.slice(11, 16)}.
      </p>
      {d.medias && (
        <div>
          <h3 className="font-semibold">Photos et 3D (Google Drive)</h3>
          {d.medias.erreur ? (
            <p className="text-red-700 dark:text-red-300">{d.medias.erreur}</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {Object.entries(d.medias.dossiers ?? {}).map(([k, v]) => (
                <li key={k} className="flex items-center gap-1.5">
                  {ok(v)} follhome/medias/{k}
                  {v && d.medias?.fichiers?.[k] !== undefined && (
                    <span className="text-slate-600 dark:text-slate-400">
                      {' '}
                      : {d.medias.fichiers[k]} fichier(s)
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div>
        <h3 className="font-semibold">Propriétés du script</h3>
        <ul className="mt-1 space-y-1">
          {Object.entries(d.proprietes).map(([k, v]) => {
            const facultative = PROPRIETES_FACULTATIVES[k];
            return (
              <li key={k} className="flex items-start gap-1.5">
                {facultative ? (
                  <span aria-hidden className="w-5 text-center">
                    ·
                  </span>
                ) : (
                  ok(v)
                )}
                <span>
                  {k}
                  {facultative && (
                    <span className="text-slate-600 dark:text-slate-400">
                      {' '}
                      : {v ? facultative[0] : facultative[1]}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <h3 className="font-semibold">Classeurs</h3>
        <ul className="mt-1 space-y-1">
          {Object.entries(d.classeurs).map(([k, c]) => (
            <li key={k} className="flex items-start gap-1.5">
              {ok(c.ouvert)}
              <span>
                {k === 'principal' ? 'Principal' : 'Travaux'} :{' '}
                {c.ouvert ? `${c.onglets?.length ?? 0} onglets` : c.erreur}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="font-semibold">Tableaux</h3>
        <ul className="mt-1 space-y-2">
          {d.tableaux.map((t) => {
            const manquantes = t.manquantes ?? [];
            const bon = t.trouve && t.ligneEnTetes !== null && !manquantes.some((m) => m.requise);
            return (
              <li key={t.tableau} className="flex items-start gap-1.5">
                {ok(bon)}
                <span>
                  <strong>{t.onglet}</strong> :{' '}
                  {!t.trouve
                    ? 'onglet introuvable'
                    : t.ligneEnTetes === null
                      ? 'en-têtes introuvables'
                      : `en-têtes ligne ${t.ligneEnTetes}, ${t.lignes} lignes`}
                  {manquantes.length > 0 && (
                    <span className="block text-slate-600 dark:text-slate-400">
                      Colonnes manquantes : {manquantes.map((m) => m.libelle).join(', ')}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {d.synthese && (
        <div>
          <h3 className="font-semibold">Synthèse</h3>
          <ul className="mt-1 space-y-1">
            {Object.entries(d.synthese.chiffresCles).map(([k, ligne]) => (
              <li key={k} className="flex items-center gap-1.5">
                {ok(ligne !== null)} {k} {ligne !== null && `(ligne ${ligne})`}
              </li>
            ))}
          </ul>
          <p className="mt-2">
            Lignes de revenus masquées :{' '}
            {d.synthese.lignesMasquees.length ? d.synthese.lignesMasquees.join(', ') : 'aucune'}.
          </p>
        </div>
      )}
    </div>
  );
}

export default function Reglages() {
  const reglages = useReglages();
  const [params] = useSearchParams();
  const actualiser = useActualiser();
  const { data: modele, isFetching, error } = useModele();
  const [brouillon, setBrouillon] = useState(reglages);
  const [voirJeton, setVoirJeton] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [diag, setDiag] = useState<ReponseDiagnostic | null>(null);
  const [diagErreur, setDiagErreur] = useState<string | null>(null);
  const [diagEnCours, setDiagEnCours] = useState(false);

  const erreurUrl = verifierUrlScript(brouillon.urlScript);
  const liensValides =
    lienClasseurValide(brouillon.lienPrincipal) && lienClasseurValide(brouillon.lienTravaux);
  const demo = estModeDemo(reglages);
  const configure = params.get('configure');

  const enregistrer = (ev: FormEvent) => {
    ev.preventDefault();
    if (erreurUrl || !liensValides) return;
    const r = { ...brouillon, urlScript: brouillon.urlScript.trim(), jeton: brouillon.jeton.trim() };
    enregistrerReglages(r);
    setBrouillon(r);
    setMessage('Réglages enregistrés.');
    void actualiser();
  };

  const repasserEnDemo = () => {
    oublierDonnees();
    enregistrerReglages({ ...REGLAGES_VIDES, revenus: false });
    setBrouillon(REGLAGES_VIDES);
    setDiag(null);
    setMessage('Adresse et jeton effacés de ce navigateur : retour au mode démonstration.');
  };

  const lancerDiagnostic = async () => {
    setDiagEnCours(true);
    setDiagErreur(null);
    setDiag(null);
    try {
      setDiag(await diagnostiquer(reglages.urlScript, reglages.jeton));
    } catch (e) {
      setDiagErreur(e instanceof Error ? e.message : String(e));
    } finally {
      setDiagEnCours(false);
    }
  };

  const copierLien = async () => {
    const base = `${location.origin}${location.pathname}`;
    try {
      await navigator.clipboard.writeText(lienConfiguration(base, reglages));
      setMessage(
        'Lien de configuration copié. Il contient le jeton : envoyez-le seulement par un canal privé.',
      );
    } catch {
      setMessage('Copie impossible sur cet appareil.');
    }
  };

  return (
    <div className="space-y-4">
      <TitreEcran sousTitre={demo ? 'Mode démonstration : aucun script configuré.' : 'Connecté au script.'}>
        Réglages
      </TitreEcran>

      {configure === '1' && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
        >
          Configuration reçue par lien et enregistrée sur cet appareil.
        </p>
      )}
      {configure === '0' && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          Lien de configuration incomplet ou invalide : rien n’a été enregistré.
        </p>
      )}
      {message && (
        <p role="status" className="rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
          {message}
        </p>
      )}

      <Carte titre="Données">
        <p className="text-sm">
          {modele
            ? `Dernière lecture : ${date(modele.luLe.slice(0, 10))} à ${modele.luLe.slice(11, 16)}.`
            : 'Aucune donnée lue.'}
        </p>
        {error && <p className="mt-1 text-sm text-red-700 dark:text-red-300">{error.message}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className={boutonPrincipal}
            disabled={isFetching}
            onClick={() => void actualiser()}
          >
            {isFetching ? 'Lecture…' : 'Actualiser'}
          </button>
          {!demo && (
            <button
              type="button"
              className={boutonSecondaire}
              disabled={diagEnCours}
              onClick={() => void lancerDiagnostic()}
            >
              {diagEnCours ? 'Diagnostic…' : 'Diagnostic'}
            </button>
          )}
        </div>
      </Carte>

      {(diag || diagErreur) && (
        <Carte titre="Diagnostic">
          {diagErreur ? (
            <p className="text-sm text-red-700 dark:text-red-300">{diagErreur}</p>
          ) : (
            diag && <Diagnostic d={diag} />
          )}
        </Carte>
      )}

      <Carte titre="Connexion au script">
        <form onSubmit={enregistrer} className="space-y-4">
          <label className="block">
            <span className="text-sm font-medium">Adresse du script (se termine par /exec)</span>
            <input
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              className={champ}
              value={brouillon.urlScript}
              onChange={(e) => setBrouillon({ ...brouillon, urlScript: e.target.value })}
              placeholder="https://script.google.com/macros/s/…/exec"
              aria-invalid={erreurUrl !== null}
            />
            {erreurUrl && (
              <span className="mt-1 block text-sm text-red-700 dark:text-red-300">{erreurUrl}</span>
            )}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Jeton</span>
            <div className="flex gap-2">
              <input
                type={voirJeton ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                className={champ}
                value={brouillon.jeton}
                onChange={(e) => setBrouillon({ ...brouillon, jeton: e.target.value })}
              />
              <button
                type="button"
                className={`${boutonSecondaire} mt-1 shrink-0`}
                onClick={() => setVoirJeton((v) => !v)}
                aria-pressed={voirJeton}
              >
                {voirJeton ? 'Masquer' : 'Afficher'}
              </button>
            </div>
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-teal-700"
              checked={brouillon.revenus}
              onChange={(e) => setBrouillon({ ...brouillon, revenus: e.target.checked })}
            />
            <span className="text-sm">
              Afficher revenus et charges
              <span className="block text-slate-600 dark:text-slate-400">
                Lignes de revenus de « Synthèse », soldes de l’échéancier et onglet « Charges ».
              </span>
            </span>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Lien du classeur principal (facultatif)</span>
            <input
              type="url"
              autoComplete="off"
              className={champ}
              value={brouillon.lienPrincipal}
              onChange={(e) => setBrouillon({ ...brouillon, lienPrincipal: e.target.value })}
              placeholder="https://docs.google.com/spreadsheets/…"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Lien du classeur des travaux (facultatif)</span>
            <input
              type="url"
              autoComplete="off"
              className={champ}
              value={brouillon.lienTravaux}
              onChange={(e) => setBrouillon({ ...brouillon, lienTravaux: e.target.value })}
              placeholder="https://docs.google.com/spreadsheets/…"
            />
          </label>
          {!liensValides && (
            <p className="text-sm text-red-700 dark:text-red-300">
              Les liens des classeurs doivent commencer par https://docs.google.com/spreadsheets/
            </p>
          )}
          <button type="submit" className={boutonPrincipal} disabled={erreurUrl !== null || !liensValides}>
            Enregistrer
          </button>
        </form>
      </Carte>

      {(reglages.lienPrincipal || reglages.lienTravaux) && (
        <Carte titre="Classeurs">
          <ul className="space-y-1">
            {reglages.lienPrincipal && (
              <li>
                <a
                  className="inline-flex min-h-11 items-center font-medium text-teal-800 underline dark:text-teal-300"
                  href={reglages.lienPrincipal}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ouvrir le classeur principal
                </a>
              </li>
            )}
            {reglages.lienTravaux && (
              <li>
                <a
                  className="inline-flex min-h-11 items-center font-medium text-teal-800 underline dark:text-teal-300"
                  href={reglages.lienTravaux}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ouvrir le classeur des travaux
                </a>
              </li>
            )}
          </ul>
        </Carte>
      )}

      {!demo && (
        <Carte titre="Autre téléphone">
          <p className="text-sm">
            Copiez le lien de configuration et ouvrez-le sur l’autre téléphone : l’adresse du script et le
            jeton y seront enregistrés. Le lien contient le jeton : envoyez-le par un canal privé.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={boutonSecondaire} onClick={() => void copierLien()}>
              Copier le lien de configuration
            </button>
            <button type="button" className={boutonSecondaire} onClick={repasserEnDemo}>
              Oublier ce script
            </button>
          </div>
        </Carte>
      )}
    </div>
  );
}
