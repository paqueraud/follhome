// Questions à poser et points de vigilance pour le rendez-vous avec le courtier en crédit.
// Contenu générique (règles et usages, aucune donnée du projet) : les réponses obtenues
// sont synchronisées entre appareils (src/data/questions.ts).
import type { RubriqueQuestions } from './questions.ts';

export const CLE_COURTIER = 'courtier';

export const RUBRIQUES_COURTIER: RubriqueQuestions[] = [
  {
    id: 'courtier',
    titre: 'Le courtier et sa rémunération',
    resume: 'Savoir à qui l’on confie le dossier, ce qu’il coûte et ce qu’il s’engage à faire.',
    points: [
      {
        id: 'co-orias',
        essentiel: true,
        question: 'Êtes-vous immatriculé à l’ORIAS comme courtier en opérations de banque ? Quel numéro ?',
        detail:
          'L’immatriculation est obligatoire et se vérifie en ligne sur le registre de l’ORIAS. Demander aussi l’attestation d’assurance responsabilité civile professionnelle.',
      },
      {
        id: 'co-honoraires',
        essentiel: true,
        question: 'Combien coûtent vos honoraires, et quand sont-ils dus ?',
        detail:
          'Obtenir le montant (forfait ou pourcentage du prêt) dans une convention écrite signée avant de commencer. La loi interdit d’exiger le moindre paiement avant que le prêt soit obtenu. Demander aussi la commission versée par la banque : elle ne doit pas orienter le choix.',
      },
      {
        id: 'co-mandat',
        question:
          'Le mandat est-il exclusif ? Pour quelle durée ? Peut-on encore démarcher notre propre banque ?',
        detail:
          'Un mandat exclusif empêche de négocier en parallèle. Préférer une durée courte, compatible avec la date limite de la condition suspensive du compromis.',
      },
      {
        id: 'co-banques',
        question: 'Avec combien de banques travaillez-vous ? Notre banque actuelle en fait-elle partie ?',
        detail:
          'Le prêt relais se négocie souvent mieux avec la banque qui connaît déjà nos comptes : vérifier qu’elle sera consultée, ou la démarcher nous-mêmes en parallèle.',
      },
      {
        id: 'co-delais',
        essentiel: true,
        question: 'Quels délais pour l’accord de principe, puis pour l’offre de prêt écrite ?',
        detail:
          'Les comparer avec la date limite d’obtention du prêt inscrite au compromis et avec la date prévue de l’acte. Demander une attestation de dépôt des demandes à transmettre au notaire.',
      },
      {
        id: 'co-suivi',
        question:
          'Qui suit le dossier au quotidien ? Gérez-vous aussi l’assurance emprunteur et la garantie ?',
        detail: 'Un interlocuteur nommé, joignable, et ce qui est compris dans la prestation.',
      },
    ],
  },
  {
    id: 'relais',
    titre: 'Le prêt relais',
    resume: 'Le cœur du montage : combien la banque avance sur la maison à vendre, et à quelles conditions.',
    points: [
      {
        id: 're-montage',
        essentiel: true,
        question:
          'Quel montage proposez-vous : relais seul, relais + prêt amortissable, ou rachat de notre prêt en cours ?',
        detail:
          'Si un crédit court encore sur notre maison, il faut le rembourser ou l’intégrer au montage. Demander le coût total de chaque solution, pas seulement le taux.',
      },
      {
        id: 're-quotite',
        essentiel: true,
        question:
          'Sur quelle valeur de notre maison et quel pourcentage la banque calcule-t-elle le relais ?',
        detail:
          'En général 50 à 80 % de la valeur estimée, plus si un compromis de vente est déjà signé. Savoir quels justificatifs sont demandés (avis de valeur d’agences, mandat de vente).',
      },
      {
        id: 're-duree',
        essentiel: true,
        question:
          'Quelle durée pour le relais, et que se passe-t-il si la maison n’est pas vendue à l’échéance ?',
        detail:
          'Souvent 12 mois, prolongeable une fois de 12 mois. Faire écrire les conditions de prolongation (frais, taux) et le scénario de vente à un prix plus bas que prévu.',
      },
      {
        id: 're-interets',
        question:
          'Comment sont payés les intérêts du relais : chaque mois, différés, ou capitalisés jusqu’à la vente ?',
        detail:
          'Payer chaque mois pèse sur le budget ; les capitaliser coûte plus cher au final. Demander le coût total estimé pour 6, 12 et 24 mois.',
      },
      {
        id: 're-surplus',
        question:
          'À la vente, que devient la somme qui dépasse le relais ? Peut-on rembourser une partie du prêt principal sans pénalité ?',
        detail:
          'Faire prévoir dans l’offre un remboursement anticipé partiel sans indemnités, ou la possibilité de baisser les mensualités après la vente.',
      },
      {
        id: 're-taux',
        question:
          'Quel taux pour le relais, et est-il fixe ? Y a-t-il des frais de dossier propres au relais ?',
        detail:
          'Le taux du relais est souvent proche de celui du prêt principal : le comparer d’une banque à l’autre.',
      },
    ],
  },
  {
    id: 'pret',
    titre: 'Le prêt principal : taux, durée, coût',
    resume: 'Comparer les offres sur leur coût total, pas seulement sur le taux affiché.',
    points: [
      {
        id: 'pr-taeg',
        essentiel: true,
        question: 'Pouvez-vous comparer les offres par le TAEG et le coût total, assurance comprise ?',
        detail:
          'Le TAEG inclut intérêts, assurance, garantie, frais de dossier et de courtage. Demander pour chaque banque la fiche d’information standardisée européenne (FISE) et un tableau d’amortissement.',
      },
      {
        id: 'pr-endettement',
        essentiel: true,
        question: 'Comment calculez-vous notre taux d’endettement pendant la période de relais ?',
        detail:
          'Les banques doivent rester sous 35 % des revenus, assurance comprise, et 25 ans de durée (jusqu’à 27 ans avec un différé, dans certains cas de construction ou de gros travaux). Savoir si les intérêts du relais et notre éventuel prêt en cours sont comptés.',
      },
      {
        id: 'pr-duree',
        question: 'Quelle durée et quelle mensualité pour 20, 22 et 25 ans ?',
        detail: 'Voir l’écart de coût total entre les durées, et la mensualité après la vente.',
      },
      {
        id: 'pr-differe',
        question: 'Un différé d’amortissement est-il possible pendant le relais ou les travaux ?',
        detail:
          'Pendant un différé, on ne paie que les intérêts (et l’assurance) : utile tant que la maison n’est pas vendue, mais cela augmente le coût total.',
      },
      {
        id: 'pr-ira',
        essentiel: true,
        question: 'Peut-on supprimer les indemnités de remboursement anticipé, au moins en cas de vente ?',
        detail:
          'La loi les plafonne au plus bas de deux montants : 3 % du capital remboursé ou 6 mois d’intérêts. Mais elles se négocient, souvent jusqu’à zéro en cas de vente du bien ou de remboursement partiel.',
      },
      {
        id: 'pr-modularite',
        question: 'Les mensualités sont-elles modulables ? Peut-on reporter des échéances ?',
        detail:
          'Utile en cas d’imprévu ou après la vente. Noter les conditions (une fois par an, après 12 mois…).',
      },
      {
        id: 'pr-travaux',
        question: 'Comment sont financés et débloqués les fonds des travaux ?',
        detail:
          'Les fonds des travaux sont souvent versés sur présentation des factures, avec une date limite. Vérifier ce délai et la possibilité de différer le début du remboursement de cette part.',
      },
      {
        id: 'pr-frais',
        question: 'Les frais de dossier sont-ils négociables ? Y a-t-il des frais cachés ?',
        detail:
          'Demander la liste de tous les frais : dossier, garantie, ouverture de compte, cartes, frais de tenue de compte.',
      },
      {
        id: 'pr-domiciliation',
        question: 'La banque exige-t-elle de domicilier nos revenus, ou d’ouvrir d’autres produits ?',
        detail:
          'La domiciliation ne peut être exigée qu’en échange d’un avantage écrit (taux, frais) et pour 10 ans au plus. Refuser les produits imposés sans contrepartie.',
      },
      {
        id: 'pr-transfert',
        question: 'Le prêt est-il transférable sur un futur achat ?',
        detail: 'Rare mais précieux si les taux remontent : à demander, cela ne coûte rien.',
      },
    ],
  },
  {
    id: 'assurance',
    titre: 'Assurance emprunteur',
    resume: 'Souvent le premier poste d’économie après le taux.',
    points: [
      {
        id: 'as-delegation',
        essentiel: true,
        question: 'Pouvez-vous chiffrer une assurance d’un autre assureur que la banque (délégation) ?',
        detail:
          'La banque ne peut pas la refuser si les garanties sont équivalentes, et on peut en changer à tout moment pendant le prêt. Comparer le coût total (TAEA) sur toute la durée.',
      },
      {
        id: 'as-quotite',
        question:
          'Quelle répartition de l’assurance entre nous deux (100 % chacun, 50/50, selon les revenus) ?',
        detail:
          'Une couverture plus élevée protège mieux le survivant ou celui qui ne peut plus travailler, mais coûte plus cher.',
      },
      {
        id: 'as-garanties',
        question: 'Quelles garanties, quelles exclusions et quel délai de franchise ?',
        detail:
          'Décès, perte totale d’autonomie, arrêt de travail, invalidité. Regarder les exclusions (dos, troubles psychiques), la franchise (souvent 90 jours) et le mode de calcul des indemnités.',
      },
      {
        id: 'as-questionnaire',
        question: 'Un questionnaire de santé est-il nécessaire dans notre cas ?',
        detail:
          'Il n’est plus exigé quand la part assurée est d’au plus 200 000 € par personne et que le prêt se termine avant les 60 ans de l’emprunteur.',
      },
      {
        id: 'as-base',
        question: 'L’assurance est-elle calculée sur le capital de départ ou sur le capital restant dû ?',
        detail:
          'Sur le capital restant dû, le coût baisse au fil des années : comparer le coût total, pas la première mensualité.',
      },
    ],
  },
  {
    id: 'garantie',
    titre: 'Garantie du prêt',
    resume: 'Ce que coûte la garantie, à l’achat et au moment de la revente.',
    points: [
      {
        id: 'ga-type',
        essentiel: true,
        question:
          'Caution d’un organisme ou hypothèque ? Combien coûte chacune, et que récupère-t-on à la fin ?',
        detail:
          'La caution rend souvent une partie de la somme en fin de prêt. L’hypothèque légale du prêteur de deniers évite la taxe de publicité foncière. Une hypothèque coûte des frais de mainlevée en cas de revente anticipée.',
      },
      {
        id: 'ga-relais',
        question: 'Quelle garantie pour le relais, et sur quelle maison ?',
        detail: 'Savoir si notre maison actuelle sera hypothéquée et ce que coûtera la mainlevée à la vente.',
      },
    ],
  },
  {
    id: 'plan',
    titre: 'Apport, calendrier et documents',
    resume: 'Pour que l’argent soit prêt le jour de l’acte.',
    points: [
      {
        id: 'pl-apport',
        question:
          'Quel apport les banques attendent-elles, et l’épargne salariale débloquée est-elle comptée ?',
        detail:
          'Souvent au moins les frais de notaire. Demander aussi quelle épargne de précaution les banques veulent voir rester sur les comptes après l’achat.',
      },
      {
        id: 'pl-offre',
        essentiel: true,
        question: 'Quel calendrier entre l’offre de prêt et la date de l’acte ?',
        detail:
          'Après réception de l’offre, la loi impose 10 jours de réflexion avant de l’accepter (pas avant le 11e jour), puis le temps que les fonds soient envoyés au notaire. L’offre reste valable au moins 30 jours.',
      },
      {
        id: 'pl-conformite',
        essentiel: true,
        question:
          'L’offre respectera-t-elle les montants, durée et taux maximum de la condition suspensive du compromis ?',
        detail:
          'Une offre moins favorable que la condition (taux plus haut, montant plus bas) permet de se retirer, mais une offre conforme refusée nous ferait perdre le dépôt de garantie.',
      },
      {
        id: 'pl-documents',
        question: 'Quelle liste précise de documents fournir, et par quel moyen sécurisé ?',
        detail:
          'Pièces d’identité, avis d’imposition, bulletins de salaire, relevés de comptes, compromis, avis de valeur de notre maison. Préférer un espace de dépôt sécurisé au courriel.',
      },
      {
        id: 'pl-attestation',
        question:
          'Pouvez-vous fournir une attestation de financement ou de dépôt des demandes pour le notaire ?',
        detail: 'Le notaire et le vendeur la demandent souvent pour suivre la condition suspensive.',
      },
    ],
  },
];
