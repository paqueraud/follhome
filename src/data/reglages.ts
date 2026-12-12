// Réglages conservés dans le navigateur (jamais dans le dépôt).
// L'adresse du script et le jeton ne sont jamais écrits dans la console.
import { useSyncExternalStore } from 'react';

export interface Reglages {
  /** Adresse du script (se termine par /exec). Vide : mode démonstration. */
  urlScript: string;
  jeton: string;
  /** Demander au script les revenus et l'onglet « Charges ». */
  revenus: boolean;
  /** Liens vers les deux classeurs, saisis par l'utilisateur. */
  lienPrincipal: string;
  lienTravaux: string;
}

const CLE = 'follhome.reglages';
const EVENEMENT = 'follhome:reglages';

export const REGLAGES_VIDES: Reglages = {
  urlScript: '',
  jeton: '',
  revenus: false,
  lienPrincipal: '',
  lienTravaux: '',
};

let enMemoire: Reglages | null = null;
let brutEnMemoire: string | null = null;

export function lireReglages(): Reglages {
  let brut: string | null;
  try {
    brut = localStorage.getItem(CLE);
  } catch {
    brut = null;
  }
  // Même objet tant que rien n'a changé (exigé par useSyncExternalStore).
  if (enMemoire && brut === brutEnMemoire) return enMemoire;
  brutEnMemoire = brut;
  try {
    enMemoire = brut ? { ...REGLAGES_VIDES, ...(JSON.parse(brut) as Partial<Reglages>) } : REGLAGES_VIDES;
  } catch {
    enMemoire = REGLAGES_VIDES;
  }
  return enMemoire;
}

export function enregistrerReglages(r: Reglages): void {
  localStorage.setItem(CLE, JSON.stringify(r));
  window.dispatchEvent(new Event(EVENEMENT));
}

function sAbonner(rappel: () => void): () => void {
  window.addEventListener(EVENEMENT, rappel);
  window.addEventListener('storage', rappel);
  return () => {
    window.removeEventListener(EVENEMENT, rappel);
    window.removeEventListener('storage', rappel);
  };
}

export function useReglages(): Reglages {
  return useSyncExternalStore(sAbonner, lireReglages, lireReglages);
}

export function estModeDemo(r: Reglages): boolean {
  return !r.urlScript || !r.jeton;
}

const HOTE_SCRIPT = 'https://script.google.com/macros/s/';

/** Vérifie la forme de l'adresse du script. Renvoie un message d'erreur, ou null si elle convient. */
export function verifierUrlScript(url: string): string | null {
  const u = url.trim();
  if (!u) return null;
  if (!u.startsWith(HOTE_SCRIPT)) return 'L’adresse doit commencer par https://script.google.com/macros/s/';
  if (u.endsWith('/dev')) return 'C’est l’adresse de test (/dev) : utilisez celle qui se termine par /exec.';
  if (!u.endsWith('/exec')) return 'L’adresse doit se terminer par /exec.';
  return null;
}

/** Lien de configuration : paramètres dans le fragment, lus puis effacés par l'écran /config. */
export function lienConfiguration(base: string, r: Pick<Reglages, 'urlScript' | 'jeton'>): string {
  const p = new URLSearchParams({ u: r.urlScript, j: r.jeton });
  return `${base}#/config?${p.toString()}`;
}
