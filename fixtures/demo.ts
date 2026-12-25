// Jeu d'essai fictif, cohérent avec la structure des deux classeurs.
// Tout est inventé : montants, dates, libellés. Les dates sont calculées par rapport
// au jour fourni, pour que le mode démonstration montre toujours des échéances proches.
// Ce fichier ne doit jamais contenir de donnée réelle.
import type { Cellule, Grille } from '../src/noyau/cellules.ts';
import { ajouterJours } from '../src/noyau/dates.ts';
import type { ReponseLire } from '../src/noyau/modele.ts';
import { filtrerEcheancier, filtrerSynthese } from '../src/noyau/confidentialite.ts';

const _ = null;

function synthese(): Grille {
  return [
    ['Simulateur fictif – données de démonstration', _, _, _],
    [_, 'Salaires uniquement', 'Tous revenus', 'Commentaire'],
    ['TABLEAU DE BORD', _, _, _],
    ['Le crédit passe-t-il pendant le relais ? (relais compris)', 'OK', 'OK', 'Seuil de 35 %'],
    ['Le crédit passe-t-il après la vente ?', 'OK', 'OK', _],
    ['Taux d’endettement pendant le relais', 0.3312, 0.2875, _],
    ['Mensualité payée pendant le prêt relais (intérêts du relais compris)', 1987.42, _, _],
    ['Nouvelle mensualité après la vente de la maison actuelle', 1764.18, _, 'Après remboursement anticipé'],
    ['Coût total du prêt relais', 3120, _, _],
    ['Coût total du crédit', 74350.27, _, 'Intérêts et assurance'],
    ['Vente de la maison actuelle visée (fin du relais)', '2027-09-15', _, _],
    ['Dernière échéance du prêt classique', '2045-06-05', _, _],
    [_, _, _, _],
    ['1. DONNÉES D’ENTRÉE', _, _, _],
    ['Projet', _, _, _],
    ['Prix d’achat de la maison', 320000, _, 'Prix fictif'],
    ['Apport personnel', 60000, _, _],
    ['Revenus et charges', _, _, _],
    ['Salaire net mensuel – personne A', 2600, _, _],
    ['Salaire net mensuel – personne B', 2400, _, _],
    ['Autres revenus mensuels', _, 450, _],
    ['Charges courantes mensuelles', 1300, _, _],
    ['Prêt classique', _, _, _],
    ['Taux nominal', 0.0365, _, _],
    ['Durée (années)', 20, _, _],
    ['Taux de l’assurance', 0.0028, _, _],
    [_, _, _, _],
    ['2. SYNTHÈSE – plan de financement', _, _, _],
    ['Montant emprunté', 290000, _, _],
    ['Frais de notaire estimés', 23500, _, _],
    [_, _, _, _],
    ['3. SYNTHÈSE – le crédit passe-t-il ? (démonstration)', _, _, _],
    ['Revenus mensuels retenus', 5000, 5450, _],
    ['Mensualité maximale (35 %)', 1750, 1907.5, _],
    ['Reste à vivre', 3012.58, 3462.58, _],
    ['Écart avec le reste à vivre théorique', 812.58, 1262.58, _],
    ['Solde après charges courantes', 1712.58, 2162.58, _],
    ['Taux d’endettement après la vente', 0.2939, 0.2697, _],
    [_, _, _, _],
    ['4. QUELLE DURÉE POUR LE PRÊT ?', _, _, _],
    ['Durée (ans)', 'Mensualité', 'Coût total', 'Endettement'],
    [15, 2201.11, 54820.4, 0.4402],
    [20, 1764.18, 74350.27, 0.3528],
    [25, 1508.02, 95240.88, 0.3016],
    [_, _, _, _],
    ['5. COÛT DU PRÊT RELAIS SELON SA DURÉE', _, _, _],
    ['Durée du relais (mois)', 'Coût', _, _],
    [3, 1560, _, _],
    [6, 3120, _, _],
    [12, 6240, _, _],
    [_, _, _, _],
    ['6. ET SI…', _, _, _],
    ['Le taux monte de 0,5 point', 'Mensualité 1 838,40 €', _, _],
    ['La vente prend 3 mois de plus', 'Relais 4 680 €', _, _],
  ];
}

