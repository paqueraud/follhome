// Listes de questions synchronisées entre appareils (compromis, courtier…) : réponses gardées
// sur l'appareil et fusionnées par le script dans Google Drive (follhome/notes/<cle>.json).
// Fusion élément par élément : src/noyau/notes.ts.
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

export interface PointQuestion {
  id: string;
  question: string;
  /** Pourquoi c'est important, ce qu'il faut obtenir. */
  detail: string;
  /** À ne surtout pas oublier. */
  essentiel?: boolean;
}

export interface RubriqueQuestions {
  id: string;
  titre: string;
  resume: string;
  points: PointQuestion[];
}

export type ReponseQuestion = ReponseNote;
export type QuestionPerso = QuestionNote;
export type EtatQuestions = EtatNotes;
export type EtatSynchro = 'demo' | 'en-cours' | 'ok' | 'hors-ligne' | 'script-ancien' | 'erreur';

/** Clé locale (la première liste avait sa clé propre, gardée pour ne rien perdre). */
function cleLocale(cle: string): string {
  return cle === 'compromis' ? 'follhome.compromis' : `follhome.notes.${cle}`;
}

export function lireNotes(cle: string): EtatQuestions {
  try {
    const brut = localStorage.getItem(cleLocale(cle));
    if (brut) return normaliserNotes(JSON.parse(brut));
  } catch {
    // Données illisibles : on repart de zéro.
  }
  return { reponses: {}, perso: [] };
}

export function enregistrerNotes(cle: string, e: EtatQuestions): void {
  try {
    localStorage.setItem(cleLocale(cle), JSON.stringify(e));
  } catch {
    // Stockage plein ou refusé : les réponses restent à l'écran.
  }
}

// Moteur de synchronisation, hors de React : par liste, un seul envoi à la fois, regroupé.
interface Moteur {
  minuterie: ReturnType<typeof setTimeout> | null;
  enVol: boolean;
  dernier: EtatSynchro;
  abonnes: Set<(s: EtatSynchro, notes: EtatQuestions | null) => void>;
}
const moteurs = new Map<string, Moteur>();

function moteur(cle: string): Moteur {
  let m = moteurs.get(cle);
  if (!m) {
    m = { minuterie: null, enVol: false, dernier: 'en-cours', abonnes: new Set() };
    moteurs.set(cle, m);
  }
  return m;
}

function annoncer(cle: string, s: EtatSynchro, notes: EtatQuestions | null = null) {
  const m = moteur(cle);
  m.dernier = s;
  for (const f of m.abonnes) f(s, notes);
}

export function planifierSynchro(cle: string, delai = 0) {
  const m = moteur(cle);
  if (m.minuterie) clearTimeout(m.minuterie);
  m.minuterie = setTimeout(() => void synchroniserNotes(cle), delai);
}

export async function synchroniserNotes(cle: string): Promise<void> {
  const r = lireReglages();
  const m = moteur(cle);
  if (estModeDemo(r)) return annoncer(cle, 'demo');
  if (m.enVol) return planifierSynchro(cle, 1000);
  m.enVol = true;
  annoncer(cle, 'en-cours');
  try {
    const envoye = lireNotes(cle);
    const rep = await appelerPost<{ ok: true; notes: EtatNotes }>(r.urlScript, {
      action: 'notes',
      jeton: r.jeton,
      cle,
      notes: envoye,
    });
    // Ce qui a été saisi pendant l'envoi est gardé : on refusionne avec l'état local du moment.
    const local = lireNotes(cle);
    const fusion = fusionnerNotes(local, normaliserNotes(rep.notes));
    const change = !memesNotes(fusion, local);
    if (change) enregistrerNotes(cle, fusion);
    annoncer(cle, 'ok', change ? fusion : null);
    if (!memesNotes(local, envoye)) planifierSynchro(cle, 800);
  } catch (e) {
    const code = e instanceof ErreurScript ? e.code : '';
    annoncer(
      cle,
      code === 'reseau'
        ? 'hors-ligne'
        : code === 'action_inconnue' || code === 'cle_inconnue'
          ? 'script-ancien'
          : 'erreur',
    );
  } finally {
    m.enVol = false;
  }
}

/**
 * État d'une liste et synchronisation : envoi à l'ouverture, après chaque modification
 * (regroupées), toutes les 30 s, au retour du réseau et quand l'application revient au premier plan.
 */
export function useNotes(cle: string) {
  const [etat, setEtat] = useState<EtatQuestions>(() => lireNotes(cle));
  const [synchro, setSynchro] = useState<EtatSynchro>(() =>
    estModeDemo(lireReglages()) ? 'demo' : moteur(cle).dernier,
  );

  useEffect(() => {
    const m = moteur(cle);
    const abonne = (s: EtatSynchro, notes: EtatQuestions | null) => {
      setSynchro(s);
      if (notes) setEtat(notes);
    };
    m.abonnes.add(abonne);
    planifierSynchro(cle, 0);
    const periodique = setInterval(() => planifierSynchro(cle, 0), 30_000);
    const reveil = () => {
      if (document.visibilityState === 'visible') planifierSynchro(cle, 0);
    };
    window.addEventListener('online', reveil);
    document.addEventListener('visibilitychange', reveil);
    return () => {
      m.abonnes.delete(abonne);
      clearInterval(periodique);
      window.removeEventListener('online', reveil);
      document.removeEventListener('visibilitychange', reveil);
    };
  }, [cle]);

  const maj = (e: EtatQuestions) => {
    setEtat(e);
    enregistrerNotes(cle, e);
    planifierSynchro(cle, 1200);
  };

  return { etat, maj, synchro, synchroniser: () => planifierSynchro(cle, 0) };
}

/** Texte prêt à copier ou partager (questions, cases cochées, réponses notées). */
export function versTexteNotes(titre: string, rubriques: RubriqueQuestions[], e: EtatQuestions): string {
  const lignes: string[] = [titre, ''];
  const ligne = (id: string, question: string) => {
    const r = e.reponses[id];
    lignes.push(`${r?.fait ? '[x]' : '[ ]'} ${question}`);
    if (r?.note.trim()) lignes.push(`    → ${r.note.trim()}`);
  };
  for (const rub of rubriques) {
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
