// Ajout d'un jalon, d'une démarche ou d'un point de vigilance.
// Règles partagées par le script (insertion réelle dans le classeur) et l'application
// (affichage immédiat, file hors connexion, mode démonstration).
//
// Principe : une ligne est insérée dans le tableau, au bon endroit, par copie de la ligne
// voisine (formules, listes déroulantes, mises en forme). Les formules copiées sont gardées,
// sauf la date d'un jalon ou d'un point de vigilance, remplacée par « repère + décalage »
// ou par une date fixe. Aucune formule existante n'est jamais modifiée.
import {
  enDate,
  enNombre,
  enStatut,
  enTexte,
  estVide,
  type Cellule,
  type Grille,
  type Statut,
} from './cellules.ts';
import { enNumero } from './analyse.ts';
import { ajouterJours } from './dates.ts';
import { commencePar, memeLibelle, normaliser } from './libelles.ts';
import type { ReponseLire } from './modele.ts';
import { SCHEMAS, type NomTableau } from './schemas.ts';
import { lireTableau, type TableauLu } from './tableaux.ts';

export type TypeAjout = 'jalon' | 'demarche' | 'vigilance';

/** Date d'un nouvel élément : calée sur un repère de « Jalons », ou fixe. */
export type DateAjout =
  { mode: 'repere'; repere: string; decalage: number } | { mode: 'fixe'; valeur: string };

export interface DemandeAjout {
  type: TypeAjout;
  libelle: string;
  date: DateAjout;
  statut: Statut;
  /** Responsable (jalon, démarche) ou « Qui » (vigilance). */
  qui: string;
  /** Démarche : catégorie existante de « À faire ». */
  categorie?: string;
  commentFaire?: string;
  /** Jalon : règle ou délai à respecter. */
  regle?: string;
  /** Démarche : avec qui, impact d'un retard, notes. */
  avecQui?: string;
  impact?: string;
  notes?: string;
  /** Vigilance : risque et parade. */
  risque?: string;
  parade?: string;
}

/** Repère de « DATES CLÉS CALCULÉES », avec la position de sa cellule de date. */
export interface ReperePositionne {
  libelle: string;
  date: string;
  /** Ligne (base 1) et colonne (base 1) de la cellule qui porte la date. */
  ligne: number;
  colonne: number;
}

/** Repère utilisable pour une démarche : libellé de la colonne « Repère » de Planification. */
export interface RepereDemarche {
  libelle: string;
  /** Date du repère si on sait la retrouver, sinon null. */
  date: string | null;
}

/** Ce qu'il faut savoir du classeur pour proposer et valider un ajout. */
export interface ContexteAjout {
  /** Repères de « DATES CLÉS CALCULÉES » (jalons, vigilance). */
  reperes: ReperePositionne[];
  /** Repères déjà employés dans « Planification » (démarches). */
  reperesDemarche: RepereDemarche[];
  /** Catégories de « À faire », dans l'ordre du tableau. */
  categories: string[];
  /** Responsables déjà employés (suggestions). */
  responsables: string[];
}

export const TITRE_DATES_CLES = 'DATES CLÉS CALCULÉES';
const LONGUEUR_LIBELLE_MAX = 300;
const LONGUEUR_TEXTE_MAX = 2000;
const DECALAGE_MAX = 3650;

/** Lit les repères datés de « Jalons », avec leur position (pour écrire une formule). */
export function lireReperes(grille: Grille): ReperePositionne[] {
  const iTitre = grille.findIndex((l) => l.some((c) => commencePar(c, TITRE_DATES_CLES)));
  if (iTitre < 0) return [];
  const reperes: ReperePositionne[] = [];
  for (let i = iTitre + 1; i < grille.length; i++) {
    const ligne = grille[i] ?? [];
    if (ligne.every((c) => estVide(c))) break;
    if (ligne.some((c) => memeLibelle(c, 'N°'))) break;
    const kDate = ligne.findIndex((c) => enDate(c) !== null);
    const kLibelle = ligne.findIndex(
      (c, k) => k !== kDate && typeof c === 'string' && enDate(c) === null && !estVide(c),
    );
    if (kDate < 0 || kLibelle < 0) continue;
    reperes.push({
      libelle: String(ligne[kLibelle]).trim(),
      date: enDate(ligne[kDate])!,
      ligne: i + 1,
      colonne: kDate + 1,
    });
  }
  return reperes;
}

