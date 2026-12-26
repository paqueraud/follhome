// Appels au script Apps Script.
// Requêtes « simples » uniquement (pas d'en-tête personnalisé) : Apps Script ne répond pas
// aux requêtes préliminaires CORS. La redirection vers googleusercontent est suivie par fetch.
import type { ReponseLire } from '../noyau/modele.ts';

export class ErreurScript extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ErreurScript';
  }
}

const MESSAGES: Record<string, string> = {
  jeton_invalide: 'Jeton refusé par le script. Vérifiez le jeton dans Réglages.',
  jeton_non_configure: 'Le script n’a pas de jeton : lancez « initialiser » dans l’éditeur Apps Script.',
  action_inconnue: 'Le script ne connaît pas cette action : il n’est peut-être pas à jour.',
  id_principal_manquant: 'Propriété ID_PRINCIPAL manquante dans le script.',
  erreur_interne: 'Erreur dans le script.',
  noyau_absent:
    'Le fichier Noyau.gs manque dans le projet Apps Script, ou il est vide ou incomplet : recopiez-le en entier (avec Code.gs), enregistrez, puis publiez une nouvelle version.',
  noyau_ancien:
    'Noyau.gs n’est pas à jour dans le projet Apps Script : recopiez-le en entier avec Code.gs, enregistrez, puis publiez une nouvelle version.',
  reseau: 'Pas de réponse du script : vérifiez la connexion et l’adresse.',
  pas_json:
    'Le script n’a pas répondu en JSON. Causes fréquentes : mauvaise adresse, déploiement non accessible à « Tout le monde », ou script non autorisé.',
};

function messagePour(code: string, detail?: string): string {
  const base = MESSAGES[code] ?? `Erreur du script : ${code}.`;
  return detail ? `${base} (${detail})` : base;
}

async function analyser<T>(reponse: Response): Promise<T> {
  const texte = await reponse.text();
  let objet: unknown;
  try {
    objet = JSON.parse(texte);
  } catch {
    throw new ErreurScript('pas_json', messagePour('pas_json'));
  }
  const o = objet as { ok?: boolean; erreur?: string; detail?: string };
  if (o.ok !== true) {
    const code = o.erreur ?? 'erreur_interne';
    throw new ErreurScript(code, messagePour(code, o.detail));
  }
  return objet as T;
}

export async function appelerGet<T>(url: string, parametres: Record<string, string>): Promise<T> {
  const adresse = `${url}?${new URLSearchParams(parametres).toString()}`;
  let reponse: Response;
  try {
    reponse = await fetch(adresse, { method: 'GET', cache: 'no-store', credentials: 'omit' });
  } catch {
    throw new ErreurScript('reseau', messagePour('reseau'));
  }
  return analyser<T>(reponse);
}

export async function appelerPost<T>(url: string, corps: Record<string, unknown>): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(corps),
      credentials: 'omit',
    });
  } catch {
    throw new ErreurScript('reseau', messagePour('reseau'));
  }
  return analyser<T>(reponse);
}

export function lireScript(url: string, jeton: string, revenus: boolean): Promise<ReponseLire> {
  return appelerGet<ReponseLire>(url, { action: 'lire', jeton, ...(revenus ? { revenus: '1' } : {}) });
}

export interface TableauDiagnostic {
  tableau: string;
  classeur: string;
  onglet: string;
  trouve: boolean;
  ligneEnTetes?: number | null;
  lignes?: number;
  manquantes?: { cle: string; libelle: string; requise: boolean }[] | null;
}

export interface ReponseDiagnostic {
  ok: true;
  version: string;
  luLe: string;
  proprietes: Record<string, boolean>;
  classeurs: Record<string, { ouvert: boolean; erreur?: string; fuseau?: string; onglets?: string[] }>;
  tableaux: TableauDiagnostic[];
  synthese: { chiffresCles: Record<string, number | null>; lignesMasquees: number[] } | null;
  /** Dossiers des photos et maquettes 3D (script 1.4.0 et plus). */
  medias?: { dossiers?: Record<string, boolean>; fichiers?: Record<string, number>; erreur?: string };
}

export function diagnostiquer(url: string, jeton: string): Promise<ReponseDiagnostic> {
  return appelerGet<ReponseDiagnostic>(url, { action: 'diagnostic', jeton });
}
