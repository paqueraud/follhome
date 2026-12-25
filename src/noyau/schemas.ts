// Description des tableaux attendus dans les classeurs : libellés d'en-tête,
// colonnes obligatoires, colonnes modifiables. Partagée par l'analyse, le diagnostic
// et le contrôle des écritures du script.

export type Classeur = 'principal' | 'travaux';

/**
 * Maison dont on suit les travaux : celle qu'on achète (classeur des travaux, ID_TRAVAUX)
 * ou celle qu'on vend (second classeur de même structure, ID_TRAVAUX_VENTE).
 */
export type Maison = 'achat' | 'vente';
export const MAISONS: Maison[] = ['achat', 'vente'];

export function estMaison(m: unknown): m is Maison {
  return m === 'achat' || m === 'vente';
}

export interface SchemaColonne {
  /** Clé interne, stable, utilisée dans le code. */
  cle: string;
  /** Libellé d'en-tête attendu dans le classeur. */
  libelle: string;
  /** Si vrai, l'en-tête doit seulement commencer par ce libellé. */
  debut?: boolean;
  /** Si vrai, son absence est signalée comme une erreur (sinon simple avertissement). */
  requise?: boolean;
}

export interface SchemaTableau {
  classeur: Classeur;
  onglet: string;
  /** Libellé de la première colonne, qui sert à repérer la ligne d'en-têtes. */
  premiere: string;
  colonnes: SchemaColonne[];
  /** Colonnes qui identifient une ligne (« N° », ou Lot + Poste). */
  cles: string[];
  /** Colonne qui sert de libellé de contrôle avant écriture. */
  colonneLibelle: string;
  /** Liste fermée des colonnes que l'application peut écrire. */
  modifiables: string[];
}

const c = (cle: string, libelle: string, options: Partial<SchemaColonne> = {}): SchemaColonne => ({
  cle,
  libelle,
  ...options,
});

