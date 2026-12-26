// Photos et maquettes 3D : contrat partagé entre le script (Drive) et l'application.
//
// Rangement dans Google Drive, à côté des classeurs (même dossier parent que le classeur
// principal), selon l'architecture du code :
//   <dossier des classeurs>/follhome/medias/visite
//                                          /photos-avant
//                                          /photos-travaux
//                                          /3d
//                                          /<tout autre sous-dossier créé à la main>
// Les quatre rubriques ci-dessus sont créées par le script. Tout autre sous-dossier de
// follhome/medias devient une rubrique « générique » (photos, vidéos et PDF), nommée d'après
// le dossier : il suffit de créer « photos-plans » dans Drive pour avoir la rubrique « Plans ».
// « visite » reçoit photos, vidéos, mémos vocaux et panoramas pris sur place.
// Un dessin fait sur une photo est enregistré comme une nouvelle image (« … – annotée.jpg »)
// accompagnée de son dessin modifiable (« … – annotée.dessin », JSON), dans la même rubrique.
// Les fichiers ne sont jamais partagés par lien : le script les lit avec les droits
// du propriétaire et les renvoie à l'application, protégés par le jeton.
//
// Actions du script (toutes avec `jeton`) :
//   GET  action=medias                               → ReponseMedias (définition et fichiers de chaque rubrique)
//   GET  action=vignette&id=…                        → ReponseDonnees (image JPEG/PNG réduite)
//   GET  action=morceau&id=…&debut=…&fin=…           → ReponseMorceau (fin exclue, ≤ TAILLE_MORCEAU)
//   POST {action:'televerserDebut', categorie, nom, mime, taille}      → { ok, televersement }
//   POST {action:'televerserMorceau', televersement, debut, donnees}   → { ok, recu } puis { ok, termine, media }
//   POST {action:'corbeille', id}                                      → { ok }
//   POST {action:'piecesTache', categorie}                             → { ok, categorie: CategorieAvecFichiers }
//
// Pièces jointes d'une tâche de travaux (version 1.10.0) : une rubrique par tâche, d'identifiant
// « tache:["achat","05 Cuisine","Pose de l'évier"] » (voir idCategorieTache), rangée dans
//   <dossier de la maison>/<poste>/<tâche>
// où le dossier de la maison est celui des propriétés DOSSIER_TRAVAUX_ACHAT et DOSSIER_TRAVAUX_VENTE
// (créé au besoin sous follhome/travaux). Photos, vidéos, sons, PDF et documents bureautiques.
// Le script refuse tout identifiant de fichier qui n'est pas dans un des dossiers ci-dessus.

/** Identifiant d'une rubrique : celui d'une rubrique connue, ou le nom du dossier Drive. */
export type IdCategorie = string;
/**
 * Genre d'une rubrique : photos seules, maquettes, tous les médias d'une visite, ou dossier
 * générique (photos, vidéos et PDF).
 */
export type GenreMedia = 'photo' | 'modele3d' | 'visite' | 'dossier';
/** Nature d'un fichier. */
export type NatureFichier = 'photo' | 'video' | 'audio' | 'modele3d' | 'dessin' | 'pdf' | 'autre';

export interface CategorieMedia {
  id: IdCategorie;
  /** Nom affiché. */
  nom: string;
  description: string;
  /** Nom du sous-dossier Drive (sous follhome/medias). */
  dossier: string;
  genre: GenreMedia;
  /** Extensions acceptées, en minuscules, sans point. */
  extensions: string[];
  /** Taille maximale d'un fichier, en octets. */
  tailleMax: number;
}

export const DOSSIER_APPLICATION = 'follhome';
export const DOSSIER_MEDIAS = 'medias';

const MO = 1024 * 1024;
const EXTENSIONS_PHOTO = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];
const EXTENSIONS_VIDEO = ['mp4', 'mov', 'm4v', 'webm', '3gp'];
const EXTENSIONS_AUDIO = ['m4a', 'mp3', 'aac', 'ogg', 'oga', 'opus', 'wav', 'amr'];
const EXTENSION_PDF = 'pdf';
const EXTENSIONS_DOCUMENT = ['doc', 'docx', 'xls', 'xlsx', 'odt', 'ods', 'txt', 'csv'];
/** Dessin modifiable qui accompagne une image annotée. */
export const EXTENSION_DESSIN = 'dessin';

