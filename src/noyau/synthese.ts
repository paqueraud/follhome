// Lecture de l'onglet « Synthèse » : A = libellé, B = valeur (salaires uniquement),
// C = valeur (tous revenus) quand elle existe, D = commentaire. Les colonnes sont
// repérées par rapport à la colonne des libellés, elle-même repérée par le titre
// « TABLEAU DE BORD ».
import { estVide, type Cellule, type Grille } from './cellules.ts';
import { commencePar, memeLibelle, normaliser } from './libelles.ts';

export type GenreLigneSynthese = 'titre' | 'sousTitre' | 'valeur';

export interface LigneSynthese {
  ligne: number;
  genre: GenreLigneSynthese;
  /** Titre du bloc en majuscules qui contient la ligne. */
  bloc: string | null;
  /** Sous-titre en cours dans le bloc. */
  sousBloc: string | null;
  libelle: string;
  b: Cellule;
  c: Cellule;
  d: Cellule;
  /** Toutes les cellules à partir de la colonne des libellés (tableaux de sensibilité). */
  cellules: Cellule[];
  /** Ligne qui révèle les revenus du foyer. */
  sensible: boolean;
}

const TITRE_REPERE = 'TABLEAU DE BORD';

/** Libellés du bloc 3 qui révèlent les revenus (comparés en début de libellé). */
export const LIBELLES_REVENUS = [
  'Revenus mensuels retenus',
  'Mensualité maximale',
  'Reste à vivre',
  'Écart avec le reste à vivre théorique',
  'Solde après charges courantes',
];
/** Sous-bloc des données d'entrée entièrement sensible. */
export const SOUS_BLOC_REVENUS = 'Revenus et charges';
/**
 * Mots qui signalent qu'un sous-titre ouvre un sous-bloc non sensible, et donc
 * referme le sous-bloc « Revenus et charges ». Sans un tel sous-titre, la zone
 * sensible court jusqu'au bloc en majuscules suivant (par prudence).
 */
const MOTS_SOUS_BLOC_NON_SENSIBLE = [
  'prêt',
  'pret',
  'crédit',
  'credit',
  'taux',
  'apport',
  'projet',
  'achat',
  'vente',
  'relais',
  'notaire',
  'assurance',
  'durée',
  'frais',
  'bien',
  'travaux',
];

/** Titre de bloc : écrit en majuscules, ou numéroté (« 3. SYNTHÈSE – le crédit passe-t-il ? »). */
function estTitreBloc(texte: string): boolean {
  if (/^\d+\.\s/.test(texte)) return true;
  return /\p{L}/u.test(texte) && texte === texte.toUpperCase();
}

/** Colonne des libellés : celle qui contient « TABLEAU DE BORD », sinon la première. */
export function colonneLibelles(grille: Grille): number {
  for (const ligne of grille) {
    const i = ligne.findIndex((cel) => memeLibelle(cel, TITRE_REPERE));
    if (i >= 0) return i;
  }
  return 0;
}

export function analyserSynthese(grille: Grille): LigneSynthese[] {
  const col = colonneLibelles(grille);
  const resultat: LigneSynthese[] = [];
  let bloc: string | null = null;
  let sousBloc: string | null = null;
  let zoneRevenus = false;

  grille.forEach((brut, i) => {
    const cellules = brut.slice(col);
    const libelleCel = cellules[0] ?? null;
    if (cellules.every((cel) => estVide(cel))) return;
    const libelle = estVide(libelleCel) ? '' : String(libelleCel).trim();
    const valeursVides = cellules.slice(1).every((cel) => estVide(cel));

    let genre: GenreLigneSynthese = 'valeur';
    if (libelle && valeursVides) {
      if (estTitreBloc(libelle)) {
        genre = 'titre';
        bloc = libelle;
        sousBloc = null;
        zoneRevenus = false;
      } else {
        genre = 'sousTitre';
        const n = normaliser(libelle);
        if (commencePar(libelle, SOUS_BLOC_REVENUS)) {
          zoneRevenus = true;
        } else if (zoneRevenus && MOTS_SOUS_BLOC_NON_SENSIBLE.some((m) => n.includes(m))) {
          zoneRevenus = false;
        }
        sousBloc = libelle;
      }
    }

    const sensible =
      genre !== 'titre' && (zoneRevenus || LIBELLES_REVENUS.some((l) => commencePar(libelle, l)));

    resultat.push({
      ligne: i + 1,
      genre,
      bloc,
      sousBloc,
      libelle,
      b: cellules[1] ?? null,
      c: cellules[2] ?? null,
      d: cellules[3] ?? null,
      cellules,
      sensible,
    });
  });
  return resultat;
}

/** Les chiffres clés du bloc « TABLEAU DE BORD », repérés par leur libellé. */
export const CHIFFRES_CLES = {
  creditPendantRelais: (l: string) => commencePar(l, 'Le crédit passe-t-il pendant le relais'),
  creditApresVente: (l: string) => commencePar(l, 'Le crédit passe-t-il après la vente'),
  tauxEndettementRelais: (l: string) => commencePar(l, 'Taux d’endettement pendant le relais'),
  mensualiteRelais: (l: string) => commencePar(l, 'Mensualité payée pendant le prêt relais'),
  mensualiteApresVente: (l: string) => commencePar(l, 'Nouvelle mensualité après la vente'),
  coutRelais: (l: string) => memeLibelle(l, 'Coût total du prêt relais'),
  coutCredit: (l: string) => memeLibelle(l, 'Coût total du crédit'),
  venteVisee: (l: string) => commencePar(l, 'Vente') && normaliser(l).includes('visée (fin du relais)'),
  derniereEcheance: (l: string) => commencePar(l, 'Dernière échéance du prêt classique'),
} satisfies Record<string, (libelle: string) => boolean>;

export type CleChiffre = keyof typeof CHIFFRES_CLES;