function echeancier(debut: string): Grille {
  const enTetes = [
    'N°',
    'Date',
    'Phase',
    'TOTAL DÉCAISSÉ DANS LE MOIS',
    'Capital restant dû',
    'Mensualité du prêt',
    'Intérêts',
    'Capital amorti',
    'Assurance',
    'Remboursement anticipé',
    'Prêt relais',
    'Endettement',
    'Solde du mois',
    'Solde cumulé',
  ];
  const grille: Grille = [
    ['ÉCHÉANCIER MENSUEL (fictif)', _, _, _, _],
    ['Total décaissé', 361200, _, 'Solde cumulé en fin de prêt', 18400],
    ['Total des intérêts', 70012, _, _, _],
    [_, _, _, _, _],
    [_, _, _, _, _],
    enTetes,
  ];
  let capital = 290000;
  const taux = 0.0365 / 12;
  const duree = 240;
  let solde = 0;
  for (let i = 1; i <= duree; i++) {
    const [a, m] = debut.split('-').map(Number) as [number, number];
    const mois = new Date(Date.UTC(a, m - 1 + i - 1, 5));
    const date = mois.toISOString().slice(0, 10);
    const relais = i <= 9;
    const anticipe = i === 10 ? 40000 : 0;
    const mensualite = relais ? 1520 : 1690.6;
    const interets = Math.round(capital * taux * 100) / 100;
    const amorti = Math.min(capital, mensualite - interets + anticipe);
    const assurance = 67.67;
    const relaisInterets = relais ? 346.67 : 0;
    capital = Math.max(0, Math.round((capital - amorti) * 100) / 100);
    const total = Math.round((mensualite + assurance + relaisInterets + anticipe) * 100) / 100;
    solde += 120;
    grille.push([
      i,
      date,
      relais ? 'Relais' : 'Après la vente',
      total,
      capital,
      mensualite,
      interets,
      Math.round(amorti * 100) / 100,
      assurance,
      anticipe || _,
      relaisInterets || _,
      relais ? 0.3312 : 0.2939,
      120,
      solde,
    ]);
    if (capital === 0) break;
  }
  for (let i = 0; i < 10; i++) grille.push(enTetes.map(() => _));
  return grille;
}

interface JalonFictif {
  ecart: number | null;
  libelle: string;
  responsable: string;
  statut: string;
  comment: string;
  regle: string;
  controle?: string;
}

