// Photos et maquettes 3D : contrat partagé entre le script (Drive) et l'application.
//
// Rangement dans Google Drive, à côté des classeurs (même dossier parent que le classeur
// principal), selon l'architecture du code :
//   <dossier des classeurs>/follhome/medias/photos-avant
//                                          /photos-travaux
//                                          /3d
// Les fichiers ne sont jamais partagés par lien : le script les lit avec les droits
// du propriétaire et les renvoie à l'application, protégés par le jeton.
//
// Actions du script (toutes avec `jeton`) :
//   GET  action=medias                               → ReponseMedias
//   GET  action=vignette&id=…                        → ReponseDonnees (image JPEG/PNG réduite)
//   GET  action=morceau&id=…&debut=…&fin=…           → ReponseMorceau (fin exclue, ≤ TAILLE_MORCEAU)
//   POST {action:'televerserDebut', categorie, nom, mime, taille}      → { ok, televersement }
//   POST {action:'televerserMorceau', televersement, debut, donnees}   → { ok, recu } puis { ok, termine, media }
//   POST {action:'corbeille', id}                                      → { ok }
// Le script refuse tout identifiant de fichier qui n'est pas dans un des dossiers ci-dessus.

export type IdCategorie = 'photos-avant' | 'photos-travaux' | '3d';
export type GenreMedia = 'photo' | 'modele3d';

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

export const CATEGORIES_MEDIAS: CategorieMedia[] = [
  {
    id: 'photos-avant',
    nom: 'Photos avant',
    description: 'La maison telle qu’elle était à l’achat (photos de l’annonce, visites).',
    dossier: 'photos-avant',
    genre: 'photo',
    extensions: EXTENSIONS_PHOTO,
    tailleMax: 40 * MO,
  },
  {
    id: 'photos-travaux',
    nom: 'Projets de travaux',
    description: 'Inspirations, plans et photos des projets de travaux.',
    dossier: 'photos-travaux',
    genre: 'photo',
    extensions: EXTENSIONS_PHOTO,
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
}

export interface CategorieAvecFichiers {
  id: IdCategorie;
  fichiers: Media[];
}

export interface ReponseMedias {
  ok: true;
  categories: CategorieAvecFichiers[];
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

export function categorie(id: unknown): CategorieMedia | undefined {
  return CATEGORIES_MEDIAS.find((c) => c.id === id);
}

export function extension(nom: string): string {
  const i = nom.lastIndexOf('.');
  return i < 0 ? '' : nom.slice(i + 1).toLowerCase();
}

/** Type MIME retenu pour un fichier (les téléphones envoient parfois un type vide). */
export function mimePour(nom: string, mimeNavigateur = ''): string {
  const ext = extension(nom);
  if (ext === 'glb') return 'model/gltf-binary';
  if (mimeNavigateur.startsWith('image/')) return mimeNavigateur;
  const images: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
  };
  return images[ext] ?? 'application/octet-stream';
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

/** Contrôle un fichier avant téléversement (fait par l'application, refait par le script). */
export function validerFichier(
  categorieId: unknown,
  nom: unknown,
  taille: unknown,
  mime = '',
): ResultatFichier {
  const c = categorie(categorieId);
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
