// Construction du modèle à partir des grilles renvoyées par le script.
import {
  enDate,
  enNombre,
  enStatut,
  enStatutTravaux,
  enTexte,
  estVide,
  type Cellule,
  type Grille,
} from './cellules.ts';
import { commencePar, memeLibelle, normaliser } from './libelles.ts';
import type {
  Astuce,
  Avertissement,
  ChiffreCle,
  Demarche,
  GenreLot,
  Idee,
  Jalon,
  LigneEcheancier,
  LotTravaux,
  Modele,
  PointVigilance,
  Poste,
  Repere,
  ReponseLire,
  TableReference,
  TravauxMaison,
} from './modele.ts';
import { ONGLET_CHARGES, ONGLETS_REFERENCE, SCHEMAS, type Maison, type NomTableau } from './schemas.ts';
import { analyserSynthese, CHIFFRES_CLES, type CleChiffre, type LigneSynthese } from './synthese.ts';
import { lireTableau, type LigneTableau, type TableauLu } from './tableaux.ts';

/** Cherche un onglet par son nom, comparé après normalisation. */
export function trouverOnglet(onglets: Record<string, Grille>, nom: string): Grille | null {
  const cle = Object.keys(onglets).find((k) => memeLibelle(k, nom));
  return cle === undefined ? null : (onglets[cle] ?? null);
}

/** Numéro « N° » sous forme de texte stable (12 et « 12 » donnent « 12 »). */
export function enNumero(c: Cellule | undefined): string {
  const n = enNombre(c ?? null);
  if (n !== null && typeof c === 'number') return String(n);
  return enTexte(c ?? null) ?? '';
}

function texteStatut(c: Cellule | undefined): string | null {
  return enTexte(c ?? null);
}

/** Lit un tableau décrit par son schéma, en consignant les problèmes. */
export function lireTableauNomme(
  reponse: Pick<ReponseLire, 'principal' | 'travaux'>,
  nom: NomTableau,
  avertissements: Avertissement[],
): TableauLu | null {
  return lireTableauDans(reponse[SCHEMAS[nom].classeur], nom, avertissements);
}

/** Comme lireTableauNomme, dans des onglets donnés ; `prefixe` précise l'onglet des avertissements. */
export function lireTableauDans(
  onglets: Record<string, Grille>,
  nom: NomTableau,
  avertissements: Avertissement[],
  prefixe = '',
): TableauLu | null {
  const schema = SCHEMAS[nom];
  const nomOnglet = prefixe + schema.onglet;
  const grille = trouverOnglet(onglets, schema.onglet);
  if (!grille) {
    avertissements.push({ onglet: nomOnglet, message: 'Onglet introuvable.', gravite: 'erreur' });
    return null;
  }
  const tableau = lireTableau(grille, schema);
  if (!tableau) {
    avertissements.push({
      onglet: nomOnglet,
      message: `Ligne d’en-têtes introuvable (première colonne « ${schema.premiere} » attendue).`,
      gravite: 'erreur',
    });
    return null;
  }
  for (const m of tableau.manquantes) {
    avertissements.push({
      onglet: nomOnglet,
      message: `Colonne « ${m.libelle} » introuvable.`,
      gravite: m.requise ? 'erreur' : 'info',
    });
  }
  return tableau;
}

const v = (l: LigneTableau, cle: string): Cellule => l.valeurs[cle] ?? null;
const texte = (l: LigneTableau, cle: string) => enTexte(v(l, cle));
const nombre = (l: LigneTableau, cle: string) => enNombre(v(l, cle));
const date = (l: LigneTableau, cle: string) => enDate(v(l, cle));

/** Un contrôle de cohérence vide ou « OK » n'est pas un avertissement. */
export function avertissementCoherence(c: Cellule): string | null {
  const t = enTexte(c);
  if (t === null || memeLibelle(t, 'OK')) return null;
  return t;
}