/** Lettre(s) de colonne : 1 → A, 27 → AA. */
export function lettreColonne(n: number): string {
  let s = '';
  let x = n;
  while (x > 0) {
    const r = (x - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
}

/** Formule « repère + décalage », par exemple ='Jalons'!$B$12+30. */
export function formuleRepere(
  r: ReperePositionne,
  decalage: number,
  ongletReperes: string,
  ongletCible: string,
): string {
  const prefixe = memeLibelle(ongletReperes, ongletCible) ? '' : `'${ongletReperes.replace(/'/g, "''")}'!`;
  const adresse = `${prefixe}$${lettreColonne(r.colonne)}$${r.ligne}`;
  if (decalage === 0) return `=${adresse}`;
  return `=${adresse}${decalage > 0 ? '+' : '-'}${Math.abs(decalage)}`;
}

/** Date calculée d'une demande (aaaa-mm-jj), ou null si elle n'est pas connue. */
export function dateDemande(type: TypeAjout, d: DateAjout, c: ContexteAjout): string | null {
  if (d.mode === 'fixe') return enDate(d.valeur);
  const liste: { libelle: string; date: string | null }[] =
    type === 'demarche' ? c.reperesDemarche : c.reperes;
  const r = liste.find((x) => memeLibelle(x.libelle, d.repere));
  return r?.date ? ajouterJours(r.date, d.decalage) : null;
}

function trouverNomOnglet(onglets: Record<string, Grille>, nom: string): string | undefined {
  return Object.keys(onglets).find((k) => normaliser(k) === normaliser(nom));
}

const unique = (liste: string[]) => {
  const vus = new Set<string>();
  return liste.filter((x) => {
    const k = normaliser(x);
    if (!k || vus.has(k)) return false;
    vus.add(k);
    return true;
  });
};

/** Lit, dans les onglets du classeur principal, tout ce qu'il faut pour un ajout. */
export function contexteAjout(principal: Record<string, Grille>): ContexteAjout {
  const grille = (nom: string) => {
    const k = trouverNomOnglet(principal, nom);
    return k ? (principal[k] ?? []) : [];
  };
  const reperes = lireReperes(grille('Jalons'));
  const tJalons = lireTableau(grille(SCHEMAS.jalons.onglet), SCHEMAS.jalons);
  const tAFaire = lireTableau(grille(SCHEMAS.aFaire.onglet), SCHEMAS.aFaire);
  const tPlanif = lireTableau(grille(SCHEMAS.planification.onglet), SCHEMAS.planification);
  const tVigil = lireTableau(grille(SCHEMAS.vigilance.onglet), SCHEMAS.vigilance);

  // Repères des démarches : ceux déjà employés dans Planification (ce sont ceux que ses
  // formules savent lire). Leur date vient des dates clés, sinon d'une ligne qui l'emploie.
  const reperesDemarche: RepereDemarche[] = [];
  for (const l of tPlanif?.lignes ?? []) {
    const libelle = enTexte(l.valeurs.repere ?? null);
    if (!libelle || reperesDemarche.some((r) => memeLibelle(r.libelle, libelle))) continue;
    const cle = reperes.find((r) => memeLibelle(r.libelle, libelle));
    let date = cle?.date ?? null;
    if (!date) {
      const d = enDate(l.valeurs.dateCible ?? null);
      const dec = enNombre(l.valeurs.decalage ?? null);
      if (d && dec !== null) date = ajouterJours(d, -Math.round(dec));
    }
    reperesDemarche.push({ libelle, date });
  }
  // Dans l'ordre chronologique, ceux sans date à la fin.
  reperesDemarche.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  if (reperesDemarche.length === 0)
    reperesDemarche.push(...reperes.map((r) => ({ libelle: r.libelle, date: r.date })));

  const textes = (t: TableauLu | null, cle: string) =>
    (t?.lignes ?? []).map((l) => enTexte(l.valeurs[cle] ?? null)).filter((x): x is string => !!x);
  return {
    reperes,
    reperesDemarche,
    categories: unique(textes(tAFaire, 'categorie')),
    responsables: unique([
      ...textes(tJalons, 'responsable'),
      ...textes(tPlanif, 'responsable'),
      ...textes(tVigil, 'qui'),
    ]).sort((a, b) => a.localeCompare(b, 'fr')),
  };
}

export type ResultatAjout = { ok: true; demande: DemandeAjout } | { ok: false; erreur: string };

const texteOptionnel = (v: unknown, max = LONGUEUR_TEXTE_MAX): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

/** Vérifie et normalise une demande d'ajout. */
export function validerAjout(brut: unknown, c: ContexteAjout): ResultatAjout {
  const d = (brut ?? {}) as Partial<DemandeAjout>;
  if (d.type !== 'jalon' && d.type !== 'demarche' && d.type !== 'vigilance')
    return { ok: false, erreur: 'type_invalide' };
  const libelle = texteOptionnel(d.libelle, LONGUEUR_LIBELLE_MAX);
  if (!libelle) return { ok: false, erreur: 'libelle_manquant' };
  const statut = enStatut(d.statut ?? 'À faire');
  if (!statut) return { ok: false, erreur: 'statut_invalide' };

  let date: DateAjout;
  const dd = d.date as
    Partial<{ mode: string; repere: string; decalage: unknown; valeur: string }> | undefined;
  if (dd?.mode === 'repere') {
    const decalage = enNombre((dd.decalage ?? null) as Cellule);
    if (decalage === null || !Number.isInteger(decalage) || Math.abs(decalage) > DECALAGE_MAX) {
      return { ok: false, erreur: 'decalage_invalide' };
    }
    const liste: { libelle: string }[] = d.type === 'demarche' ? c.reperesDemarche : c.reperes;
    const r = liste.find((x) => memeLibelle(x.libelle, dd.repere));
    if (!r) return { ok: false, erreur: 'repere_introuvable' };
    date = { mode: 'repere', repere: r.libelle, decalage };
  } else if (dd?.mode === 'fixe' && d.type !== 'demarche') {
    const v = enDate((dd.valeur ?? null) as Cellule);
    if (!v) return { ok: false, erreur: 'date_invalide' };
    date = { mode: 'fixe', valeur: v };
  } else {
    // Une démarche est toujours calée sur un repère (colonnes « Repère » et « Décalage » de Planification).
    return { ok: false, erreur: 'date_invalide' };
  }

  const demande: DemandeAjout = { type: d.type, libelle, date, statut, qui: texteOptionnel(d.qui, 100) };
  if (d.type === 'demarche') {
    const cat = c.categories.find((x) => memeLibelle(x, d.categorie));
    if (!cat) return { ok: false, erreur: 'categorie_inconnue' };
    demande.categorie = cat;
    demande.avecQui = texteOptionnel(d.avecQui, 200);
    demande.impact = texteOptionnel(d.impact);
    demande.notes = texteOptionnel(d.notes);
  }
  demande.commentFaire = texteOptionnel(d.commentFaire);
  if (d.type === 'jalon') demande.regle = texteOptionnel(d.regle, 500);
  if (d.type === 'vigilance') {
    demande.risque = texteOptionnel(d.risque);
    demande.parade = texteOptionnel(d.parade);
  }
  return { ok: true, demande };
}

/** Tableau principal de chaque type. */
export const TABLEAU_AJOUT: Record<TypeAjout, NomTableau> = {
  jalon: 'jalons',
  demarche: 'aFaire',
  vigilance: 'vigilance',
};

/** Colonne de date du tableau principal (remplacée par la date de la demande). */
export const COLONNE_DATE: Record<TypeAjout, string> = {
  jalon: 'date',
  demarche: 'dateCible',
  vigilance: 'echeance',
};

/** Prochain numéro libre : plus grand N° numérique des tableaux + 1. */
export function prochainNumero(tableaux: (TableauLu | null)[]): number {
  let max = 0;
  for (const t of tableaux) {
    for (const l of t?.lignes ?? []) {
      const n = enNombre(l.valeurs.n ?? null);
      if (n !== null && n > max) max = n;
    }
  }
  return Math.floor(max) + 1;
}

/**
 * Où insérer. Renvoie la ligne (base 1) après laquelle insérer, ou, si l'élément
 * doit passer en tête du tableau, `{ avant: première ligne }`.
 * Jalon et vigilance : après la dernière ligne datée au plus tard à la même date.
 * Démarche : après la dernière ligne de sa catégorie.
 */
export function positionInsertion(
  t: TableauLu,
  demande: DemandeAjout,
  date: string | null,
): { apres: number } | { avant: number } | null {
  const premiere = t.lignes[0];
  if (!premiere) return null;
  if (demande.type === 'demarche') {
    const dansCategorie = t.lignes.filter((l) => memeLibelle(l.valeurs.categorie, demande.categorie));
    const derniere = dansCategorie[dansCategorie.length - 1];
    return derniere ? { apres: derniere.ligne } : null;
  }
  const colonne = COLONNE_DATE[demande.type];
  if (!date) return { apres: t.lignes[t.lignes.length - 1]!.ligne };
  let apres: number | null = null;
  for (const l of t.lignes) {
    const d = enDate(l.valeurs[colonne] ?? null);
    if (d !== null && d <= date) apres = l.ligne;
  }
  return apres !== null ? { apres } : { avant: premiere.ligne };
}

/** Ligne de Planification après laquelle insérer : celle de la démarche qui précède, sinon la dernière. */
export function positionPlanification(
  tAFaire: TableauLu,
  tPlanif: TableauLu,
  pos: { apres: number } | { avant: number },
): number {
  const precedente = 'apres' in pos ? tAFaire.lignes.find((l) => l.ligne === pos.apres) : undefined;
  const nPrec = precedente ? enNumero(precedente.valeurs.n) : null;
  const lPrec = nPrec ? tPlanif.lignes.find((l) => enNumero(l.valeurs.n) === nPrec) : undefined;
  const derniere = tPlanif.lignes[tPlanif.lignes.length - 1];
  return lPrec?.ligne ?? derniere?.ligne ?? tPlanif.ligneEnTetes;
}

/** Valeurs à écrire, par clé de colonne, pour le tableau principal et pour « Planification ». */
export function valeursAjout(
  demande: DemandeAjout,
  numero: number,
  date: string | null,
): { principal: Record<string, Cellule>; planification?: Record<string, Cellule> } {
  const vide = (s: string | undefined) => (s ? s : null);
  if (demande.type === 'jalon') {
    return {
      principal: {
        n: numero,
        date,
        libelle: demande.libelle,
        responsable: vide(demande.qui),
        statut: demande.statut,
        commentFaire: vide(demande.commentFaire),
        regle: vide(demande.regle),
      },
    };
  }
  if (demande.type === 'vigilance') {
    return {
      principal: {
        n: numero,
        echeance: date,
        libelle: demande.libelle,
        statut: demande.statut,
        risque: vide(demande.risque),
        parade: vide(demande.parade),
        qui: vide(demande.qui),
      },
    };
  }
  const repere = demande.date.mode === 'repere' ? demande.date : null;
  return {
    principal: {
      n: numero,
      categorie: demande.categorie ?? null,
      libelle: demande.libelle,
      statut: demande.statut,
      dateCible: date,
      faitLe: null,
      notes: vide(demande.notes),
    },
    planification: {
      n: numero,
      dateCible: date,
      libelle: demande.libelle,
      responsable: vide(demande.qui),
      statut: demande.statut,
      avecQui: vide(demande.avecQui),
      commentFaire: vide(demande.commentFaire),
      impact: vide(demande.impact),
      repere: repere ? repere.repere : null,
      decalage: repere ? repere.decalage : null,
    },
  };
}

/** Insère une ligne dans une grille (copie), avec les valeurs aux colonnes du tableau. */
function insererDansGrille(
  grille: Grille,
  t: TableauLu,
  position: number,
  valeurs: Record<string, Cellule>,
): Grille {
  const largeur = Math.max(t.enTetes.length, ...Object.values(t.colonnes).map((k) => k + 1));
  const ligne: Cellule[] = Array.from({ length: largeur }, () => null);
  for (const [cle, v] of Object.entries(valeurs)) {
    const k = t.colonnes[cle];
    if (k !== undefined) ligne[k] = v;
  }
  const copie = grille.map((l) => [...l]);
  copie.splice(position - 1, 0, ligne);
  return copie;
}

/**
 * Applique un ajout à une réponse « lire » (affichage immédiat, démonstration).
 * Renvoie null si l'ajout est impossible (tableau, repère ou catégorie introuvable).
 */
export function appliquerAjout(reponse: ReponseLire, demande: DemandeAjout): ReponseLire | null {
  const principal = { ...reponse.principal };
  const date = dateDemande(demande.type, demande.date, contexteAjout(principal));
  if (!date && demande.type !== 'demarche') return null;

  const schema = SCHEMAS[TABLEAU_AJOUT[demande.type]];
  const nom = trouverNomOnglet(principal, schema.onglet);
  if (!nom) return null;
  const t = lireTableau(principal[nom] ?? [], schema);
  if (!t) return null;
  const nomPlanif = trouverNomOnglet(principal, SCHEMAS.planification.onglet);
  const tPlanif = nomPlanif ? lireTableau(principal[nomPlanif] ?? [], SCHEMAS.planification) : null;
  const numero = prochainNumero(demande.type === 'demarche' ? [t, tPlanif] : [t]);
  const pos = positionInsertion(t, demande, date);
  if (!pos) return null;
  const valeurs = valeursAjout(demande, numero, date);

  const ligneInsertion = 'apres' in pos ? pos.apres + 1 : pos.avant;
  principal[nom] = insererDansGrille(principal[nom] ?? [], t, ligneInsertion, valeurs.principal);

  if (valeurs.planification && nomPlanif && tPlanif) {
    // Après la démarche qui précède dans « À faire », sinon en fin de tableau.
    const apres = positionPlanification(t, tPlanif, pos);
    principal[nomPlanif] = insererDansGrille(
      principal[nomPlanif] ?? [],
      tPlanif,
      apres + 1,
      valeurs.planification,
    );
  }
  return { ...reponse, principal };
}