export const SCHEMAS = {
  jalons: {
    classeur: 'principal',
    onglet: 'Jalons',
    premiere: 'N°',
    cles: ['n'],
    colonneLibelle: 'libelle',
    colonnes: [
      c('n', 'N°', { requise: true }),
      c('date', 'Date', { requise: true }),
      c('libelle', 'Jalon', { requise: true }),
      c('responsable', 'Responsable'),
      c('statut', 'Statut', { requise: true }),
      c('alerte', 'Alerte'),
      c('commentFaire', 'Comment faire'),
      c('regle', 'Règle ou délai à respecter'),
      c('controle', 'Contrôle de cohérence'),
    ],
    modifiables: ['statut'],
  },
  aFaire: {
    classeur: 'principal',
    onglet: 'À faire',
    premiere: 'N°',
    cles: ['n'],
    colonneLibelle: 'libelle',
    colonnes: [
      c('n', 'N°', { requise: true }),
      c('categorie', 'Catégorie'),
      c('libelle', 'À faire', { requise: true }),
      c('statut', 'Statut', { requise: true }),
      c('dateCible', 'Date cible'),
      c('alerte', 'Alerte'),
      c('faitLe', 'Fait le'),
      c('notes', 'Notes'),
    ],
    modifiables: ['statut', 'faitLe', 'notes'],
  },
  planification: {
    classeur: 'principal',
    onglet: 'Planification',
    premiere: 'N°',
    cles: ['n'],
    colonneLibelle: 'libelle',
    colonnes: [
      c('n', 'N°', { requise: true }),
      c('dateCible', 'Date cible'),
      c('libelle', 'À faire'),
      c('responsable', 'Responsable'),
      c('statut', 'Statut'),
      c('alerte', 'Alerte'),
      c('avecQui', 'Avec qui'),
      c('commentFaire', 'Comment faire'),
      c('impact', 'Impact si ce n’est pas fait à temps', { debut: true }),
      c('repere', 'Repère'),
      c('decalage', 'Décalage', { debut: true }),
    ],
    modifiables: [],
  },
  vigilance: {
    classeur: 'principal',
    onglet: 'Points de vigilance',
    premiere: 'N°',
    cles: ['n'],
    colonneLibelle: 'libelle',
    colonnes: [
      c('n', 'N°', { requise: true }),
      c('echeance', 'Échéance', { requise: true }),
      c('libelle', 'Point de vigilance', { requise: true }),
      c('statut', 'Statut', { requise: true }),
      c('alerte', 'Alerte'),
      c('risque', 'Risque si on le rate'),
      c('parade', 'Parade'),
      c('qui', 'Qui'),
    ],
    modifiables: ['statut'],
  },
  astuces: {
    classeur: 'principal',
    onglet: 'Astuces',
    premiere: 'N°',
    cles: ['n'],
    colonneLibelle: 'libelle',
    colonnes: [
      c('n', 'N°', { requise: true }),
      c('theme', 'Thème'),
      c('libelle', 'Astuce', { requise: true }),
      c('quand', 'Quand'),
      c('gain', 'Gain possible'),
      c('statut', 'Statut'),
      c('commentFaire', 'Comment faire concrètement'),
      c('vigilance', 'Vigilance'),
    ],
    modifiables: ['statut'],
  },
  divers: {
    classeur: 'principal',
    onglet: 'Divers',
    premiere: 'N°',
    cles: ['n'],
    colonneLibelle: 'libelle',
    colonnes: [
      c('n', 'N°', { requise: true }),
      c('theme', 'Thème'),
      c('libelle', 'Idée ou recommandation', { requise: true }),
      c('priorite', 'Priorité'),
      c('pourquoi', 'Pourquoi'),
      c('comment', 'Comment s’y prendre'),
    ],
    modifiables: [],
  },
  echeancier: {
    classeur: 'principal',
    onglet: 'Échéancier',
    premiere: 'N°',
    cles: ['n'],
    colonneLibelle: 'date',
    colonnes: [
      c('n', 'N°', { requise: true }),
      c('date', 'Date', { requise: true }),
      c('phase', 'Phase'),
      c('totalDecaisse', 'TOTAL DÉCAISSÉ DANS LE MOIS', { debut: true }),
      c('capitalRestant', 'Capital restant dû', { requise: true }),
    ],
    modifiables: [],
  },
  suiviLots: {
    classeur: 'travaux',
    onglet: 'Suivi',
    premiere: 'Lot',
    cles: ['lot'],
    colonneLibelle: 'lot',
    colonnes: [
      c('lot', 'Lot', { requise: true }),
      c('enveloppe', 'Enveloppe de 1re passe'),
      c('chiffrage', 'Chiffrage détaillé TTC'),
      c('ecartChiffrage', 'Écart (chiffrage', { debut: true }),
      c('devis', 'Devis retenus TTC'),
      c('ecartDevis', 'Écart (devis', { debut: true }),
      c('facture', 'Facturé TTC'),
      c('paye', 'Payé TTC'),
      c('postes', 'Postes'),
      c('postesTermines', 'Postes terminés'),
      c('avancement', 'Avancement'),
    ],
    modifiables: [],
  },
  detail: {
    classeur: 'travaux',
    onglet: 'Détail',
    premiere: 'Lot',
    cles: ['lot', 'poste'],
    colonneLibelle: 'poste',
    colonnes: [
      c('lot', 'Lot', { requise: true }),
      c('poste', 'Poste', { requise: true }),
      c('quantite', 'Qté'),
      c('unite', 'Unité'),
      c('totalTtc', 'Total TTC'),
      c('fournituresHt', 'Fournitures HT'),
      c('mainOeuvreHt', 'Main-d’œuvre HT'),
      c('heures', 'Heures'),
      c('tauxHoraire', 'Taux horaire HT'),
      c('puFourniture', 'PU fourniture HT'),
      c('heuresParUnite', 'Heures par unité'),
      c('metier', 'Métier'),
      c('tva', 'TVA'),
      c('hypothese', 'Hypothèse'),
      c('statut', 'Statut', { requise: true }),
      c('entreprise', 'Entreprise', { debut: true }),
      c('devis', 'Devis retenu TTC'),
      c('facture', 'Facturé TTC'),
      c('paye', 'Payé TTC'),
      c('datePrevue', 'Date prévue'),
      c('notes', 'Notes de suivi'),
    ],
    modifiables: [
      'statut',
      'entreprise',
      'devis',
      'facture',
      'paye',
      'datePrevue',
      'notes',
      // Détails d'une tâche (cellules sans formule ; le script refuse d'écraser une formule).
      'quantite',
      'unite',
      'puFourniture',
      'heuresParUnite',
      'metier',
      'tva',
      'hypothese',
    ],
  },
} satisfies Record<string, SchemaTableau>;

export type NomTableau = keyof typeof SCHEMAS;

/** Onglets lus mais présentés tels quels (tableaux de référence). */
export const ONGLETS_REFERENCE: { classeur: Classeur; onglet: string }[] = [
  { classeur: 'principal', onglet: 'Taux actuels' },
  { classeur: 'principal', onglet: 'Frais de notaire' },
  { classeur: 'principal', onglet: 'Travaux' },
  { classeur: 'principal', onglet: 'Journal' },
  { classeur: 'travaux', onglet: 'Synthèse' },
  { classeur: 'travaux', onglet: 'Métrés' },
  { classeur: 'travaux', onglet: 'Peinture' },
  { classeur: 'travaux', onglet: 'Taux' },
  { classeur: 'travaux', onglet: 'Journal' },
];

/** Onglets jamais lus. */
export const ONGLETS_IGNORES = ['Frise'];
/** Onglet lu seulement si l'option « revenus et charges » est active. */
export const ONGLET_CHARGES = 'Charges';