function jalons(d: (n: number) => string): Grille {
  const liste: JalonFictif[] = [
    {
      ecart: -40,
      libelle: 'Premier rendez-vous à la banque A',
      responsable: 'Les deux',
      statut: 'Fait',
      comment: 'Apporter les trois derniers bulletins.',
      regle: '—',
    },
    {
      ecart: -5,
      libelle: 'Envoyer le dossier complet au courtier',
      responsable: 'Vous',
      statut: 'En cours',
      comment: 'Rassembler les justificatifs listés par le courtier et les déposer sur son espace en ligne.',
      regle: 'Avant la demande de prêt',
    },
    {
      ecart: 0,
      libelle: 'Signature de la promesse de vente',
      responsable: 'Vous, notaire',
      statut: 'À faire',
      comment: 'Relire le projet de promesse envoyé par le notaire ; vérifier les conditions suspensives.',
      regle: 'Rendez-vous chez le notaire',
    },
    {
      ecart: 3,
      libelle: 'Virement du dépôt de garantie',
      responsable: 'Vous',
      statut: 'À faire',
      comment: 'Virement vers le compte du notaire, référence de l’acte en libellé.',
      regle: '10 jours après la promesse',
    },
    {
      ecart: 7,
      libelle: 'Fin du délai de rétractation',
      responsable: 'Vous',
      statut: 'À faire',
      comment: 'Ne rien faire si l’on maintient l’achat.',
      regle: '10 jours après la notification',
    },
    {
      ecart: 8,
      libelle: 'Dépôt des demandes de prêt',
      responsable: 'Vous',
      statut: 'À faire',
      comment: 'Déposer au moins deux demandes pour respecter la condition suspensive.',
      regle: 'Délai fixé dans la promesse',
    },
    {
      ecart: 15,
      libelle: 'Mise en vente de la maison actuelle',
      responsable: 'Agence B',
      statut: 'À faire',
      comment: 'Signer le mandat, faire les photos.',
      regle: '—',
    },
    {
      ecart: 16,
      libelle: 'Diagnostics de la maison actuelle',
      responsable: 'Diagnostiqueur',
      statut: 'À faire',
      comment: 'Prendre rendez-vous, prévoir une demi-journée.',
      regle: 'Avant la première visite',
    },
    {
      ecart: 25,
      libelle: 'Réception des offres de prêt',
      responsable: 'Banque',
      statut: 'À faire',
      comment: 'Vérifier le taux, l’assurance et les frais.',
      regle: 'Délai de réflexion de 10 jours',
    },
    {
      ecart: 30,
      libelle: 'Acceptation des offres de prêt',
      responsable: 'Les deux',
      statut: 'À faire',
      comment: 'Signer et renvoyer après le 11e jour.',
      regle: 'Pas avant le 11e jour',
    },
    {
      ecart: 31,
      libelle: 'Accord de prêt à transmettre au notaire',
      responsable: 'Vous',
      statut: 'À faire',
      comment: 'Envoyer la copie de l’offre acceptée.',
      regle: 'Fin de la condition suspensive',
    },
    {
      ecart: 45,
      libelle: 'Fin de la condition suspensive de prêt',
      responsable: 'Vous',
      statut: 'À faire',
      comment: 'Prévenir le notaire si le prêt est refusé.',
      regle: '60 jours après la promesse',
    },
    {
      ecart: 60,
      libelle: 'Signature de l’acte authentique',
      responsable: 'Vous, notaire',
      statut: 'À faire',
      comment: 'Prévoir une pièce d’identité et le RIB.',
      regle: '3 mois après la promesse',
      controle: 'Attention : la date tombe un week-end',
    },
    {
      ecart: 90,
      libelle: 'Déménagement',
      responsable: 'À répartir',
      statut: 'À faire',
      comment: 'Réserver le camion trois semaines avant.',
      regle: '—',
    },
    {
      ecart: 120,
      libelle: 'Vente de la maison actuelle',
      responsable: 'Agence B',
      statut: 'À faire',
      comment: 'Signer l’acte de vente.',
      regle: 'Fin du relais',
      controle: 'OK',
    },
    {
      ecart: 10,
      libelle: 'Option non retenue : second courtier',
      responsable: 'Vous',
      statut: 'Sans objet',
      comment: '—',
      regle: '—',
    },
    {
      ecart: null,
      libelle: 'Date du rendez-vous avec l’architecte',
      responsable: 'Personne A',
      statut: 'À faire',
      comment: 'Date à fixer.',
      regle: '—',
    },
  ];
  return [
    ['HYPOTHÈSES DE CALENDRIER', _, _],
    [_, d(0), 'Date de la promesse de vente'],
    [_, 60, 'Condition suspensive de prêt (jours)'],
    [_, 3, 'Durée du relais (mois)'],
    [_, 10, 'Travaux avant emménagement (semaines)'],
    [_, _, _],
    ['DATES CLÉS CALCULÉES', _, _],
    [_, d(0), 'Promesse de vente'],
    [_, d(7), 'Fin de rétractation'],
    [_, d(45), 'Fin de la condition suspensive'],
    [_, d(60), 'Acte d’achat'],
    [_, d(90), 'Déménagement'],
    [_, d(120), 'Vente de la maison actuelle'],
    [_, _, _],
    ['JALONS', _, _],
    [
      'N°',
      'Date',
      'Jalon',
      'Responsable',
      'Statut',
      'Alerte',
      'Comment faire',
      'Règle ou délai à respecter',
      'Contrôle de cohérence',
    ],
    ...liste.map((j, i): Cellule[] => [
      i + 1,
      j.ecart === null ? _ : d(j.ecart),
      j.libelle,
      j.responsable,
      j.statut,
      j.ecart !== null && j.ecart < 0 ? 'En retard' : j.ecart !== null && j.ecart <= 15 ? 'Sous 15 jours' : _,
      j.comment,
      j.regle,
      j.controle ?? _,
    ]),
  ];
}

const CATEGORIES = [
  '1. Vendre la maison actuelle',
  '2. Financement',
  '3. Achat',
  '4. Travaux',
  '5. Déménagement',
  '6. Administratif',
  '7. École et activités',
  '8. Santé, enfants, proches',
];

