// Recherche plein texte dans le modèle : logique pure, sans React, testable seule.
// Comparaison insensible à la casse, aux accents, aux apostrophes et aux espaces multiples.
import { cellule } from '../composants/format.ts';
import type { Cellule } from '../noyau/cellules.ts';
import type { Modele } from '../noyau/modele.ts';

export type TypeResultat =
  'jalon' | 'demarche' | 'vigilance' | 'astuce' | 'idee' | 'poste' | 'synthese' | 'reference';

export const LIBELLES_TYPES: Record<TypeResultat, string> = {
  jalon: 'Jalons',
  demarche: 'Démarches',
  vigilance: 'Points de vigilance',
  astuce: 'Astuces',
  idee: 'Idées',
  poste: 'Postes de travaux',
  synthese: 'Synthèse',
  reference: 'Tables de référence',
};

const ORDRE_TYPES: TypeResultat[] = [
  'jalon',
  'demarche',
  'vigilance',
  'astuce',
  'idee',
  'poste',
  'synthese',
  'reference',
];

/** Morceau de texte, mis en évidence ou non. */
export interface Segment {
  texte: string;
  marque: boolean;
}

export interface Resultat {
  type: TypeResultat;
  /** Identifiant unique dans son groupe (clé React). */
  id: string;
  titre: Segment[];
  /** Information de repérage (date, thème, lot, onglet…). */
  contexte: string | null;
  /** Passage trouvé hors du titre, avec le nom du champ. */
  passage: { champ: string; segments: Segment[] } | null;
  lien: string;
}

export interface Groupe {
  type: TypeResultat;
  libelle: string;
  /** Nombre total de résultats, y compris ceux qui ne sont pas renvoyés. */
  total: number;
  resultats: Resultat[];
}

export interface ReponseRecherche {
  /** Vrai si le terme compte moins de 2 caractères utiles. */
  tropCourt: boolean;
  total: number;
  groupes: Groupe[];
}

export const LONGUEUR_MIN = 2;
export const LIMITE_PAR_TYPE = 50;

// ——— Pliage du texte ———

// Classes de caractères construites à partir des points de code (pas de caractère invisible dans le source).
const car = (...codes: number[]) => String.fromCharCode(...codes);
/** Espaces insécables et fines. */
const ESPACES = new RegExp(`[\\s${car(0xa0, 0x202f, 0x2007, 0x2009)}]`);
/** Apostrophes typographiques, prime, accent aigu isolé, accent grave. */
const APOSTROPHES = new RegExp(`[${car(0x2018, 0x2019, 0x201a, 0x201b, 0x2032, 0xb4, 0x60)}]`);
const ESPACE_NULLE = car(0x200b);
/** Diacritiques combinants (après décomposition NFD). */
const DIACRITIQUES = new RegExp(`[${car(0x300)}-${car(0x36f)}]`, 'g');

function plierCaractere(c: string): string {
  if (ESPACES.test(c)) return ' ';
  if (APOSTROPHES.test(c)) return "'";
  if (c === ESPACE_NULLE) return '';
  const minuscule = c.toLowerCase();
  if (minuscule === 'œ') return 'oe';
  if (minuscule === 'æ') return 'ae';
  return minuscule.normalize('NFD').replace(DIACRITIQUES, '');
}

/**
 * Plie un texte pour la comparaison (comme `normaliser` de noyau/libelles.ts, accents en moins)
 * et garde, pour chaque caractère plié, sa position dans le texte d'origine.
 */
export function plier(texte: string): { plie: string; origine: number[] } {
  let plie = '';
  const origine: number[] = [];
  let i = 0;
  for (const c of texte) {
    const f = plierCaractere(c);
    for (const x of f) {
      // Espaces multiples réduites à une seule.
      if (x === ' ' && (plie === '' || plie.endsWith(' '))) continue;
      plie += x;
      origine.push(i);
    }
    i += c.length;
  }
  return { plie, origine };
}

/** Forme comparable d'un texte : minuscules, sans accents, espaces réduites. */
export function sansAccents(texte: string): string {
  return plier(texte).plie.trim();
}

