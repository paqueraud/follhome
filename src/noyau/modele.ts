// Types partagés : la réponse du script et le modèle construit à partir d'elle.
// Le reste de l'application ne connaît que ces types.
import type { Cellule, Grille, Statut, StatutTravaux } from './cellules.ts';
import type { CleChiffre, LigneSynthese } from './synthese.ts';
import type { Classeur, Maison } from './schemas.ts';
import type { MetaSaisie } from './entrees.ts';

/** Réponse de l'action « lire » du script (et du mode démonstration). */
export interface ReponseLire {
  ok: true;
  /** Date et heure de lecture, ISO 8601. */
  luLe: string;
  /** Vrai si les données de revenus et l'onglet « Charges » sont inclus. */
  revenus: boolean;
  principal: Record<string, Grille>;
  travaux: Record<string, Grille>;
  /** Classeur des travaux de la maison vendue (absent s'il n'est pas configuré). */
  travauxVente?: Record<string, Grille>;
  /** Nom de chaque maison, tiré du titre de son classeur des travaux (« X – suivi des travaux »). */
  nomsTravaux?: Partial<Record<Maison, string>>;
  avertissements: string[];
  /** Formules, formats et listes des cellules de saisie (fournis par le script). */
  saisies?: MetaSaisie[];
}

export interface Avertissement {
  onglet: string;
  message: string;
  gravite: 'erreur' | 'info';
}

export interface Repere {
  libelle: string;
  valeur: Cellule;
  /** Valeur lue comme date, si c'en est une. */
  date: string | null;
}

export interface Jalon {
  n: string;
  ligne: number;
  date: string | null;
  libelle: string;
  responsable: string | null;
  statut: Statut | null;
  statutBrut: string | null;
  alerte: string | null;
  commentFaire: string | null;
  regle: string | null;
  /** Texte de « Contrôle de cohérence » quand ce n'est ni vide ni « OK ». */
  avertissement: string | null;
}

export interface Demarche {
  n: string;
  ligne: number;
  categorie: string | null;
  libelle: string;
  statut: Statut | null;
  statutBrut: string | null;
  dateCible: string | null;
  alerte: string | null;
  faitLe: string | null;
  notes: string | null;
  // Fiche issue de « Planification »
  responsable: string | null;
  avecQui: string | null;
  commentFaire: string | null;
  impact: string | null;
  repere: string | null;
  decalage: number | null;
}

export interface PointVigilance {
  n: string;
  ligne: number;
  echeance: string | null;
  libelle: string;
  statut: Statut | null;
  statutBrut: string | null;
  alerte: string | null;
  risque: string | null;
  parade: string | null;
  qui: string | null;
}

export interface Astuce {
  n: string;
  ligne: number;
  theme: string | null;
  libelle: string;
  quand: string | null;
  gain: string | null;
  statut: Statut | null;
  statutBrut: string | null;
  commentFaire: string | null;
  vigilance: string | null;
}

export interface Idee {
  n: string;
  ligne: number;
  theme: string | null;
  libelle: string;
  priorite: string | null;
  pourquoi: string | null;
  comment: string | null;
}

export interface LigneEcheancier {
  n: string;
  date: string | null;
  phase: string | null;
  totalDecaisse: number | null;
  capitalRestant: number | null;
  /** Colonnes de détail, par libellé d'en-tête. */
  detail: Record<string, Cellule>;
}

export interface ChiffreCle {
  libelle: string;
  /** Hypothèse « salaires uniquement ». */
  b: Cellule;
  /** Hypothèse « tous revenus », quand elle existe. */
  c: Cellule;
}

export type GenreLot = 'lot' | 'aleas' | 'total' | 'option';

export interface LotTravaux {
  ligne: number;
  lot: string;
  genre: GenreLot;
  enveloppe: number | null;
  chiffrage: number | null;
  ecartChiffrage: number | null;
  devis: number | null;
  ecartDevis: number | null;
  facture: number | null;
  paye: number | null;
  postes: number | null;
  postesTermines: number | null;
  /** Fraction 0..1. */
  avancement: number | null;
}

export interface Poste {
  ligne: number;
  lot: string;
  poste: string;
  quantite: number | null;
  unite: string | null;
  totalTtc: number | null;
  metier: string | null;
  puFourniture: number | null;
  heuresParUnite: number | null;
  /** Fraction : 0,1 pour 10 %. */
  tva: number | null;
  hypothese: string | null;
  statut: StatutTravaux | null;
  statutBrut: string | null;
  entreprise: string | null;
  devis: number | null;
  facture: number | null;
  paye: number | null;
  datePrevue: string | null;
  notes: string | null;
  /** Autres colonnes de chiffrage (fournitures, main-d'œuvre, heures…), pour la fiche. */
  chiffrage: Record<string, Cellule>;
}

export interface TravauxMaison {
  maison: Maison;
  /** Nom affiché de la maison. */
  nom: string;
  resume: Repere[];
  lots: LotTravaux[];
  aChiffrer: string[];
  postes: Poste[];
  /** Métiers de l'onglet « Taux » (pour le taux horaire d'une tâche). */
  metiers: string[];
}

export interface TableReference {
  classeur: Classeur;
  onglet: string;
  /** Lignes non vides, colonnes vides de fin retirées. */
  lignes: Cellule[][];
}

export interface Modele {
  luLe: string;
  revenus: boolean;
  chiffres: Partial<Record<CleChiffre, ChiffreCle>>;
  synthese: LigneSynthese[];
  hypotheses: Repere[];
  datesCles: Repere[];
  jalons: Jalon[];
  demarches: Demarche[];
  vigilance: PointVigilance[];
  astuces: Astuce[];
  idees: Idee[];
  echeancier: LigneEcheancier[];
  /** Travaux de la maison achetée. */
  travaux: TravauxMaison;
  /** Travaux de la maison vendue, si son classeur est configuré. */
  travauxVente: TravauxMaison | null;
  references: TableReference[];
  charges: TableReference | null;
  avertissements: Avertissement[];
}
