// Questions à poser et points à vérifier lors de la signature du compromis de vente.
// Contenu générique (règles et usages, aucune donnée du projet) : les réponses obtenues
// sont notées sur le téléphone seulement (localStorage), jamais envoyées ailleurs.

export interface PointCompromis {
  id: string;
  question: string;
  /** Pourquoi c'est important, ce qu'il faut obtenir. */
  detail: string;
  /** À ne surtout pas oublier. */
  essentiel?: boolean;
}

export interface RubriqueCompromis {
  id: string;
  titre: string;
  resume: string;
  points: PointCompromis[];
}

export const RUBRIQUES_COMPROMIS: RubriqueCompromis[] = [
  {
    id: 'pret',
    titre: 'Condition suspensive de prêt',
    resume: 'La protection principale : si la banque refuse, on récupère le dépôt de garantie.',
    points: [
      {
        id: 'pret-montant',
        essentiel: true,
        question:
          'Le montant, la durée et le taux maximum inscrits couvrent-ils tout le plan de financement ?',
        detail:
          'Inscrire le montant total emprunté (prêt relais + prêt amortissable), une durée maximale et un taux maximal réalistes, un peu au-dessus des offres actuelles. Un taux trop bas permettrait au vendeur de dire que la condition n’a pas joué par notre faute.',
      },
      {
        id: 'pret-relais',
        essentiel: true,
        question: 'Le prêt relais est-il nommé dans la condition suspensive ?',
        detail:
          'Préciser « prêt relais et prêt amortissable » : si la banque n’accorde que l’un des deux, l’achat ne tient pas. Faire écrire le montant du relais.',
      },
      {
        id: 'pret-delai',
        question: 'Quel délai pour obtenir l’offre de prêt ? Quand faut-il déposer les demandes ?',
        detail:
          'La loi impose au moins un mois ; viser 45 à 60 jours pour être tranquille. Noter la date limite de dépôt des demandes et les justificatifs à fournir au notaire (refus écrit de la banque).',
      },
      {
        id: 'pret-refus',
        question: 'Que se passe-t-il exactement en cas de refus ? Combien de refus faut-il produire ?',
        detail:
          'Le dépôt de garantie doit être rendu intégralement. Certains compromis exigent plusieurs refus de banques différentes : le limiter à un seul si possible.',
      },
      {
        id: 'pret-vente',
        question: 'Peut-on ajouter une condition suspensive de vente de notre maison actuelle ?',
        detail:
          'Rarement acceptée par le vendeur, mais elle protège si la vente traîne. À défaut, vérifier que la durée du prêt relais laisse assez de marge.',
      },
    ],
  },
  {
    id: 'frais',
    titre: 'Frais, émoluements et dépôt de garantie',
    resume: 'Ce que coûte la signature et ce qui est versé dès aujourd’hui.',
    points: [
      {
        id: 'frais-detail',
        essentiel: true,
        question:
          'Quel est le détail des « frais de notaire » : droits de mutation, émoluements, débours, contribution de sécurité immobilière ?',
        detail:
          'Dans l’ancien : droits de mutation d’environ 5,8 % ou 6,3 % selon le département (hausse votée par la plupart depuis 2025), émoluements réglementés (environ 1 % du prix), débours et contribution de sécurité immobilière (0,1 %). Demander le montant exact de la provision à verser le jour de l’acte.',
      },
      {
        id: 'frais-remise',
        question: 'Une remise sur les émoluements est-elle possible ?',
        detail:
          'Le tarif est réglementé, mais le notaire peut accorder une remise, plafonnée à 20 %, sur la part de ses émoluements calculée au-delà de 100 000 €. Cela ne coûte rien de demander.',
      },
      {
        id: 'frais-mobilier',
        question:
          'Peut-on déduire du prix le mobilier vendu avec la maison (cuisine équipée, électroménager…) ?',
        detail:
          'Les meubles listés et chiffrés dans le compromis ne supportent pas les droits de mutation. La valeur doit rester réaliste et chaque élément être décrit (liste annexée).',
      },
      {
        id: 'frais-agence',
        question:
          'Les frais d’agence sont-ils à la charge du vendeur ou de l’acheteur, et inclus dans le prix ?',
        detail:
          'S’ils sont à notre charge et sortis du prix, ils ne supportent pas les droits de mutation. Vérifier que le montant correspond au mandat.',
      },
      {
        id: 'frais-depot',
        essentiel: true,
        question: 'Quel dépôt de garantie verser, à qui, quand, et peut-on le réduire ?',
        detail:
          'L’usage est de 5 à 10 % du prix, mais c’est négociable. Il est séquestré chez le notaire (jamais chez l’agence sans mandat) et s’impute sur le prix. Signé chez un notaire, il peut être versé dès la signature ; en cas de rétractation, il est rendu sous 21 jours.',
      },
      {
        id: 'frais-acte',
        question:
          'Quelle date prévue pour l’acte authentique ? Signature électronique ou à distance possible ?',
        detail:
          'La date doit laisser le temps d’obtenir les prêts et de débloquer l’épargne salariale. Demander aussi la date limite au-delà de laquelle chacun peut se retirer.',
      },
    ],
  },
  {
    id: 'garantie',
    titre: 'Hypothèque et garanties du crédit',
    resume: 'Comment la banque se garantit, et ce que cela coûte à l’achat comme à la revente.',
    points: [
      {
        id: 'garantie-type',
        essentiel: true,
        question: 'Quelle garantie la banque demande-t-elle et combien coûte chacune ?',
        detail:
          'Hypothèque conventionnelle, hypothèque légale spéciale du prêteur de deniers (ex-privilège, sans taxe de publicité foncière, donc moins chère) ou caution d’un organisme (une partie est souvent rendue en fin de prêt). Demander au notaire un chiffrage de chaque solution.',
      },
      {
        id: 'garantie-relais',
        question: 'Comment est garanti le prêt relais ? Sur quelle maison ?',
        detail:
          'La banque peut prendre une hypothèque sur la maison achetée ou sur celle à vendre. Prévoir le coût de la mainlevée au remboursement du relais.',
      },
      {
        id: 'garantie-actuelle',
        question: 'Notre maison actuelle est-elle encore grevée d’une hypothèque ou d’un prêt ?',
        detail:
          'Si oui : coût et délai de la mainlevée à la vente, indemnités de remboursement anticipé du prêt en cours. Le notaire de la vente doit en être informé.',
      },
    ],
  },
  {
    id: 'epargne',
    titre: 'Déblocage de l’épargne salariale',
    resume: 'Mobiliser le PEE ou le PER collectif pour l’apport, au bon moment.',
    points: [
      {
        id: 'epargne-cas',
        essentiel: true,
        question: 'Quel justificatif le notaire doit-il fournir pour le déblocage anticipé ?',
        detail:
          'L’achat de la résidence principale permet de débloquer le PEE avant 5 ans, et le PER collectif (hors versements obligatoires). Selon le teneur de compte, il faut le compromis, une attestation du notaire ou l’acte de vente : demander au notaire ce qu’il peut remettre aujourd’hui.',
      },
      {
        id: 'epargne-delai',
        essentiel: true,
        question:
          'À quelle date le déblocage doit-il être demandé pour que l’argent soit là le jour de l’acte ?',
        detail:
          'Pour le PEE, la demande doit être faite au plus tard 6 mois après l’événement (l’achat). Compter le délai de vente des parts et du virement (souvent une à deux semaines) et la variation de la valeur des parts entre la demande et le paiement.',
      },
      {
        id: 'epargne-virement',
        question:
          'Les fonds peuvent-ils être virés directement chez le notaire, ou doivent-ils passer par notre compte ?',
        detail:
          'Le notaire a besoin de fonds reçus à temps sur son compte (virement, pas de chèque). Demander ses coordonnées bancaires officielles et le délai de réception exigé avant l’acte.',
      },
      {
        id: 'epargne-banque',
        question: 'La banque compte-t-elle cette épargne dans l’apport, et à quelle valeur ?',
        detail:
          'Vérifier que le plan de financement retenu par la banque correspond au montant réellement disponible (prélèvements sociaux sur les gains déduits).',
      },
    ],
  },
  {
    id: 'bien',
    titre: 'Le bien : diagnostics, urbanisme, état',
    resume: 'Ce qu’il faut lire dans le compromis et ses annexes avant de signer.',
    points: [
      {
        id: 'bien-diagnostics',
        essentiel: true,
        question: 'Le dossier de diagnostics est-il complet et à jour ?',
        detail:
          'DPE (et audit énergétique si la maison est classée E, F ou G), amiante (permis avant 1997), plomb (avant 1949), électricité et gaz (installations de plus de 15 ans), termites si zone concernée, état des risques (moins de 6 mois), assainissement.',
      },
      {
        id: 'bien-assainissement',
        question: 'L’assainissement est-il collectif ? Sinon, le contrôle est-il conforme ?',
        detail:
          'En assainissement individuel non conforme, l’acheteur doit faire les travaux dans l’année suivant la vente : en tenir compte dans le budget ou négocier.',
      },
      {
        id: 'bien-urbanisme',
        question: 'Les extensions et travaux passés ont-ils été déclarés et autorisés ?',
        detail:
          'Demander permis, déclarations préalables et conformités. Vérifier les servitudes, le plan local d’urbanisme et, en lotissement, le règlement et le cahier des charges.',
      },
      {
        id: 'bien-travaux',
        question:
          'Nos travaux prévus sont-ils compatibles avec l’urbanisme ? Faut-il une condition suspensive de permis ?',
        detail:
          'Si un projet est indispensable (extension, ouverture de façade), une condition suspensive d’obtention du permis protège l’achat.',
      },
      {
        id: 'bien-garanties',
        question: 'Des travaux de moins de 10 ans ont-ils été faits ? Avec quelles garanties ?',
        detail:
          'Demander les factures, les attestations d’assurance décennale des entreprises et, le cas échéant, l’assurance dommages-ouvrage.',
      },
      {
        id: 'bien-inclus',
        question: 'Qu’est-ce qui reste dans la maison ? Quel état à la remise des clés ?',
        detail:
          'Faire lister ce qui est inclus (cuisine, luminaires, abri, cuve…). Prévoir une visite juste avant l’acte et noter que la maison doit être libre et vidée.',
      },
      {
        id: 'bien-charges',
        question:
          'Comment sont réparties la taxe foncière et les éventuelles charges d’association syndicale ?',
        detail:
          'Usage : taxe foncière au prorata à partir du jour de l’acte. Demander le montant de la dernière taxe.',
      },
    ],
  },
  {
    id: 'apres',
    titre: 'Après la signature',
    resume: 'Les délais qui démarrent dès aujourd’hui.',
    points: [
      {
        id: 'apres-retractation',
        essentiel: true,
        question: 'Quand commence et finit le délai de rétractation ?',
        detail:
          'Dix jours à partir du lendemain de la remise de l’acte en main propre ou de la première présentation de la lettre recommandée (ou de l’envoi électronique). Noter la date de fin.',
      },
      {
        id: 'apres-clause-penale',
        question: 'Quelle clause pénale en cas de désistement hors conditions suspensives ?',
        detail: 'Souvent 10 % du prix. Bien comprendre dans quels cas elle s’applique.',
      },
      {
        id: 'apres-assurance',
        question: 'À partir de quand faut-il assurer la maison ?',
        detail:
          'L’assurance habitation doit couvrir le bien au plus tard le jour de l’acte authentique : demander une attestation à l’assureur avant cette date.',
      },
      {
        id: 'apres-copie',
        question: 'Quand recevrons-nous la copie du compromis signé et ses annexes ?',
        detail:
          'Elle fait partir le délai de rétractation et sert à la banque et au déblocage de l’épargne salariale.',
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Réponses notées : gardées sur l'appareil et synchronisées par le script (Google Drive,
// follhome/notes/compromis.json). Fusion élément par élément : src/noyau/notes.ts.

import { useEffect, useState } from 'react';
import {
  fusionnerNotes,
  memesNotes,
  normaliserNotes,
  type EtatNotes,
  type QuestionNote,
  type ReponseNote,
} from '../noyau/notes.ts';
import { appelerPost, ErreurScript } from './client.ts';
import { estModeDemo, lireReglages } from './reglages.ts';

export type ReponseCompromis = ReponseNote;
export type QuestionPerso = QuestionNote;
export type EtatCompromis = EtatNotes;

const CLE = 'follhome.compromis';
const CLE_NOTES = 'compromis';

export function lireCompromis(): EtatCompromis {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) return normaliserNotes(JSON.parse(brut));
  } catch {
    // Données illisibles : on repart de zéro.
  }
  return { reponses: {}, perso: [] };
}

export function enregistrerCompromis(e: EtatCompromis): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(e));
  } catch {
    // Stockage plein ou refusé : les réponses restent à l'écran.
  }
}

