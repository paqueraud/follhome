// Notes partagées entre appareils (ex. questions du compromis) : coches, réponses notées,
// questions ajoutées. Le script les garde dans un fichier JSON de Google Drive
// (`follhome/notes/<cle>.json`) et fusionne, sous verrou, ce que chaque appareil envoie.
// Règle de fusion : pour chaque élément, la version modifiée le plus récemment l'emporte ;
// une suppression est gardée comme une marque (« supprime ») pour ne pas ressusciter.

export interface ReponseNote {
  fait: boolean;
  note: string;
  /** Horodatage (ms) de la dernière modification ; absent pour les données d'avant la synchronisation. */
  modifieLe?: number;
}

export interface QuestionNote {
  id: string;
  question: string;
  modifieLe?: number;
  supprime?: boolean;
}

export interface EtatNotes {
  reponses: Record<string, ReponseNote>;
  perso: QuestionNote[];
}

/** Nom de liste accepté par le script (devient le nom du fichier JSON dans Drive). */
export function cleNotesValide(cle: unknown): cle is string {
  return typeof cle === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(cle);
}
export const DOSSIER_NOTES = 'notes';
/** Taille maximale acceptée par le script (texte JSON). */
export const TAILLE_MAX_NOTES = 200_000;

export function notesVides(): EtatNotes {
  return { reponses: {}, perso: [] };
}

function nombre(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** Remet en forme des notes reçues (fichier, appareil) ; ignore tout ce qui est mal formé. */
export function normaliserNotes(brut: unknown): EtatNotes {
  const e = notesVides();
  if (!brut || typeof brut !== 'object') return e;
  const b = brut as { reponses?: unknown; perso?: unknown };
  if (b.reponses && typeof b.reponses === 'object') {
    for (const [id, r] of Object.entries(b.reponses as Record<string, unknown>)) {
      if (!r || typeof r !== 'object' || id.length > 100) continue;
      const x = r as Record<string, unknown>;
      const rep: ReponseNote = {
        fait: x.fait === true,
        note: typeof x.note === 'string' ? x.note.slice(0, 5000) : '',
      };
      if (nombre(x.modifieLe)) rep.modifieLe = nombre(x.modifieLe);
      e.reponses[id] = rep;
    }
  }
  if (Array.isArray(b.perso)) {
    for (const q of b.perso as unknown[]) {
      if (!q || typeof q !== 'object') continue;
      const x = q as Record<string, unknown>;
      if (typeof x.id !== 'string' || typeof x.question !== 'string' || x.id.length > 100) continue;
      const qn: QuestionNote = { id: x.id, question: x.question.slice(0, 1000) };
      if (nombre(x.modifieLe)) qn.modifieLe = nombre(x.modifieLe);
      if (x.supprime === true) qn.supprime = true;
      e.perso.push(qn);
    }
  }
  return e;
}

/**
 * Fusionne deux états. À date égale (ou sans date), on garde l'élément le plus « riche »
 * (coché ou annoté) pour ne jamais perdre une saisie faite avant la synchronisation.
 */
export function fusionnerNotes(a: EtatNotes, b: EtatNotes): EtatNotes {
  const reponses: Record<string, ReponseNote> = { ...a.reponses };
  for (const [id, rb] of Object.entries(b.reponses)) {
    const ra = reponses[id];
    if (!ra) {
      reponses[id] = rb;
      continue;
    }
    const da = nombre(ra.modifieLe);
    const db = nombre(rb.modifieLe);
    if (db > da) reponses[id] = rb;
    else if (db === da) {
      const poids = (r: ReponseNote) => (r.fait ? 1 : 0) + r.note.length;
      if (poids(rb) > poids(ra)) reponses[id] = rb;
    }
  }
  const perso = new Map<string, QuestionNote>();
  for (const q of [...a.perso, ...b.perso]) {
    const autre = perso.get(q.id);
    if (!autre) perso.set(q.id, q);
    else {
      const da = nombre(autre.modifieLe);
      const dq = nombre(q.modifieLe);
      if (dq > da || (dq === da && q.supprime && !autre.supprime)) perso.set(q.id, q);
    }
  }
  return { reponses, perso: [...perso.values()].sort((x, y) => nombre(x.modifieLe) - nombre(y.modifieLe)) };
}

/** Deux états identiques (pour éviter des écritures inutiles). */
export function memesNotes(a: EtatNotes, b: EtatNotes): boolean {
  return JSON.stringify(fusionnerNotes(a, notesVides())) === JSON.stringify(fusionnerNotes(b, notesVides()));
}