/** Mots de la recherche, pliés. */
export function termes(q: string): string[] {
  return sansAccents(q)
    .replace(/["«»]/g, ' ')
    .split(' ')
    .filter((t) => t !== '');
}

/** Intervalles [début, fin[ du texte d'origine qui correspondent à l'un des termes. */
function intervalles(texte: string, mots: string[]): [number, number][] {
  const { plie, origine } = plier(texte);
  const trouves: [number, number][] = [];
  for (const mot of mots) {
    let k = plie.indexOf(mot);
    while (k !== -1) {
      const debut = origine[k] ?? 0;
      const dernier = origine[k + mot.length - 1] ?? debut;
      // Fin : après le dernier caractère d'origine concerné.
      const fin = dernier + ((texte.codePointAt(dernier) ?? 0) > 0xffff ? 2 : 1);
      trouves.push([debut, fin]);
      k = plie.indexOf(mot, k + mot.length);
    }
  }
  trouves.sort((a, b) => a[0] - b[0]);
  // Fusion des chevauchements.
  const fusion: [number, number][] = [];
  for (const [d, f] of trouves) {
    const der = fusion[fusion.length - 1];
    if (der && d <= der[1]) der[1] = Math.max(der[1], f);
    else fusion.push([d, f]);
  }
  return fusion;
}

/** Découpe un texte en segments, les correspondances marquées. */
export function surligner(texte: string, mots: string[]): Segment[] {
  const segments: Segment[] = [];
  let pos = 0;
  for (const [d, f] of intervalles(texte, mots)) {
    if (d > pos) segments.push({ texte: texte.slice(pos, d), marque: false });
    segments.push({ texte: texte.slice(d, f), marque: true });
    pos = f;
  }
  if (pos < texte.length) segments.push({ texte: texte.slice(pos), marque: false });
  return segments;
}

const AVANT = 50;
const APRES = 90;

/** Extrait du texte autour de la première correspondance, avec points de suspension. */
export function extrait(texte: string, mots: string[]): Segment[] {
  const plat = texte.replace(/\s+/g, ' ').trim();
  const premier = intervalles(plat, mots)[0];
  if (!premier || plat.length <= AVANT + APRES) return surligner(plat, mots);
  let debut = Math.max(0, premier[0] - AVANT);
  let fin = Math.min(plat.length, premier[1] + APRES);
  // Couper sur une espace plutôt qu'au milieu d'un mot.
  if (debut > 0) {
    const e = plat.indexOf(' ', debut);
    if (e !== -1 && e < premier[0]) debut = e + 1;
  }
  if (fin < plat.length) {
    const e = plat.lastIndexOf(' ', fin);
    if (e > premier[1]) fin = e;
  }
  const segments = surligner(plat.slice(debut, fin), mots);
  if (debut > 0) segments.unshift({ texte: '… ', marque: false });
  if (fin < plat.length) segments.push({ texte: ' …', marque: false });
  return segments;
}

// ——— Recherche ———

interface Champ {
  nom: string;
  texte: string | null | undefined;
}

interface Candidat {
  type: TypeResultat;
  id: string;
  titre: string;
  contexte: string | null;
  champs: Champ[];
  lien: string;
}

function contient(texte: string | null | undefined, mot: string): boolean {
  return !!texte && sansAccents(texte).includes(mot);
}

function evaluer(c: Candidat, mots: string[]): Resultat | null {
  const textes = [c.titre, ...c.champs.map((ch) => ch.texte)];
  // Chaque mot doit figurer quelque part dans l'élément.
  if (!mots.every((mot) => textes.some((t) => contient(t, mot)))) return null;
  // Passage : le champ qui contient le plus de mots, s'il en apporte que le titre n'a pas.
  const absentsDuTitre = mots.filter((mot) => !contient(c.titre, mot));
  let passage: Resultat['passage'] = null;
  let meilleur = 0;
  for (const ch of c.champs) {
    const utiles = absentsDuTitre.filter((mot) => contient(ch.texte, mot)).length;
    if (utiles > meilleur && ch.texte) {
      meilleur = utiles;
      passage = { champ: ch.nom, segments: extrait(ch.texte, mots) };
    }
  }
  return {
    type: c.type,
    id: c.id,
    titre: surligner(c.titre, mots),
    contexte: c.contexte,
    passage,
    lien: c.lien,
  };
}

function texteCellule(c: Cellule | undefined): string {
  if (c === null || c === undefined) return '';
  return typeof c === 'string' ? c.trim() : cellule(c);
}

/** Tous les éléments où chercher, dans l'ordre d'affichage. */
export function candidats(m: Modele): Candidat[] {
  const liste: Candidat[] = [];
  for (const j of m.jalons) {
    liste.push({
      type: 'jalon',
      id: j.n,
      titre: j.libelle,
      contexte: j.date ? dateFr(j.date) : null,
      champs: [
        { nom: 'Comment faire', texte: j.commentFaire },
        { nom: 'Règle', texte: j.regle },
      ],
      lien: `/jalons/${encodeURIComponent(j.n)}`,
    });
  }
  for (const d of m.demarches) {
    liste.push({
      type: 'demarche',
      id: d.n,
      titre: d.libelle,
      contexte: d.categorie,
      champs: [
        { nom: 'Catégorie', texte: d.categorie },
        { nom: 'Notes', texte: d.notes },
        { nom: 'Comment faire', texte: d.commentFaire },
        { nom: 'Avec qui', texte: d.avecQui },
        { nom: 'Impact', texte: d.impact },
      ],
      lien: `/a-faire/${encodeURIComponent(d.n)}`,
    });
  }
  for (const p of m.vigilance) {
    liste.push({
      type: 'vigilance',
      id: p.n,
      titre: p.libelle,
      contexte: p.echeance ? dateFr(p.echeance) : null,
      champs: [
        { nom: 'Risque', texte: p.risque },
        { nom: 'Parade', texte: p.parade },
      ],
      lien: '/vigilance',
    });
  }
  for (const a of m.astuces) {
    liste.push({
      type: 'astuce',
      id: a.n,
      titre: a.libelle,
      contexte: a.theme,
      champs: [
        { nom: 'Thème', texte: a.theme },
        { nom: 'Quand', texte: a.quand },
        { nom: 'Gain possible', texte: a.gain },
        { nom: 'Comment faire', texte: a.commentFaire },
        { nom: 'Vigilance', texte: a.vigilance },
      ],
      lien: '/conseils',
    });
  }
  for (const i of m.idees) {
    liste.push({
      type: 'idee',
      id: i.n,
      titre: i.libelle,
      contexte: i.theme,
      champs: [
        { nom: 'Thème', texte: i.theme },
        { nom: 'Pourquoi', texte: i.pourquoi },
        { nom: 'Comment s’y prendre', texte: i.comment },
      ],
      lien: '/conseils',
    });
  }
  for (const p of m.travaux.postes) {
    liste.push({
      type: 'poste',
      id: `${p.lot}\u0000${p.poste}\u0000${p.ligne}`,
      titre: p.poste,
      contexte: p.lot,
      champs: [
        { nom: 'Lot', texte: p.lot },
        { nom: 'Entreprise', texte: p.entreprise },
        { nom: 'Notes', texte: p.notes },
      ],
      lien: `/travaux/poste?${new URLSearchParams({ lot: p.lot, poste: p.poste }).toString()}`,
    });
  }
  for (const l of m.synthese) {
    if (!l.libelle) continue;
    liste.push({
      type: 'synthese',
      id: String(l.ligne),
      titre: l.libelle,
      contexte: l.bloc,
      champs: [],
      lien: '/finances',
    });
  }
  for (const t of m.references) {
    t.lignes.forEach((ligne, k) => {
      const texte = ligne
        .map(texteCellule)
        .filter((x) => x !== '' && x !== '—')
        .join(' · ');
      if (!texte) return;
      liste.push({
        type: 'reference',
        id: `${t.classeur}\u0000${t.onglet}\u0000${k}`,
        titre: t.onglet,
        contexte: null,
        champs: [{ nom: 'Ligne', texte }],
        lien: '/finances',
      });
    });
  }
  return liste;
}

function dateFr(iso: string): string {
  const [a, mo, j] = iso.slice(0, 10).split('-');
  return a && mo && j ? `${j}/${mo}/${a}` : iso;
}

export function rechercher(m: Modele, q: string, limite = LIMITE_PAR_TYPE): ReponseRecherche {
  const mots = termes(q);
  if (mots.join(' ').length < LONGUEUR_MIN) return { tropCourt: true, total: 0, groupes: [] };
  const parType = new Map<TypeResultat, Resultat[]>();
  for (const c of candidats(m)) {
    const r = evaluer(c, mots);
    if (r) parType.set(r.type, [...(parType.get(r.type) ?? []), r]);
  }
  const groupes: Groupe[] = [];
  let total = 0;
  for (const type of ORDRE_TYPES) {
    const tous = parType.get(type);
    if (!tous?.length) continue;
    total += tous.length;
    groupes.push({
      type,
      libelle: LIBELLES_TYPES[type],
      total: tous.length,
      resultats: tous.slice(0, limite),
    });
  }
  return { tropCourt: false, total, groupes };
}