export type EtatSynchro = 'demo' | 'en-cours' | 'ok' | 'hors-ligne' | 'script-ancien' | 'erreur';

// Moteur de synchronisation, hors de React : un seul envoi à la fois, regroupé.
let minuterie: ReturnType<typeof setTimeout> | null = null;
let enVol = false;
let dernierEtat: EtatSynchro = 'en-cours';
const abonnes = new Set<(s: EtatSynchro, notes: EtatCompromis | null) => void>();

function annoncer(s: EtatSynchro, notes: EtatCompromis | null = null) {
  dernierEtat = s;
  for (const f of abonnes) f(s, notes);
}

export function planifierSynchro(delai = 0) {
  if (minuterie) clearTimeout(minuterie);
  minuterie = setTimeout(() => void synchroniserNotes(), delai);
}

export async function synchroniserNotes(): Promise<void> {
  const r = lireReglages();
  if (estModeDemo(r)) return annoncer('demo');
  if (enVol) return planifierSynchro(1000);
  enVol = true;
  annoncer('en-cours');
  try {
    const envoye = lireCompromis();
    const rep = await appelerPost<{ ok: true; notes: EtatNotes }>(r.urlScript, {
      action: 'notes',
      jeton: r.jeton,
      cle: CLE_NOTES,
      notes: envoye,
    });
    // Ce qui a été saisi pendant l'envoi est gardé : on refusionne avec l'état local du moment.
    const local = lireCompromis();
    const fusion = fusionnerNotes(local, normaliserNotes(rep.notes));
    const change = !memesNotes(fusion, local);
    if (change) enregistrerCompromis(fusion);
    annoncer('ok', change ? fusion : null);
    if (!memesNotes(local, envoye)) planifierSynchro(800);
  } catch (e) {
    const code = e instanceof ErreurScript ? e.code : '';
    annoncer(code === 'reseau' ? 'hors-ligne' : code === 'action_inconnue' ? 'script-ancien' : 'erreur');
  } finally {
    enVol = false;
  }
}