function lireJalons(t: TableauLu | null): Jalon[] {
  if (!t) return [];
  return t.lignes.map((l) => ({
    n: enNumero(v(l, 'n')),
    ligne: l.ligne,
    date: date(l, 'date'),
    libelle: texte(l, 'libelle') ?? '',
    responsable: texte(l, 'responsable'),
    statut: enStatut(v(l, 'statut')),
    statutBrut: texteStatut(v(l, 'statut')),
    alerte: texte(l, 'alerte'),
    commentFaire: texte(l, 'commentFaire'),
    regle: texte(l, 'regle'),
    avertissement: avertissementCoherence(v(l, 'controle')),
  }));
}

function lireDemarches(aFaire: TableauLu | null, planif: TableauLu | null): Demarche[] {
  if (!aFaire) return [];
  const fiches = new Map<string, LigneTableau>();
  for (const l of planif?.lignes ?? []) fiches.set(enNumero(v(l, 'n')), l);
  return aFaire.lignes.map((l) => {
    const n = enNumero(v(l, 'n'));
    const p = fiches.get(n);
    return {
      n,
      ligne: l.ligne,
      categorie: texte(l, 'categorie'),
      libelle: texte(l, 'libelle') ?? '',
      statut: enStatut(v(l, 'statut')),
      statutBrut: texteStatut(v(l, 'statut')),
      dateCible: date(l, 'dateCible') ?? (p ? date(p, 'dateCible') : null),
      alerte: texte(l, 'alerte'),
      faitLe: date(l, 'faitLe'),
      notes: texte(l, 'notes'),
      responsable: p ? texte(p, 'responsable') : null,
      avecQui: p ? texte(p, 'avecQui') : null,
      commentFaire: p ? texte(p, 'commentFaire') : null,
      impact: p ? texte(p, 'impact') : null,
      repere: p ? texte(p, 'repere') : null,
      decalage: p ? nombre(p, 'decalage') : null,
    };
  });
}

function lireVigilance(t: TableauLu | null): PointVigilance[] {
  if (!t) return [];
  return t.lignes.map((l) => ({
    n: enNumero(v(l, 'n')),
    ligne: l.ligne,
    echeance: date(l, 'echeance'),
    libelle: texte(l, 'libelle') ?? '',
    statut: enStatut(v(l, 'statut')),
    statutBrut: texteStatut(v(l, 'statut')),
    alerte: texte(l, 'alerte'),
    risque: texte(l, 'risque'),
    parade: texte(l, 'parade'),
    qui: texte(l, 'qui'),
  }));
}

function lireAstuces(t: TableauLu | null): Astuce[] {
  if (!t) return [];
  return t.lignes.map((l) => ({
    n: enNumero(v(l, 'n')),
    ligne: l.ligne,
    theme: texte(l, 'theme'),
    libelle: texte(l, 'libelle') ?? '',
    quand: texte(l, 'quand'),
    gain: texte(l, 'gain'),
    statut: enStatut(v(l, 'statut')),
    statutBrut: texteStatut(v(l, 'statut')),
    commentFaire: texte(l, 'commentFaire'),
    vigilance: texte(l, 'vigilance'),
  }));
}

function lireIdees(t: TableauLu | null): Idee[] {
  if (!t) return [];
  return t.lignes.map((l) => ({
    n: enNumero(v(l, 'n')),
    ligne: l.ligne,
    theme: texte(l, 'theme'),
    libelle: texte(l, 'libelle') ?? '',
    priorite: texte(l, 'priorite'),
    pourquoi: texte(l, 'pourquoi'),
    comment: texte(l, 'comment'),
  }));
}

function lireEcheancier(t: TableauLu | null): LigneEcheancier[] {
  if (!t) return [];
  return t.lignes
    .filter((l) => date(l, 'date') !== null || nombre(l, 'capitalRestant') !== null)
    .map((l) => ({
      n: enNumero(v(l, 'n')),
      date: date(l, 'date'),
      phase: texte(l, 'phase'),
      totalDecaisse: nombre(l, 'totalDecaisse'),
      capitalRestant: nombre(l, 'capitalRestant'),
      detail: l.autres,
    }));
}