export const CATEGORIES_MEDIAS: CategorieMedia[] = [
  {
    id: 'visite',
    nom: 'Visite',
    description: 'Photos, vidéos, mémos vocaux et panoramas pris sur place, rangés par jour.',
    dossier: 'visite',
    genre: 'visite',
    extensions: [...EXTENSIONS_PHOTO, ...EXTENSIONS_VIDEO, ...EXTENSIONS_AUDIO, EXTENSION_DESSIN],
    tailleMax: 500 * MO,
  },
  {
    id: 'photos-avant',
    nom: 'Photos avant',
    description: 'La maison telle qu’elle était à l’achat (photos de l’annonce, visites).',
    dossier: 'photos-avant',
    genre: 'photo',
    extensions: [...EXTENSIONS_PHOTO, EXTENSION_DESSIN],
    tailleMax: 40 * MO,
  },
  {
    id: 'photos-travaux',
    nom: 'Projets de travaux',
    description: 'Inspirations, plans et photos des projets de travaux.',
    dossier: 'photos-travaux',
    genre: 'photo',
    extensions: [...EXTENSIONS_PHOTO, EXTENSION_DESSIN],
    tailleMax: 40 * MO,
  },
  {
    id: '3d',
    nom: 'Maquettes 3D',
    description: 'Modèles 3D de la maison au format GLB.',
    dossier: '3d',
    genre: 'modele3d',
    extensions: ['glb'],
    tailleMax: 300 * MO,
  },
];

/** Taille maximale d'un fichier dans une rubrique générique. */
export const TAILLE_MAX_GENERIQUE = 200 * MO;
const LONGUEUR_MAX_DOSSIER = 100;

/**
 * Nom de sous-dossier utilisable comme rubrique : ni vide, ni caché (commençant par un point),
 * sans caractère de contrôle ni barre oblique, de 100 caractères au plus.
 */
export function dossierValide(nom: unknown): nom is string {
  if (typeof nom !== 'string') return false;
  const n = nom.trim();
  if (!n || nom.length > LONGUEUR_MAX_DOSSIER || n.charAt(0) === '.' || n === '__proto__') return false;
  for (let i = 0; i < nom.length; i++) {
    const c = nom.charCodeAt(i);
    if (c < 32 || c === 127) return false;
  }
  return n.indexOf('/') < 0 && n.indexOf('\\') < 0;
}

/**
 * Nom affiché d'une rubrique tiré du nom de son dossier : préfixe « photos- » retiré, tirets
 * et soulignés changés en espaces, majuscule initiale. « photos-plans » → « Plans »,
 * « mes_croquis » → « Mes croquis ».
 */