/**
 * État des notes et synchronisation : envoi à l'ouverture, après chaque modification
 * (regroupées), toutes les 30 s, au retour du réseau et quand l'application revient au premier plan.
 */
export function useNotesCompromis() {
  const [etat, setEtat] = useState<EtatCompromis>(lireCompromis);
  const [synchro, setSynchro] = useState<EtatSynchro>(() =>
    estModeDemo(lireReglages()) ? 'demo' : dernierEtat,
  );

  useEffect(() => {
    const abonne = (s: EtatSynchro, notes: EtatCompromis | null) => {
      setSynchro(s);
      if (notes) setEtat(notes);
    };
    abonnes.add(abonne);
    planifierSynchro(0);
    const periodique = setInterval(() => planifierSynchro(0), 30_000);
    const reveil = () => {
      if (document.visibilityState === 'visible') planifierSynchro(0);
    };
    window.addEventListener('online', reveil);
    document.addEventListener('visibilitychange', reveil);
    return () => {
      abonnes.delete(abonne);
      clearInterval(periodique);
      window.removeEventListener('online', reveil);
      document.removeEventListener('visibilitychange', reveil);
    };
  }, []);

  const maj = (e: EtatCompromis) => {
    setEtat(e);
    enregistrerCompromis(e);
    planifierSynchro(1200);
  };

  return { etat, maj, synchro, synchroniser: () => planifierSynchro(0) };
}

/** Texte prêt à copier ou partager (questions, cases cochées, réponses notées). */
export function versTexte(e: EtatCompromis): string {
  const lignes: string[] = ['Compromis de vente : questions et réponses', ''];
  const ligne = (id: string, question: string) => {
    const r = e.reponses[id];
    lignes.push(`${r?.fait ? '[x]' : '[ ]'} ${question}`);
    if (r?.note.trim()) lignes.push(`    → ${r.note.trim()}`);
  };
  for (const rub of RUBRIQUES_COMPROMIS) {
    lignes.push(rub.titre.toUpperCase());
    for (const p of rub.points) ligne(p.id, p.question);
    lignes.push('');
  }
  const perso = e.perso.filter((p) => !p.supprime);
  if (perso.length) {
    lignes.push('NOS QUESTIONS');
    for (const p of perso) ligne(p.id, p.question);
  }
  return lignes.join('\n').trimEnd();
}