export function genreLot(lot: string): GenreLot {
  const n = normaliser(lot);
  if (n.startsWith('total')) return 'total';
  if (n.startsWith('aléas') || n.startsWith('aleas')) return 'aleas';
  if (n.includes('option')) return 'option';
  return 'lot';
}

function lireLots(t: TableauLu | null): LotTravaux[] {
  if (!t) return [];
  return t.lignes.map((l) => {
    const lot = texte(l, 'lot') ?? '';
    return {
      ligne: l.ligne,
      lot,
      genre: genreLot(lot),
      enveloppe: nombre(l, 'enveloppe'),
      chiffrage: nombre(l, 'chiffrage'),
      ecartChiffrage: nombre(l, 'ecartChiffrage'),
      devis: nombre(l, 'devis'),
      ecartDevis: nombre(l, 'ecartDevis'),
      facture: nombre(l, 'facture'),
      paye: nombre(l, 'paye'),
      postes: nombre(l, 'postes'),
      postesTermines: nombre(l, 'postesTermines'),
      avancement: nombre(l, 'avancement'),
    };
  });
}

const CHIFFRAGE_DETAIL = [
  'fournituresHt',
  'mainOeuvreHt',
  'heures',
  'tauxHoraire',
  'puFourniture',
  'heuresParUnite',
  'tva',
];

function lirePostes(t: TableauLu | null): Poste[] {
  if (!t) return [];
  return t.lignes.map((l) => {
    const chiffrage: Record<string, Cellule> = {};
    for (const cle of CHIFFRAGE_DETAIL) {
      const col = SCHEMAS.detail.colonnes.find((c) => c.cle === cle);
      if (col && !estVide(v(l, cle))) chiffrage[col.libelle] = v(l, cle);
    }
    return {
      ligne: l.ligne,
      lot: texte(l, 'lot') ?? '',
      poste: texte(l, 'poste') ?? '',
      quantite: nombre(l, 'quantite'),
      unite: texte(l, 'unite'),
      totalTtc: nombre(l, 'totalTtc'),
      metier: texte(l, 'metier'),
      puFourniture: nombre(l, 'puFourniture'),
      heuresParUnite: nombre(l, 'heuresParUnite'),
      tva: nombre(l, 'tva'),
      hypothese: texte(l, 'hypothese'),
      statut: enStatutTravaux(v(l, 'statut')),
      statutBrut: texteStatut(v(l, 'statut')),
      entreprise: texte(l, 'entreprise'),
      devis: nombre(l, 'devis'),
      facture: nombre(l, 'facture'),
      paye: nombre(l, 'paye'),
      datePrevue: date(l, 'datePrevue'),
      notes: texte(l, 'notes'),
      chiffrage,
    };
  });
}

function ligneVide(ligne: Cellule[] | undefined): boolean {
  return !ligne || ligne.every((c) => estVide(c));
}

/**
 * Lit un bloc « titre puis lignes libellé / valeur » jusqu'à la première ligne vide.
 * Le libellé est la cellule de texte la plus « littéraire » ; la valeur est la première
 * autre cellule non vide. Aucune colonne n'est supposée.
 */
export function lireBlocLibelleValeur(grille: Grille, titre: string): Repere[] | null {
  const iTitre = grille.findIndex((ligne) => ligne.some((c) => commencePar(c, titre)));
  if (iTitre < 0) return null;
  const reperes: Repere[] = [];
  for (let i = iTitre + 1; i < grille.length; i++) {
    const ligne = grille[i];
    if (ligneVide(ligne)) break;
    const cellules = (ligne ?? []).filter((c) => !estVide(c));
    // Une ligne d'en-têtes de tableau (« N° », « Lot ») termine le bloc.
    if (cellules.some((c) => memeLibelle(c, 'N°'))) break;
    // Le libellé est la cellule de texte (hors date) qui contient le plus de lettres :
    // une valeur textuelle (« 0 sur 92 », « 3 mois ») en a moins que son libellé.
    const lettres = (c: Cellule) => (String(c).match(/\p{L}/gu) ?? []).length;
    const textes = cellules.filter((c) => typeof c === 'string' && enDate(c) === null && lettres(c) > 0);
    const libelleCel = textes.reduce<Cellule | undefined>(
      (meilleur, c) => (meilleur === undefined || lettres(c) > lettres(meilleur) ? c : meilleur),
      undefined,
    );
    if (libelleCel === undefined) continue;
    const valeur = cellules.find((c) => c !== libelleCel) ?? null;
    reperes.push({ libelle: String(libelleCel).trim(), valeur, date: enDate(valeur) });
  }
  return reperes;
}

