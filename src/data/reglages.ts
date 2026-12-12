// Réglages conservés dans le navigateur (jamais dans le dépôt).
// L'adresse du script et le jeton ne sont jamais écrits dans la console.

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

export const REGLAGES_VIDES: Reglages = {
  urlScript: '',
  jeton: '',
  revenus: false,
  lienPrincipal: '',
  lienTravaux: '',
};

export function lireReglages(): Reglages {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return REGLAGES_VIDES;
    return { ...REGLAGES_VIDES, ...(JSON.parse(brut) as Partial<Reglages>) };
  } catch {
    return REGLAGES_VIDES;
  }
}

export function enregistrerReglages(r: Reglages): void {
  localStorage.setItem(CLE, JSON.stringify(r));
}

export function estModeDemo(r: Reglages): boolean {
  return !r.urlScript || !r.jeton;
}