const DEMARCHES: [number, string, number | null, string, string, string, string, string][] = [
  // catégorie, libellé, écart, statut, responsable, avec qui, comment, impact
  [
    0,
    'Choisir l’agence pour la vente',
    -12,
    'Fait',
    'Les deux',
    'Agences B et C',
    'Comparer trois estimations.',
    'Mise en vente retardée',
  ],
  [
    0,
    'Ranger et désencombrer pour les photos',
    12,
    'En cours',
    'Les deux',
    '—',
    'Une pièce par week-end.',
    'Photos moins flatteuses',
  ],
  [
    0,
    'Faire réaliser les diagnostics',
    16,
    'À faire',
    'Vous',
    'Diagnostiqueur',
    'Demander deux devis.',
    'Vente impossible sans diagnostics',
  ],
  [
    1,
    'Rassembler les justificatifs de revenus',
    -3,
    'En cours',
    'Vous',
    'Courtier',
    'Bulletins, avis d’imposition, relevés.',
    'Dossier de prêt bloqué',
  ],
  [
    1,
    'Comparer les assurances emprunteur',
    20,
    'À faire',
    'Vous',
    'Assureurs',
    'Demander trois devis en délégation.',
    'Coût du crédit plus élevé',
  ],
  [
    1,
    'Débloquer l’épargne salariale',
    40,
    'À faire',
    'Vous',
    'Gestionnaire d’épargne',
    'Remplir le formulaire de déblocage anticipé.',
    'Apport incomplet',
  ],
  [
    2,
    'Relire le projet de promesse',
    -1,
    'À faire',
    'Les deux',
    'Notaire',
    'Vérifier les conditions suspensives.',
    'Clause défavorable',
  ],
  [
    2,
    'Prévoir le virement du dépôt de garantie',
    3,
    'À faire',
    'Vous',
    'Banque',
    'Relever le plafond de virement.',
    'Promesse caduque',
  ],
  [
    3,
    'Demander les devis de plomberie',
    25,
    'À faire',
    'Personne A',
    'Artisans',
    'Trois devis minimum.',
    'Travaux retardés',
  ],
  [
    3,
    'Valider le plan de la cuisine',
    50,
    'À faire',
    'Les deux',
    'Cuisiniste',
    'Rendez-vous en magasin.',
    'Délai de livraison allongé',
  ],
  [
    4,
    'Réserver le camion de déménagement',
    70,
    'À faire',
    'À répartir',
    'Loueur',
    'Réserver trois semaines avant.',
    'Plus de véhicule disponible',
  ],
  [4, 'Demander les cartons', 75, 'À faire', 'À répartir', 'Commerces du quartier', '—', '—'],
  [
    5,
    'Changer l’adresse auprès des administrations',
    95,
    'À faire',
    'Vous',
    'Service en ligne',
    'Utiliser le service de changement d’adresse.',
    'Courrier perdu',
  ],
  [
    5,
    'Résilier l’assurance habitation actuelle',
    125,
    'À faire',
    'Vous',
    'Assureur',
    'Lettre de résiliation après la vente.',
    'Double cotisation',
  ],
  [
    6,
    'Inscrire les enfants à la nouvelle école',
    30,
    'À faire',
    'Les deux',
    'Mairie',
    'Dossier en mairie puis à l’école.',
    'Pas de place à la rentrée',
  ],
  [6, 'Trouver un nouveau club de sport', null, 'À faire', 'Les deux', '—', '—', '—'],
  [
    7,
    'Choisir un nouveau médecin traitant',
    100,
    'À faire',
    'Les deux',
    'Cabinet médical',
    'Déclarer le médecin en ligne.',
    'Remboursements réduits',
  ],
  [7, 'Prévenir la famille de la date du déménagement', 60, 'Sans objet', 'Les deux', '—', '—', '—'],
];

