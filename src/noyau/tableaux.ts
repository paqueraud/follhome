// Repérage d'un tableau dans une grille par sa ligne d'en-têtes,
// sans aucune adresse de cellule en dur.
import { estVide, type Cellule, type Grille } from './cellules.ts';
import { commencePar, memeLibelle, normaliser } from './libelles.ts';
import type { SchemaColonne, SchemaTableau } from './schemas.ts';

export interface LigneTableau {
  /** Numéro de ligne dans l'onglet (1 = première ligne). */
  ligne: number;
  /** Valeurs des colonnes du schéma, par clé. */
  valeurs: Record<string, Cellule>;
  /** Valeurs des colonnes hors schéma, par libellé d'en-tête d'origine. */
  autres: Record<string, Cellule>;
}

export interface ColonneManquante {
  cle: string;
  libelle: string;
  requise: boolean;
}

export interface TableauLu {
  onglet: string;
  /** Numéro de la ligne d'en-têtes dans l'onglet (1 = première ligne). */
  ligneEnTetes: number;
  /** Index (base 0) de chaque colonne du schéma trouvée. */
  colonnes: Record<string, number>;
  enTetes: string[];
  manquantes: ColonneManquante[];
  lignes: LigneTableau[];
}

function correspond(enTete: Cellule | undefined, colonne: SchemaColonne): boolean {
  if (estVide(enTete ?? null)) return false;
  return colonne.debut ? commencePar(enTete, colonne.libelle) : memeLibelle(enTete, colonne.libelle);
}

function indexer(ligne: Cellule[], schema: SchemaTableau): Record<string, number> {
  const colonnes: Record<string, number> = {};
  for (const col of schema.colonnes) {
    const i = ligne.findIndex((cel) => correspond(cel, col));
    if (i >= 0) colonnes[col.cle] = i;
  }
  return colonnes;
}

/**
 * Cherche la ligne d'en-têtes : la première ligne qui contient le libellé de la
 * première colonne et au moins un autre libellé du schéma.
 */
export function trouverLigneEnTetes(grille: Grille, schema: SchemaTableau): number {
  const premiere = schema.colonnes.find((col) => memeLibelle(col.libelle, schema.premiere));
  for (let i = 0; i < grille.length; i++) {
    const ligne = grille[i] ?? [];
    if (!ligne.some((cel) => memeLibelle(cel, schema.premiere))) continue;
    const trouvees = Object.keys(indexer(ligne, schema)).filter((cle) => cle !== premiere?.cle);
    if (trouvees.length >= 1) return i;
  }
  return -1;
}

/** Lit un tableau. Renvoie null si la ligne d'en-têtes est introuvable. */
export function lireTableau(grille: Grille, schema: SchemaTableau): TableauLu | null {
  const iEnTetes = trouverLigneEnTetes(grille, schema);
  if (iEnTetes < 0) return null;
  const enTetesBruts = grille[iEnTetes] ?? [];
  const colonnes = indexer(enTetesBruts, schema);
  const manquantes = schema.colonnes
    .filter((col) => colonnes[col.cle] === undefined)
    .map((col) => ({ cle: col.cle, libelle: col.libelle, requise: col.requise === true }));

  const indexSchema = new Set(Object.values(colonnes));
  const enTetes = enTetesBruts.map((cel) => (estVide(cel) ? '' : String(cel).trim()));
  const indexCles = schema.cles.map((cle) => colonnes[cle]).filter((i): i is number => i !== undefined);

  const lignes: LigneTableau[] = [];
  for (let i = iEnTetes + 1; i < grille.length; i++) {
    const brut = grille[i] ?? [];
    // Le tableau s'arrête à la première ligne dont les colonnes clés sont toutes vides.
    if (indexCles.length === 0 || indexCles.every((k) => estVide(brut[k] ?? null))) break;
    const valeurs: Record<string, Cellule> = {};
    for (const [cle, k] of Object.entries(colonnes)) valeurs[cle] = brut[k] ?? null;
    const autres: Record<string, Cellule> = {};
    enTetes.forEach((libelle, k) => {
      if (libelle && !indexSchema.has(k)) autres[libelle] = brut[k] ?? null;
    });
    lignes.push({ ligne: i + 1, valeurs, autres });
  }
  return { onglet: schema.onglet, ligneEnTetes: iEnTetes + 1, colonnes, enTetes, manquantes, lignes };
}

/** Cherche une ligne d'un tableau par ses clés (comparaison normalisée). */
export function trouverLigne(tableau: TableauLu, cles: Record<string, Cellule>): LigneTableau | undefined {
  return tableau.lignes.find((l) =>
    Object.entries(cles).every(([cle, v]) => normaliser(l.valeurs[cle]) === normaliser(v)),
  );
}