export function libelleDossier(dossier: string): string {
  const sans = /^photos[-_ ]./i.test(dossier) ? dossier.slice(7) : dossier;
  const n = sans.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim() || dossier.trim();
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/** Rubrique « générique » d'un sous-dossier créé à la main ; undefined si le nom ne convient pas. */
export function categorieGenerique(dossier: unknown): CategorieMedia | undefined {
  // « tache:… » désigne les pièces d'une tâche, jamais un dossier de follhome/medias.
  if (!dossierValide(dossier) || dossier.indexOf(PREFIXE_TACHE) === 0) return undefined;
  return {
    id: dossier,
    nom: libelleDossier(dossier),
    description: `Photos, vidéos et PDF du dossier « ${dossier} » de Google Drive.`,
    dossier,
    genre: 'dossier',
    extensions: [...EXTENSIONS_PHOTO, ...EXTENSIONS_VIDEO, EXTENSION_PDF, EXTENSION_DESSIN],
    tailleMax: TAILLE_MAX_GENERIQUE,
  };
}

/**
 * Rubriques à partir des noms des sous-dossiers de follhome/medias : les rubriques connues
 * d'abord, dans leur ordre, puis les autres par ordre alphabétique (noms non valides et
 * doublons écartés).
 */
export function rubriquesDepuisDossiers(noms: readonly unknown[]): CategorieMedia[] {
  const vus: string[] = [];
  const generiques: CategorieMedia[] = [];
  for (const nom of noms) {
    if (typeof nom !== 'string' || categorie(nom) || vus.indexOf(nom) >= 0) continue;
    const c = categorieGenerique(nom);
    if (!c) continue;
    vus.push(nom);
    generiques.push(c);
  }
  generiques.sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return CATEGORIES_MEDIAS.concat(generiques);
}

/**
 * Taille d'un morceau échangé avec le script (téléversement et téléchargement) :
 * 4 Mio, multiple de 256 Kio comme l'exige le téléversement « resumable » de Drive.
 * Encodé en base64, un morceau fait environ 5,6 Mo, sous les limites d'Apps Script.
 */
export const TAILLE_MORCEAU = 4 * MO;

export interface Media {
  /** Identifiant du fichier Drive. */
  id: string;
  nom: string;
  mime: string;
  /** Taille en octets. */
  taille: number;
  /** Date de dernière modification, ISO 8601. */
  modifieLe: string;
  largeur?: number;
  hauteur?: number;
  /** Durée d'une vidéo, en millisecondes (quand Drive l'a calculée). */
  duree?: number;
}

/**
 * Rubrique renvoyée par le script : sa définition et ses fichiers. Un script antérieur (1.7.0)
 * ne renvoie que `id` et `fichiers` : l'application reprend alors la définition connue.
 */
export interface CategorieAvecFichiers extends Partial<Omit<CategorieMedia, 'id'>> {
  id: IdCategorie;
  fichiers: Media[];
}

export interface ReponseMedias {
  ok: true;
  categories: CategorieAvecFichiers[];
}

const GENRES: readonly string[] = ['photo', 'modele3d', 'visite', 'dossier'];

/**
 * Définition d'une rubrique reçue du script : celle qu'il envoie si elle est complète, sinon
 * celle d'une rubrique connue, sinon celle d'une rubrique générique ; undefined si l'identifiant
 * ne convient pas.
 */
export function definitionRecue(c: CategorieAvecFichiers): CategorieMedia | undefined {
  const connue = definitionCategorie(c.id);
  if (!connue) return undefined;
  const complete =
    typeof c.nom === 'string' &&
    c.nom.trim() !== '' &&
    typeof c.genre === 'string' &&
    GENRES.indexOf(c.genre) >= 0 &&
    Array.isArray(c.extensions) &&
    c.extensions.every((x) => typeof x === 'string') &&
    typeof c.tailleMax === 'number' &&
    c.tailleMax > 0;
  if (!complete) return connue;
  return {
    id: c.id,
    nom: c.nom!,
    description: typeof c.description === 'string' ? c.description : connue.description,
    dossier: typeof c.dossier === 'string' && c.dossier ? c.dossier : connue.dossier,
    genre: c.genre!,
    extensions: c.extensions!.map((x) => x.toLowerCase()),
    tailleMax: c.tailleMax!,
  };
}

export interface ReponseDonnees {
  ok: true;
  mime: string;
  /** Contenu en base64. */
  donnees: string;
}

export interface ReponseMorceau {
  ok: true;
  /** Contenu du morceau en base64. */
  donnees: string;
  /** Taille totale du fichier, en octets. */
  taille: number;
}

/** Rubrique connue (créée par le script) ; undefined pour une rubrique générique. */
export function categorie(id: unknown): CategorieMedia | undefined {
  return CATEGORIES_MEDIAS.find((c) => c.id === id);
}

/** Rubrique connue, pièces d'une tâche, ou à défaut rubrique générique du dossier de ce nom. */
export function definitionCategorie(id: unknown): CategorieMedia | undefined {
  return categorie(id) ?? categorieTache(id) ?? categorieGenerique(id);
}

// --- Pièces jointes d'une tâche de travaux ---------------------------------------------

export const PREFIXE_TACHE = 'tache:';
const LONGUEUR_MAX_NOM_TACHE = 300;

export interface RefTache {
  maison: 'achat' | 'vente';
  /** Poste (lot) du classeur. */
  lot: string;
  /** Libellé de la tâche. */
  poste: string;
}

/** Identifiant de la rubrique des pièces d'une tâche. */
export function idCategorieTache(t: RefTache): IdCategorie {
  return PREFIXE_TACHE + JSON.stringify([t.maison, t.lot, t.poste]);
}

const nomTacheValide = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() !== '' && v.length <= LONGUEUR_MAX_NOM_TACHE;

/** Tâche désignée par un identifiant de rubrique ; null si ce n'en est pas une. */
export function lireIdTache(id: unknown): RefTache | null {
  if (typeof id !== 'string' || id.indexOf(PREFIXE_TACHE) !== 0) return null;
  try {
    const v: unknown = JSON.parse(id.slice(PREFIXE_TACHE.length));
    if (!Array.isArray(v) || v.length !== 3) return null;
    const [maison, lot, poste] = v as unknown[];
    if ((maison !== 'achat' && maison !== 'vente') || !nomTacheValide(lot) || !nomTacheValide(poste))
      return null;
    return { maison, lot, poste };
  } catch {
    return null;
  }
}

/** Nom de dossier Drive tiré d'un nom de poste ou de tâche (barres obliques remplacées). */
export function nomDossierTravaux(nom: string): string {
  return nom
    .replace(/[\\/]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

/** Rubrique des pièces d'une tâche (photos, vidéos, sons, PDF, documents). */
export function categorieTache(id: unknown): CategorieMedia | undefined {
  const t = lireIdTache(id);
  if (!t) return undefined;
  return {
    id: id as string,
    nom: 'Pièces jointes',
    description: `Photos, vidéos et documents de la tâche « ${t.poste} ».`,
    dossier: nomDossierTravaux(t.poste),
    genre: 'dossier',
    extensions: [
      ...EXTENSIONS_PHOTO,
      ...EXTENSIONS_VIDEO,
      ...EXTENSIONS_AUDIO,
      EXTENSION_PDF,
      ...EXTENSIONS_DOCUMENT,
      EXTENSION_DESSIN,
    ],
    tailleMax: TAILLE_MAX_GENERIQUE,
  };
}

export function extension(nom: string): string {
  const i = nom.lastIndexOf('.');
  return i < 0 ? '' : nom.slice(i + 1).toLowerCase();
}

/** Type MIME retenu pour un fichier (les téléphones envoient parfois un type vide). */
const MIMES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
  amr: 'audio/amr',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  txt: 'text/plain',
  csv: 'text/csv',
};

/**
 * Filtre du bouton « Documents » : les extensions de la rubrique qui ne sont ni photo, ni vidéo,
 * ni son, ni dessin, avec leur type MIME. Sans image/* ni video/*, Android ouvre directement
 * son explorateur de fichiers au lieu de l'appareil photo ou de la galerie.
 */
export function filtreDocuments(c: Pick<CategorieMedia, 'extensions'>): string {
  const docs = c.extensions.filter(
    (x) =>
      !EXTENSIONS_PHOTO.includes(x) &&
      !EXTENSIONS_VIDEO.includes(x) &&
      !EXTENSIONS_AUDIO.includes(x) &&
      x !== EXTENSION_DESSIN &&
      x !== 'glb',
  );
  const mimes = docs.map((x) => MIMES[x] ?? (x === EXTENSION_PDF ? 'application/pdf' : '')).filter(Boolean);
  return [...docs.map((x) => `.${x}`), ...new Set(mimes)].join(',');
}

export function mimePour(nom: string, mimeNavigateur = ''): string {
  const ext = extension(nom);
  if (ext === 'glb') return 'model/gltf-binary';
  if (ext === EXTENSION_DESSIN) return 'application/json';
  if (ext === EXTENSION_PDF) return 'application/pdf';
  const m = mimeNavigateur.split(';')[0]!.trim().toLowerCase();
  // Le type du navigateur prime s'il est de la même famille (un .webm peut être un son).
  if (/^(image|video|audio)\/[a-z0-9.+-]+$/.test(m)) return m;
  return MIMES[ext] ?? 'application/octet-stream';
}

/** Nature d'un fichier, d'après son type puis son extension. */
export function nature(m: { nom: string; mime: string }): NatureFichier {
  const ext = extension(m.nom);
  if (ext === EXTENSION_DESSIN) return 'dessin';
  if (ext === 'glb' || m.mime === 'model/gltf-binary') return 'modele3d';
  if (ext === EXTENSION_PDF || m.mime === 'application/pdf') return 'pdf';
  if (m.mime.startsWith('image/')) return 'photo';
  if (m.mime.startsWith('video/')) return 'video';
  if (m.mime.startsWith('audio/')) return 'audio';
  if (EXTENSIONS_PHOTO.includes(ext)) return 'photo';
  if (EXTENSIONS_VIDEO.includes(ext)) return 'video';
  if (EXTENSIONS_AUDIO.includes(ext)) return 'audio';
  return 'autre';
}

/** Photo panoramique : nommée « Panorama… »/« PANO… », ou au moins deux fois plus large que haute. */
export function estPanorama(m: { nom: string; mime: string; largeur?: number; hauteur?: number }): boolean {
  if (nature(m) !== 'photo') return false;
  if (/^pano/i.test(m.nom) || /[_ -]pano/i.test(m.nom)) return true;
  return !!m.largeur && !!m.hauteur && m.largeur >= 2 * m.hauteur;
}

/** Nom du dessin modifiable d'une image annotée : « X – annotée.jpg » → « X – annotée.dessin ». */
export function nomDessin(nomImage: string): string {
  const i = nomImage.lastIndexOf('.');
  return (i < 0 ? nomImage : nomImage.slice(0, i)) + '.' + EXTENSION_DESSIN;
}

/** Nom de l'image annotée tirée d'une photo : « Cuisine.jpg » → « Cuisine – annotée.jpg ». */
export function nomAnnotee(nomOriginal: string): string {
  const i = nomOriginal.lastIndexOf('.');
  const base = (i < 0 ? nomOriginal : nomOriginal.slice(0, i)).replace(/ – annotée( \(\d+\))?$/, '');
  return `${base} – annotée.jpg`;
}

/**
 * Jour de prise d'un média, aaaa-mm-jj : lu dans le nom quand il en contient un
 * (« Visite 2026-12-21 14-05-12 – photo.jpg », « IMG_20261221_140512.jpg »), sinon date de dépôt.
 */
export function jourDuMedia(m: { nom: string; modifieLe: string }): string {
  const a = /(20\d\d)-(\d\d)-(\d\d)/.exec(m.nom) ?? /(?:^|\D)(20\d\d)(\d\d)(\d\d)(?:\D|$)/.exec(m.nom);
  if (a) {
    const [, y, mo, d] = a;
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) return `${y}-${mo}-${d}`;
  }
  return m.modifieLe.slice(0, 10);
}

/** Nom de fichier sans chemin ni caractère gênant, extension conservée. */
export function nomPropre(nom: string): string {
  const base = nom.split(/[\\/]/).pop() ?? '';
  const propre = [...base]
    .map((c) => (c.charCodeAt(0) < 32 || '<>:"|?*'.includes(c) ? '_' : c))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(-150);
  return propre || 'fichier';
}

export type ResultatFichier = { ok: true; nom: string; mime: string } | { ok: false; erreur: string };

/**
 * Contrôle un fichier avant téléversement (fait par l'application, refait par le script).
 * `definition` : celle de la rubrique telle que listée (réponse du script, dossiers de Drive) ;
 * à défaut, celle d'une rubrique connue ou générique de cet identifiant. Le script vérifie
 * en plus que le dossier d'une rubrique générique existe.
 */
export function validerFichier(
  categorieId: unknown,
  nom: unknown,
  taille: unknown,
  mime = '',
  definition?: CategorieMedia,
): ResultatFichier {
  const c = definition && definition.id === categorieId ? definition : definitionCategorie(categorieId);
  if (!c) return { ok: false, erreur: 'categorie_inconnue' };
  if (typeof nom !== 'string' || !nom.trim()) return { ok: false, erreur: 'nom_manquant' };
  const propre = nomPropre(nom);
  if (!c.extensions.includes(extension(propre))) return { ok: false, erreur: 'extension_refusee' };
  if (typeof taille !== 'number' || !Number.isInteger(taille) || taille <= 0) {
    return { ok: false, erreur: 'taille_invalide' };
  }
  if (taille > c.tailleMax) return { ok: false, erreur: 'fichier_trop_gros' };
  return { ok: true, nom: propre, mime: mimePour(propre, mime) };
}

/** Bornes des morceaux d'un fichier : [debut, fin[ successifs. */
export function morceaux(taille: number, pas = TAILLE_MORCEAU): [number, number][] {
  const liste: [number, number][] = [];
  for (let d = 0; d < taille; d += pas) liste.push([d, Math.min(taille, d + pas)]);
  return liste;
}

/** Contrôle une demande de morceau (téléchargement). */
export function validerMorceau(debut: unknown, fin: unknown): { debut: number; fin: number } | null {
  const d = Number(debut);
  const f = Number(fin);
  if (!Number.isInteger(d) || !Number.isInteger(f) || d < 0 || f <= d || f - d > TAILLE_MORCEAU) return null;
  return { debut: d, fin: f };
}