/** Liste « À CHIFFRER EN PLUS » : premières cellules de texte jusqu'à une ligne vide. */
function lireListe(grille: Grille, titre: string): string[] {
  const iTitre = grille.findIndex((ligne) => ligne.some((c) => commencePar(c, titre)));
  if (iTitre < 0) return [];
  const liste: string[] = [];
  for (let i = iTitre + 1; i < grille.length; i++) {
    const ligne = grille[i];
    if (ligneVide(ligne)) break;
    const t = (ligne ?? []).map((c) => enTexte(c)).filter((c): c is string => c !== null);
    if (t.length) liste.push(t.join(' – '));
  }
  return liste;
}

export function tableReference(
  classeur: 'principal' | 'travaux',
  onglet: string,
  grille: Grille,
): TableReference {
  const lignes = grille.filter((l) => !ligneVide(l));
  let largeur = 0;
  for (const l of lignes) {
    for (let k = l.length - 1; k >= 0; k--) {
      if (!estVide(l[k] ?? null)) {
        largeur = Math.max(largeur, k + 1);
        break;
      }
    }
  }
  return { classeur, onglet, lignes: lignes.map((l) => l.slice(0, largeur)) };
}

function lireChiffres(synthese: LigneSynthese[]): Partial<Record<CleChiffre, ChiffreCle>> {
  const chiffres: Partial<Record<CleChiffre, ChiffreCle>> = {};
  const candidats = [
    ...synthese.filter((l) => l.genre === 'valeur' && memeLibelle(l.bloc, 'TABLEAU DE BORD')),
    ...synthese.filter((l) => l.genre === 'valeur'),
  ];
  for (const [cle, test] of Object.entries(CHIFFRES_CLES) as [CleChiffre, (l: string) => boolean][]) {
    const l = candidats.find((x) => test(x.libelle));
    if (l) chiffres[cle] = { libelle: l.libelle, b: l.b, c: l.c };
  }
  return chiffres;
}

/** Nom affiché d'une maison : titre de son classeur, sinon un nom générique. */
export function nomMaison(reponse: Pick<ReponseLire, 'nomsTravaux'>, maison: Maison): string {
  const nom = reponse.nomsTravaux?.[maison]?.trim();
  if (nom) return nom;
  return maison === 'achat' ? 'Maison achetée' : 'Maison vendue';
}

/** Nom de maison tiré du titre d'un classeur : « X – suivi des travaux » → « X ». */
export function nomDepuisTitre(titre: string): string {
  return titre.replace(/\s*[–—-]\s*suivi des travaux.*$/i, '').trim();
}

/** Première colonne de l'onglet « Taux » (métiers), sous l'en-tête « Métier ». */
export function lireMetiers(onglets: Record<string, Grille>): string[] {
  const grille = trouverOnglet(onglets, 'Taux') ?? [];
  const i = grille.findIndex((l) => memeLibelle(l[0] ?? null, 'Métier'));
  if (i < 0) return [];
  const metiers: string[] = [];
  for (const l of grille.slice(i + 1)) {
    const t = enTexte(l[0] ?? null);
    if (!t) break;
    if (!metiers.includes(t)) metiers.push(t);
  }
  return metiers;
}