function aFaire(d: (n: number) => string): Grille {
  return [
    ['DÉMARCHES DU DÉMÉNAGEMENT', _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    ['N°', 'Catégorie', 'À faire', 'Statut', 'Date cible', 'Alerte', 'Fait le', 'Notes'],
    ...DEMARCHES.map(([cat, lib, ecart, statut], i): Cellule[] => [
      i + 1,
      CATEGORIES[cat] ?? _,
      lib,
      statut,
      ecart === null ? _ : d(ecart),
      ecart !== null && ecart < 0 && statut !== 'Fait' ? 'En retard' : _,
      statut === 'Fait' ? d(-13) : _,
      i === 1 ? 'Commencer par le garage.' : _,
    ]),
  ];
}

/** Repère de Planification : la dernière date clé qui précède, comme dans un vrai classeur. */
const DATES_CLES_DEMO: [string, number][] = [
  ['Promesse de vente', 0],
  ['Fin de rétractation', 7],
  ['Acte d’achat', 60],
  ['Déménagement', 90],
];
function repereDe(ecart: number | null): Cellule[] {
  if (ecart === null) return [_, _];
  const r = [...DATES_CLES_DEMO].reverse().find(([, j]) => j <= ecart) ?? DATES_CLES_DEMO[0]!;
  return [r[0], ecart - r[1]];
}

function planification(d: (n: number) => string): Grille {
  const lignes = DEMARCHES.map(([, lib, ecart, statut, resp, avec, comment, impact], i): Cellule[] => [
    i + 1,
    ecart === null ? _ : d(ecart),
    lib,
    resp,
    statut,
    _,
    avec,
    comment,
    impact,
    ...repereDe(ecart),
  ]);
  // Ordre différent de « À faire » : la jointure se fait par le N°, pas par la position.
  lignes.reverse();
  return [
    ['PLANIFICATION DÉTAILLÉE', _, _],
    [
      'N°',
      'Date cible',
      'À faire',
      'Responsable',
      'Statut',
      'Alerte',
      'Avec qui',
      'Comment faire',
      'Impact si ce n’est pas fait à temps',
      'Repère',
      'Décalage (jours)',
    ],
    ...lignes,
  ];
}

function vigilance(d: (n: number) => string): Grille {
  const points: [number | null, string, string, string, string, string][] = [
    [
      -2,
      'Assurance emprunteur non encore acceptée',
      'En cours',
      'Offre de prêt retardée',
      'Relancer l’assureur par écrit.',
      'Vous',
    ],
    [
      5,
      'Plafond de virement insuffisant pour le dépôt',
      'À faire',
      'Retard de paiement',
      'Demander un relèvement temporaire.',
      'Vous',
    ],
    [
      14,
      'Délai de la condition suspensive trop court',
      'À faire',
      'Perte du dépôt de garantie',
      'Demander une prolongation écrite.',
      'Notaire',
    ],
    [
      28,
      'Diagnostic défavorable sur la maison actuelle',
      'À faire',
      'Baisse du prix de vente',
      'Anticiper les petites réparations.',
      'Les deux',
    ],
    [
      60,
      'Date de l’acte trop proche de la fin du relais',
      'À faire',
      'Double mensualité',
      'Garder une marge de deux mois.',
      'Banque',
    ],
    [
      110,
      'Vente de la maison actuelle plus longue que prévu',
      'À faire',
      'Relais prolongé, coût en hausse',
      'Baisser le prix après six semaines sans offre.',
      'Agence B',
    ],
    [20, 'Oubli de résilier un abonnement', 'Sans objet', '—', '—', 'Les deux'],
    [
      null,
      'Garantie des vices cachés',
      'À faire',
      'Recours difficile',
      'Faire inspecter la charpente.',
      'Vous',
    ],
  ];
  return [
    ['POINTS DE VIGILANCE', _, _],
    ['N°', 'Échéance', 'Point de vigilance', 'Statut', 'Alerte', 'Risque si on le rate', 'Parade', 'Qui'],
    ...points.map(([e, lib, st, risque, parade, qui], i): Cellule[] => [
      i + 1,
      e === null ? _ : d(e),
      lib,
      st,
      _,
      risque,
      parade,
      qui,
    ]),
  ];
}

function astuces(): Grille {
  const liste: [string, string, string, string, string, string, string][] = [
    [
      'Financement',
      'Faire jouer la concurrence entre banques',
      'Avant les offres',
      '0,1 à 0,2 point de taux',
      'À faire',
      'Présenter l’offre la plus basse aux autres banques.',
      'Ne pas multiplier les simulations engageantes.',
    ],
    [
      'Financement',
      'Déléguer l’assurance emprunteur',
      'Avant l’offre',
      'Plusieurs milliers d’euros',
      'En cours',
      'Comparer les garanties équivalentes.',
      'Exiger l’équivalence des garanties.',
    ],
    [
      'Vente',
      'Faire estimer par trois agences',
      'Avant le mandat',
      'Prix mieux placé',
      'Fait',
      'Comparer les ventes récentes du quartier.',
      '—',
    ],
    [
      'Vente',
      'Soigner les photos de l’annonce',
      'Avant la mise en vente',
      'Vente plus rapide',
      'À faire',
      'Lumière du jour, pièces rangées.',
      '—',
    ],
    [
      'Notaire',
      'Demander le détail des frais',
      'Avant l’acte',
      'Éviter les surprises',
      'À faire',
      'Demander un décompte prévisionnel.',
      '—',
    ],
    [
      'Déménagement',
      'Déménager en milieu de mois',
      'Réservation',
      'Tarifs plus bas',
      'À faire',
      'Éviter les fins de mois et les week-ends.',
      '—',
    ],
  ];
  return [
    ['N°', 'Thème', 'Astuce', 'Quand', 'Gain possible', 'Statut', 'Comment faire concrètement', 'Vigilance'],
    ...liste.map((a, i): Cellule[] => [i + 1, ...a]),
  ];
}

function divers(): Grille {
  return [
    ['IDÉES ET RECOMMANDATIONS', _, _],
    ['N°', 'Thème', 'Idée ou recommandation', 'Priorité', 'Pourquoi', 'Comment s’y prendre'],
    [
      1,
      'Organisation',
      'Tenir un dossier unique des justificatifs',
      'Haute',
      'Gagner du temps à chaque demande',
      'Un dossier partagé, un sous-dossier par démarche.',
    ],
    [
      2,
      'Budget',
      'Garder une réserve pour les imprévus',
      'Haute',
      'Les travaux dépassent souvent',
      'Prévoir 10 % de l’enveloppe.',
    ],
    [
      3,
      'Travaux',
      'Visiter la maison avec un artisan',
      'Moyenne',
      'Chiffrer plus juste',
      'Prendre rendez-vous avant la promesse.',
    ],
    [
      4,
      'Famille',
      'Faire visiter le quartier aux enfants',
      'Basse',
      'Faciliter le changement',
      'Un après-midi au parc et à l’école.',
    ],
  ];
}

function references(d: (n: number) => string) {
  return {
    'Taux actuels': [
      ['TAUX MOYENS (fictifs)', _, _],
      ['Durée', 'Taux moyen', 'Taux d’usure'],
      ['15 ans', 0.0335, 0.0512],
      ['20 ans', 0.0352, 0.0525],
      ['25 ans', 0.0368, 0.0531],
    ],
    'Frais de notaire': [
      ['FRAIS DE NOTAIRE (estimation fictive)', _],
      ['Droits de mutation', 18240],
      ['Émoluments du notaire', 3410],
      ['Débours et formalités', 1200],
      ['Total', 22850],
    ],
    Travaux: [
      ['EN RÉSUMÉ', _],
      ['Enveloppe', 60000],
      ['Voir le classeur des travaux pour le détail', _],
    ],
    Journal: [
      ['Date', 'Modification'],
      [d(-20), 'Création du classeur de démonstration'],
      [d(-2), 'Mise à jour des taux'],
    ],
    Frise: [['Frise : ignorée par l’application']],
    Charges: [
      ['CHARGES DU FOYER (fictives)', _],
      ['Énergie', 140],
      ['Assurances', 95],
      ['Téléphone et internet', 60],
    ],
  } satisfies Record<string, Grille>;
}

const LOTS = [
  '00 Préparation',
  '01 Démolition',
  '02 Maçonnerie',
  '03 Électricité',
  '04 Plomberie',
  '05 Menuiseries',
  '06 Isolation',
  '07 Plâtrerie',
  '08 Sols',
  '09 Peinture',
  '10 Extérieurs',
];

interface PosteFictif {
  lot: string;
  poste: string;
  qte: number;
  unite: string;
  total: number;
  statut: string;
  entreprise: string | null;
  devis: number | null;
  facture: number | null;
  paye: number | null;
  ecartDate: number | null;
}

/** Postes fictifs de la maison vendue (classeur des travaux de vente). */
const LOTS_VENTE = ['01 Rafraîchissement avant visites', '02 Jardin', '03 Petites réparations'];

function postesVente(): PosteFictif[] {
  const statuts = ['Terminé', 'En cours', 'Devis signé', 'À chiffrer'];
  return LOTS_VENTE.flatMap((lot, i) =>
    [0, 1].map((k): PosteFictif => {
      const statut = statuts[(i + k) % statuts.length] ?? 'À chiffrer';
      const avance = ['À chiffrer', 'Devis demandé', 'Devis signé', 'En cours', 'Terminé'].indexOf(statut);
      const total = 400 + ((i * 5 + k * 3) % 6) * 250;
      return {
        lot,
        poste: `${lot.slice(3)} – tâche ${k + 1}`,
        qte: 1 + k * 2,
        unite: k === 0 ? 'forfait' : 'm²',
        total,
        statut,
        entreprise:
          avance >= 2 ? (k === 0 ? 'nous-mêmes' : `Entreprise ${String.fromCharCode(80 + i)}`) : null,
        devis: avance >= 2 ? total : null,
        facture: avance >= 3 ? Math.round(total * (avance === 4 ? 1 : 0.5)) : null,
        paye: avance === 4 ? total : null,
        ecartDate: avance >= 2 ? 10 + i * 4 : null,
      };
    }),
  );
}

function postes(): PosteFictif[] {
  const liste: PosteFictif[] = [];
  const statuts = ['À chiffrer', 'Devis demandé', 'Devis signé', 'En cours', 'Terminé'];
  LOTS.forEach((lot, i) => {
    for (let k = 0; k < 3; k++) {
      const total = 800 + ((i * 7 + k * 13) % 9) * 450;
      const statut = statuts[(i + k) % statuts.length] ?? 'À chiffrer';
      const avance = statuts.indexOf(statut);
      liste.push({
        lot,
        poste: `${lot.slice(3)} – poste ${k + 1}`,
        qte: 1 + k * 4,
        unite: k === 0 ? 'forfait' : 'm²',
        total,
        statut,
        entreprise:
          avance >= 2 ? (k === 2 ? 'nous-mêmes' : `Entreprise ${String.fromCharCode(65 + i)}`) : null,
        devis: avance >= 2 ? Math.round(total * 1.04) : null,
        facture: avance >= 3 ? Math.round(total * 1.04 * (avance === 4 ? 1 : 0.3)) : null,
        paye: avance === 4 ? Math.round(total * 1.04) : null,
        ecartDate: avance >= 2 ? 40 + i * 5 : null,
      });
    }
  });
  liste.push({
    lot: 'Option',
    poste: 'Pergola',
    qte: 1,
    unite: 'forfait',
    total: 4200,
    statut: 'À chiffrer',
    entreprise: null,
    devis: null,
    facture: null,
    paye: null,
    ecartDate: null,
  });
  liste.push({
    lot: '04 Plomberie',
    poste: 'Ancien chauffe-eau à déposer',
    qte: 1,
    unite: 'forfait',
    total: 300,
    statut: 'Abandonné',
    entreprise: null,
    devis: null,
    facture: null,
    paye: null,
    ecartDate: null,
  });
  return liste;
}

function detail(d: (n: number) => string, liste: PosteFictif[]): Grille {
  return [
    [
      'Lot',
      'Poste',
      'Qté',
      'Unité',
      'Total TTC',
      'Fournitures HT',
      "Main-d'œuvre HT",
      'Heures',
      'Taux horaire HT',
      'PU fourniture HT',
      'Heures par unité',
      'Métier',
      'TVA',
      'Hypothèse',
      'Statut',
      'Entreprise (ou « nous-mêmes »)',
      'Devis retenu TTC',
      'Facturé TTC',
      'Payé TTC',
      'Date prévue',
      'Notes de suivi',
    ],
    ...liste.map((p): Cellule[] => {
      const ht = p.total / 1.1;
      return [
        p.lot,
        p.poste,
        p.qte,
        p.unite,
        p.total,
        Math.round(ht * 0.45),
        Math.round(ht * 0.55),
        Math.round((ht * 0.55) / 45),
        45,
        Math.round((ht * 0.45) / p.qte),
        Math.round(((ht * 0.55) / 45 / p.qte) * 10) / 10,
        'Artisan',
        0.1,
        'Hypothèse de démonstration',
        p.statut,
        p.entreprise,
        p.devis,
        p.facture,
        p.paye,
        p.ecartDate === null ? _ : d(p.ecartDate),
        p.statut === 'En cours' ? 'Chantier commencé' : _,
      ];
    }),
  ];
}

function suivi(liste: PosteFictif[], lots = LOTS, aleasMontant = 4000, avecOptions = true): Grille {
  const somme = (lot: string, f: (p: PosteFictif) => number | null) =>
    liste.filter((p) => p.lot === lot && p.statut !== 'Abandonné').reduce((s, p) => s + (f(p) ?? 0), 0);
  const lignes = lots.map((lot, i): Cellule[] => {
    const chiffrage = somme(lot, (p) => p.total);
    const enveloppe = Math.round((chiffrage * (1 + ((i % 3) - 1) * 0.1)) / 100) * 100;
    const devis = somme(lot, (p) => p.devis);
    const nb = liste.filter((p) => p.lot === lot && p.statut !== 'Abandonné').length;
    const termines = liste.filter((p) => p.lot === lot && p.statut === 'Terminé').length;
    return [
      lot,
      enveloppe,
      chiffrage,
      chiffrage - enveloppe,
      devis,
      devis ? devis - chiffrage : _,
      somme(lot, (p) => p.facture),
      somme(lot, (p) => p.paye),
      nb,
      termines,
      nb ? termines / nb : 0,
    ];
  });
  const col = (k: number) =>
    lignes.reduce((s, l) => s + (typeof l[k] === 'number' ? (l[k] as number) : 0), 0);
  const aleas: Cellule[] = ['Aléas et imprévus', aleasMontant, aleasMontant, 0, _, _, _, _, _, _, _];
  const total: Cellule[] = [
    'TOTAL',
    col(1) + aleasMontant,
    col(2) + aleasMontant,
    col(3),
    col(4),
    col(4) - col(2),
    col(6),
    col(7),
    col(8),
    col(9),
    col(9) / col(8),
  ];
  return [
    ['EN RÉSUMÉ', _],
    ['Enveloppe de 1re passe', total[1] ?? _],
    ['Chiffrage détaillé TTC', total[2] ?? _],
    ['Marge (enveloppe – chiffrage)', (total[1] as number) - (total[2] as number)],
    ['Devis retenus TTC', total[4] ?? _],
    ['Facturé TTC', total[6] ?? _],
    ['Payé TTC', total[7] ?? _],
    ['Reste à payer', (total[4] as number) - (total[7] as number)],
    ['Postes terminés', `${col(9)} sur ${col(8)}`],
    [_, _],
    ['SUIVI PAR LOT', _],
    [
      'Lot',
      'Enveloppe de 1re passe',
      'Chiffrage détaillé TTC',
      'Écart (chiffrage – enveloppe)',
      'Devis retenus TTC',
      'Écart (devis – chiffrage)',
      'Facturé TTC',
      'Payé TTC',
      'Postes',
      'Postes terminés',
      'Avancement',
    ],
    ...lignes,
    aleas,
    total,
    ...(avecOptions
      ? [
          ['Options (hors total)', _, 4200, _, _, _, _, _, 1, 0, 0],
          [_, _],
          ['À CHIFFRER EN PLUS', _],
          ['Clôture côté rue'],
          ['Abri de jardin'],
        ]
      : []),
  ];
}

/** Classeur des travaux, reconstitué : onglets lus par l'application. */
function classeurTravaux(d: (n: number) => string, liste: PosteFictif[], lots: string[], vente: boolean) {
  return {
    Suivi: vente ? suivi(liste, lots, 500, false) : suivi(liste),
    Détail: detail(d, liste),
    Synthèse: [['Synthèse du chiffrage (démonstration)']],
    Métrés: [
      ['Pièce', 'Surface (m²)'],
      ['Séjour', 32],
      ['Cuisine', 12],
    ],
    Peinture: [
      ['Pièce', 'Surface murs (m²)'],
      ['Séjour', 68],
    ],
    Taux: [
      ['Métier', 'Taux horaire HT'],
      ['Artisan', 45],
      ['Peintre', 40],
      ['Manœuvre', 30],
    ],
    Journal: [
      ['Date', 'Modification'],
      [d(-10), 'Création du suivi de démonstration'],
    ],
  };
}

/** Réponse « lire » fictive, datée par rapport à `aujourdhui` (aaaa-mm-jj). */
export function creerReponseDemo(aujourdhui: string, options: { revenus?: boolean } = {}): ReponseLire {
  const d = (n: number) => ajouterJours(aujourdhui, n);
  const refs = references(d);
  const listePostes = postes();
  const principal: Record<string, Grille> = {
    Synthèse: synthese(),
    Échéancier: echeancier(d(75).slice(0, 7) + '-05'),
    'Taux actuels': refs['Taux actuels'],
    'Frais de notaire': refs['Frais de notaire'],
    Jalons: jalons(d),
    Frise: refs.Frise,
    Astuces: astuces(),
    Travaux: refs.Travaux,
    'À faire': aFaire(d),
    Planification: planification(d),
    Divers: divers(),
    'Points de vigilance': vigilance(d),
    Journal: refs.Journal,
  };
  // Comme le script : sans l'option, revenus et « Charges » ne sont pas envoyés.
  if (options.revenus) {
    principal.Charges = refs.Charges;
  } else {
    principal['Synthèse'] = filtrerSynthese(principal['Synthèse'] ?? []).grille;
    principal['Échéancier'] = filtrerEcheancier(principal['Échéancier'] ?? []).grille;
  }
  return {
    ok: true,
    luLe: `${aujourdhui}T07:00:00+01:00`,
    revenus: options.revenus === true,
    principal,
    // Ce que le script dit des cellules de saisie : formats, listes, formules.
    saisies: [
      { onglet: 'Synthèse', ligne: 16, colonne: 2, formule: false, format: '# ##0 €', choix: null },
      { onglet: 'Synthèse', ligne: 17, colonne: 2, formule: false, format: '# ##0 €', choix: null },
      { onglet: 'Synthèse', ligne: 24, colonne: 2, formule: false, format: '0.00%', choix: null },
      { onglet: 'Synthèse', ligne: 25, colonne: 2, formule: false, format: '0', choix: ['15', '20', '25'] },
      { onglet: 'Synthèse', ligne: 26, colonne: 2, formule: false, format: '0.000%', choix: null },
      { onglet: 'Jalons', ligne: 5, colonne: 2, formule: true, format: '0', choix: null },
    ],
    travaux: classeurTravaux(d, listePostes, LOTS, false),
    travauxVente: classeurTravaux(d, postesVente(), LOTS_VENTE, true),
    nomsTravaux: { achat: 'Maison des Tilleuls', vente: 'Maison des Saules' },
    avertissements: [],
  };
}