/** Travaux d'une maison, à partir des onglets de son classeur. */
export function construireTravaux(
  onglets: Record<string, Grille>,
  maison: Maison,
  nom: string,
  avertissements: Avertissement[],
): TravauxMaison {
  const prefixe = maison === 'vente' ? `${nom} : ` : '';
  const grilleSuivi = trouverOnglet(onglets, 'Suivi');
  return {
    maison,
    nom,
    resume: (grilleSuivi && lireBlocLibelleValeur(grilleSuivi, 'EN RÉSUMÉ')) || [],
    lots: lireLots(lireTableauDans(onglets, 'suiviLots', avertissements, prefixe)),
    aChiffrer: grilleSuivi ? lireListe(grilleSuivi, 'À CHIFFRER EN PLUS') : [],
    postes: lirePostes(lireTableauDans(onglets, 'detail', avertissements, prefixe)),
    metiers: lireMetiers(onglets),
  };
}

export function construireModele(reponse: ReponseLire): Modele {
  const avertissements: Avertissement[] = reponse.avertissements.map((message) => ({
    onglet: '',
    message,
    gravite: 'info',
  }));
  const lire = (nom: NomTableau) => lireTableauNomme(reponse, nom, avertissements);

  const grilleSynthese = trouverOnglet(reponse.principal, 'Synthèse');
  if (!grilleSynthese)
    avertissements.push({ onglet: 'Synthèse', message: 'Onglet introuvable.', gravite: 'erreur' });
  const synthese = grilleSynthese
    ? analyserSynthese(grilleSynthese).filter((l) => reponse.revenus || !l.sensible)
    : [];
  const chiffres = lireChiffres(synthese);
  if (grilleSynthese) {
    for (const cle of Object.keys(CHIFFRES_CLES) as CleChiffre[]) {
      if (!chiffres[cle]) {
        avertissements.push({
          onglet: 'Synthèse',
          message: `Chiffre clé introuvable : ${cle}.`,
          gravite: 'info',
        });
      }
    }
  }

  const grilleJalons = trouverOnglet(reponse.principal, 'Jalons');
  const hypotheses = grilleJalons ? lireBlocLibelleValeur(grilleJalons, 'HYPOTHÈSES DE CALENDRIER') : null;
  const datesCles = grilleJalons ? lireBlocLibelleValeur(grilleJalons, 'DATES CLÉS CALCULÉES') : null;
  if (grilleJalons && hypotheses === null) {
    avertissements.push({
      onglet: 'Jalons',
      message: 'Bloc « HYPOTHÈSES DE CALENDRIER » introuvable.',
      gravite: 'info',
    });
  }
  if (grilleJalons && datesCles === null) {
    avertissements.push({
      onglet: 'Jalons',
      message: 'Bloc « DATES CLÉS CALCULÉES » introuvable.',
      gravite: 'info',
    });
  }

  const references = ONGLETS_REFERENCE.flatMap(({ classeur, onglet }) => {
    const g = trouverOnglet(reponse[classeur], onglet);
    return g ? [tableReference(classeur, onglet, g)] : [];
  });
  const grilleCharges = reponse.revenus ? trouverOnglet(reponse.principal, ONGLET_CHARGES) : null;

  return {
    luLe: reponse.luLe,
    revenus: reponse.revenus,
    chiffres,
    synthese,
    hypotheses: hypotheses ?? [],
    datesCles: (datesCles ?? []).filter((r) => r.date !== null),
    jalons: lireJalons(lire('jalons')),
    demarches: lireDemarches(lire('aFaire'), lire('planification')),
    vigilance: lireVigilance(lire('vigilance')),
    astuces: lireAstuces(lire('astuces')),
    idees: lireIdees(lire('divers')),
    echeancier: lireEcheancier(lire('echeancier')),
    travaux: construireTravaux(reponse.travaux, 'achat', nomMaison(reponse, 'achat'), avertissements),
    travauxVente: reponse.travauxVente
      ? construireTravaux(reponse.travauxVente, 'vente', nomMaison(reponse, 'vente'), avertissements)
      : null,
    references,
    charges: grilleCharges ? tableReference('principal', ONGLET_CHARGES, grilleCharges) : null,
    avertissements,
  };
}
