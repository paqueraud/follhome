// Photos et maquettes 3D : liste, vignettes, téléchargement par morceaux (gardé dans le cache
// du navigateur pour le hors connexion) et envoi depuis le téléphone.
// Contrat avec le script : src/noyau/medias.ts. Mode démonstration : médias générés, en mémoire.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CATEGORIES_MEDIAS,
  categorieTache,
  definitionCategorie,
  definitionRecue,
  morceaux,
  rubriquesDepuisDossiers,
  TAILLE_MORCEAU,
  validerFichier,
  type CategorieAvecFichiers,
  type CategorieMedia,
  type IdCategorie,
  type Media,
  type ReponseDonnees,
  type ReponseMedias,
  type ReponseMorceau,
} from '../noyau/medias.ts';
import { appelerGet, appelerPost, ErreurScript } from './client.ts';
import { contenuEnvoi, estLocal } from './envois.ts';
import { estModeDemo, lireReglages, useReglages, type Reglages } from './reglages.ts';

const NOM_CACHE = 'follhome-medias';
const ORIGINE_CACHE = 'https://follhome.invalid/medias';

// ---------------------------------------------------------------------------
// Démonstration : médias générés, plus ceux ajoutés pendant la session.

interface MediaDemo extends Media {
  categorie: IdCategorie;
  blob: () => Blob;
}

let demo: MediaDemo[] | null = null;

/** Chargés à la demande : le générateur de démonstration n'alourdit pas le démarrage. */
async function mediasDemo(): Promise<MediaDemo[]> {
  if (demo) return demo;
  const { creerGlbDemo, creerPdfDemo, DOSSIER_PLANS_DEMO, PHOTOS_DEMO, PLANS_DEMO, VISITE_DEMO } =
    await import('../../fixtures/medias-demo.ts');
  if (demo) return demo;
  const jour = new Date().toISOString();
  const photos = (['photos-avant', 'photos-travaux'] as const).flatMap((c) =>
    PHOTOS_DEMO[c].map((p, i): MediaDemo => ({
      id: `demo-${c}-${i}`,
      nom: p.nom,
      mime: 'image/svg+xml',
      taille: p.svg.length,
      modifieLe: jour,
      categorie: c,
      blob: () => new Blob([p.svg], { type: 'image/svg+xml' }),
    })),
  );
  const visite = VISITE_DEMO.map((p, i): MediaDemo => ({
    id: `demo-visite-${i}`,
    nom: p.nom,
    mime: 'image/svg+xml',
    taille: p.svg.length,
    modifieLe: jour,
    categorie: 'visite',
    ...(i === 0 ? { largeur: 1600, hauteur: 400 } : {}),
    blob: () => new Blob([p.svg], { type: 'image/svg+xml' }),
  }));
  const plans = PLANS_DEMO.map((p, i): MediaDemo => ({
    id: `demo-plans-${i}`,
    nom: p.nom,
    mime: 'image/svg+xml',
    taille: p.svg.length,
    modifieLe: jour,
    categorie: DOSSIER_PLANS_DEMO,
    blob: () => new Blob([p.svg], { type: 'image/svg+xml' }),
  }));
  const pdf = creerPdfDemo();
  const glb = creerGlbDemo();
  demo = [
    ...visite,
    ...photos,
    ...plans,
    {
      id: 'demo-plans-pdf',
      nom: 'Plan de démonstration.pdf',
      mime: 'application/pdf',
      taille: pdf.length,
      modifieLe: jour,
      categorie: DOSSIER_PLANS_DEMO,
      blob: () => new Blob([pdf], { type: 'application/pdf' }),
    },
    {
      id: 'demo-3d-0',
      nom: 'Maison de démonstration.glb',
      mime: 'model/gltf-binary',
      taille: glb.byteLength,
      modifieLe: jour,
      categorie: '3d',
      blob: () => new Blob([glb], { type: 'model/gltf-binary' }),
    },
  ];
  return demo;
}

function versMedia(m: MediaDemo): Media {
  const { categorie: _c, blob: _b, ...media } = m;
  void _c;
  void _b;
  return media;
}

/** Sous-dossiers de démonstration en plus des quatre rubriques connues (DOSSIER_PLANS_DEMO). */
const DOSSIERS_DEMO = ['photos-plans'];

async function reponseDemo(): Promise<ReponseMedias> {
  const liste = await mediasDemo();
  return {
    ok: true,
    categories: rubriquesDepuisDossiers(DOSSIERS_DEMO).map((c) => ({
      ...c,
      fichiers: liste.filter((m) => m.categorie === c.id).map(versMedia),
    })),
  };
}

/** Pour les tests. */
export function reinitialiserMediasDemo() {
  demo = null;
  urls.clear();
}

// ---------------------------------------------------------------------------
// Liste

const CLE_LISTE = 'follhome.medias';

export function sourceMedias(r: Reglages): string {
  return estModeDemo(r) ? 'demo' : `script:${r.urlScript}`;
}

/** Dernière liste lue, gardée pour l'afficher hors connexion. */
function listeGardee(source: string): { liste: ReponseMedias; le: number } | undefined {
  try {
    const g = JSON.parse(localStorage.getItem(CLE_LISTE) ?? 'null') as {
      source: string;
      liste: ReponseMedias;
      le: number;
    } | null;
    return g && g.source === source ? { liste: g.liste, le: g.le } : undefined;
  } catch {
    return undefined;
  }
}

export async function lireListeMedias(r: Reglages = lireReglages()): Promise<ReponseMedias> {
  if (estModeDemo(r)) return reponseDemo();
  const liste = await appelerGet<ReponseMedias>(r.urlScript, { action: 'medias', jeton: r.jeton });
  try {
    localStorage.setItem(CLE_LISTE, JSON.stringify({ source: sourceMedias(r), liste, le: Date.now() }));
  } catch {
    // stockage plein
  }
  return liste;
}

/**
 * Rubriques de la liste reçue, dans son ordre : définitions envoyées par le script, ou (ancien
 * script, liste pas encore lue) celles des rubriques connues.
 */
export function rubriquesDe(liste: ReponseMedias | undefined): CategorieMedia[] {
  if (!liste) return CATEGORIES_MEDIAS;
  const r: CategorieMedia[] = [];
  for (const c of liste.categories) {
    const d = definitionRecue(c);
    if (d && !r.some((x) => x.id === d.id)) r.push(d);
  }
  return r.length ? r : CATEGORIES_MEDIAS;
}

/** Rubriques à afficher, et recherche d'une rubrique par son identifiant (paramètre d'adresse). */
export function useRubriques() {
  const { data } = useMedias();
  const rubriques = rubriquesDe(data);
  return {
    rubriques,
    /** Rubrique de la liste ; à défaut, rubrique connue ou générique de ce nom. */
    trouver: (id: unknown): CategorieMedia | undefined =>
      rubriques.find((c) => c.id === id) ?? definitionCategorie(id),
  };
}

export function useMedias() {
  const r = useReglages();
  const source = sourceMedias(r);
  const gardee = estModeDemo(r) ? undefined : listeGardee(source);
  return useQuery<ReponseMedias, Error>({
    queryKey: ['medias', source],
    queryFn: () => lireListeMedias(r),
    staleTime: 60_000,
    retry: 1,
    ...(gardee ? { initialData: gardee.liste, initialDataUpdatedAt: gardee.le } : {}),
  });
}

// ---------------------------------------------------------------------------
// Pièces jointes d'une tâche de travaux (rubrique « tache:… »)

/** Fichiers d'une tâche (aucun dossier n'est créé tant que rien n'est envoyé). */
export async function lirePiecesTache(
  cat: IdCategorie,
  r: Reglages = lireReglages(),
): Promise<CategorieAvecFichiers> {
  const def = categorieTache(cat);
  if (!def) throw new ErreurScript('categorie_inconnue', MESSAGES_ENVOI.categorie_inconnue!);
  if (estModeDemo(r)) {
    const liste = await mediasDemo();
    return { ...def, fichiers: liste.filter((m) => m.categorie === cat).map(versMedia) };
  }
  // POST : les noms du poste et de la tâche ne passent pas dans l'adresse.
  const rep = await appelerPost<{ ok: true; categorie: CategorieAvecFichiers }>(r.urlScript, {
    action: 'piecesTache',
    jeton: r.jeton,
    categorie: cat,
  });
  return rep.categorie;
}

export function usePiecesTache(cat: IdCategorie, actif = true) {
  const r = useReglages();
  return useQuery<CategorieAvecFichiers, Error>({
    queryKey: ['medias', sourceMedias(r), 'tache', cat],
    queryFn: () => lirePiecesTache(cat, r),
    staleTime: 60_000,
    retry: 1,
    enabled: actif,
  });
}

// ---------------------------------------------------------------------------
// Cache du navigateur (Cache Storage) : vignettes et fichiers, pour le hors connexion.

function cleCache(m: Media, sorte: 'vignette' | 'fichier'): string {
  return `${ORIGINE_CACHE}/${encodeURIComponent(m.id)}/${sorte}?v=${encodeURIComponent(m.modifieLe)}`;
}

async function lireCache(cle: string): Promise<Blob | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const c = await caches.open(NOM_CACHE);
    const r = await c.match(cle);
    return r ? await r.blob() : null;
  } catch {
    return null;
  }
}

async function ecrireCache(cle: string, blob: Blob): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const c = await caches.open(NOM_CACHE);
    await c.put(cle, new Response(blob, { headers: { 'Content-Type': blob.type } }));
  } catch {
    // Stockage plein ou refusé : le fichier sera simplement retéléchargé.
  }
}

/** Le fichier complet est-il déjà dans le cache (consultable hors connexion) ? */
export async function estEnCache(m: Media): Promise<boolean> {
  if (estLocal(m)) return true;
  if (typeof caches === 'undefined') return false;
  try {
    return (await (await caches.open(NOM_CACHE)).match(cleCache(m, 'fichier'))) !== undefined;
  } catch {
    return false;
  }
}

/** Range un fichier qu'on vient d'envoyer : il reste consultable sans le retélécharger. */
export async function garderEnCache(m: Media, blob: Blob): Promise<void> {
  await ecrireCache(cleCache(m, 'fichier'), blob.type ? blob : new Blob([blob], { type: m.mime }));
}

/** Efface les fichiers gardés pour le hors connexion. */
export async function viderCacheMedias(): Promise<void> {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
  if (typeof caches !== 'undefined') await caches.delete(NOM_CACHE);
}

function depuisBase64(b64: string, mime: string): Blob {
  const binaire = atob(b64);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return new Blob([octets], { type: mime });
}

function versBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => {
      const s = String(lecteur.result);
      resolve(s.slice(s.indexOf(',') + 1));
    };
    lecteur.onerror = () => reject(lecteur.error ?? new Error('Lecture du fichier impossible.'));
    lecteur.readAsDataURL(blob);
  });
}

/** URL d'objet par clé, réutilisées tant que la page vit (pas de fuite : nombre borné de médias). */
const urls = new Map<string, string>();

function urlPour(cle: string, blob: Blob): string {
  const u = urls.get(cle);
  if (u) return u;
  const nouvelle = URL.createObjectURL(blob);
  urls.set(cle, nouvelle);
  return nouvelle;
}

/** Les navigateurs n'affichent pas le HEIC : on se contente alors de la vignette de Drive. */
export function estAffichable(m: Media): boolean {
  return /^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(m.mime);
}

// ---------------------------------------------------------------------------
// Lecture

/** URL d'une vignette (photo réduite), depuis le cache ou le script. */
export async function urlVignette(m: Media, r: Reglages = lireReglages()): Promise<string> {
  const cle = cleCache(m, 'vignette');
  if (urls.has(cle)) return urls.get(cle)!;
  if (estLocal(m)) {
    if (!estAffichable(m)) throw new ErreurScript('pas_de_vignette', 'Pas d’aperçu.');
    return urlPour(cle, await chargerFichier(m, () => {}, r));
  }
  if (estModeDemo(r)) {
    const d = (await mediasDemo()).find((x) => x.id === m.id);
    if (!d) throw new ErreurScript('fichier_interdit', 'Média introuvable.');
    const b = d.blob();
    if (!b.type.startsWith('image/')) throw new ErreurScript('pas_de_vignette', 'Pas d’aperçu.');
    return urlPour(cle, b);
  }
  const enCache = await lireCache(cle);
  if (enCache) return urlPour(cle, enCache);
  let blob: Blob;
  try {
    const rep = await appelerGet<ReponseDonnees>(r.urlScript, {
      action: 'vignette',
      jeton: r.jeton,
      id: m.id,
    });
    blob = depuisBase64(rep.donnees, rep.mime);
  } catch (e) {
    // Drive n'a pas (encore) de vignette : pour une petite image lisible, on prend le fichier entier.
    if (!estAffichable(m) || m.taille > 6 * 1024 * 1024 || (e instanceof ErreurScript && e.code === 'reseau'))
      throw e;
    return urlPour(cle, await chargerFichier(m, () => {}, r));
  }
  void ecrireCache(cle, blob);
  return urlPour(cle, blob);
}

/** Contenu complet d'un média, téléchargé par morceaux. `progres` reçoit une fraction 0..1. */
export async function chargerFichier(
  m: Media,
  progres: (part: number) => void = () => {},
  r: Reglages = lireReglages(),
): Promise<Blob> {
  if (estLocal(m)) {
    // Pas encore envoyé : le fichier est sur l'appareil.
    const b = await contenuEnvoi(m.id);
    if (!b) throw new ErreurScript('fichier_introuvable', 'Fichier introuvable sur l’appareil.');
    progres(1);
    return b;
  }
  if (estModeDemo(r)) {
    const d = (await mediasDemo()).find((x) => x.id === m.id);
    if (!d) throw new ErreurScript('fichier_interdit', 'Média introuvable.');
    progres(1);
    return d.blob();
  }
  const cle = cleCache(m, 'fichier');
  const enCache = await lireCache(cle);
  if (enCache) {
    progres(1);
    return enCache;
  }
  const parts: Blob[] = [];
  const liste = morceaux(m.taille);
  for (const [i, [debut, fin]] of liste.entries()) {
    const rep = await appelerGet<ReponseMorceau>(r.urlScript, {
      action: 'morceau',
      jeton: r.jeton,
      id: m.id,
      debut: String(debut),
      fin: String(fin),
    });
    parts.push(depuisBase64(rep.donnees, m.mime));
    progres((i + 1) / liste.length);
  }
  const blob = new Blob(parts, { type: m.mime });
  await ecrireCache(cle, blob);
  return blob;
}

/** URL d'objet du fichier complet (pour <img> ou la visionneuse). */
export async function urlFichier(m: Media, progres?: (part: number) => void): Promise<string> {
  const cle = cleCache(m, 'fichier');
  if (urls.has(cle)) return urls.get(cle)!;
  return urlPour(cle, await chargerFichier(m, progres));
}

// ---------------------------------------------------------------------------
// Envoi

/**
 * Réduit une photo (2560 px au plus, JPEG 85 %) avant l'envoi : plus rapide sur le réseau
 * mobile, et sans les métadonnées (dont la position GPS). Renvoie le fichier d'origine si
 * le navigateur ne sait pas la décoder (HEIC) ou si elle est déjà petite.
 */
export async function reduirePhoto(f: File, cote = 2560): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || typeof createImageBitmap === 'undefined') return f;
  try {
    const image = await createImageBitmap(f);
    const echelle = Math.min(1, cote / Math.max(image.width, image.height));
    if (echelle === 1 && f.size < 1.5 * 1024 * 1024) return f;
    const l = Math.round(image.width * echelle);
    const h = Math.round(image.height * echelle);
    const toile = document.createElement('canvas');
    toile.width = l;
    toile.height = h;
    const ctx = toile.getContext('2d');
    if (!ctx) return f;
    ctx.drawImage(image, 0, 0, l, h);
    const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob || blob.size >= f.size) return f;
    const nom = f.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg';
    return new File([blob], nom, { type: 'image/jpeg', lastModified: f.lastModified });
  } catch {
    return f;
  }
}

const MESSAGES_ENVOI: Record<string, string> = {
  extension_refusee: 'Format refusé pour cette rubrique.',
  fichier_trop_gros: 'Fichier trop gros.',
  taille_invalide: 'Fichier vide.',
  nom_manquant: 'Fichier sans nom.',
  categorie_inconnue:
    'Rubrique inconnue du script : son dossier n’existe plus dans follhome/medias, ou le script n’est pas à jour (recopiez Code.gs et Noyau.gs puis redéployez).',
  televersement_inconnu: 'Envoi interrompu trop longtemps : recommencez.',
  televersement_echoue: 'Google Drive a refusé l’envoi.',
  action_inconnue: 'Le script n’est pas à jour (version 1.10.0 nécessaire).',
  tache_inconnue: 'Cette tâche n’existe plus dans le classeur des travaux.',
  classeur_non_configure: 'Le classeur des travaux de cette maison n’est pas branché dans le script.',
};

/** Message lisible pour un code de refus (contrôle fait avant l'envoi). */
export function messageCode(code: string): string {
  return MESSAGES_ENVOI[code] ?? code;
}

export function messageEnvoi(e: unknown): string {
  if (e instanceof ErreurScript) return MESSAGES_ENVOI[e.code] ?? e.message;
  return e instanceof Error ? e.message : 'Envoi impossible.';
}

async function avecReprises<T>(f: () => Promise<T>, essais = 3): Promise<T> {
  let derniere: unknown;
  for (let i = 0; i < essais; i++) {
    try {
      return await f();
    } catch (e) {
      derniere = e;
      // Seules les coupures réseau valent un nouvel essai.
      if (!(e instanceof ErreurScript && e.code === 'reseau')) throw e;
      await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
    }
  }
  throw derniere;
}

/** Reprise d'un envoi interrompu (session Drive encore ouverte : 6 h au plus). */
export interface SuiviTeleversement {
  reprise?: { televersement: string; position: number } | undefined;
  surPosition?: (televersement: string, position: number) => void;
}

/** Définition d'une rubrique d'après la dernière liste lue (gardée sur l'appareil). */
function definitionGardee(categorieId: IdCategorie, r: Reglages): CategorieMedia | undefined {
  const c = listeGardee(sourceMedias(r))?.liste.categories.find((x) => x.id === categorieId);
  return c ? definitionRecue(c) : undefined;
}

/** Envoie un fichier dans une rubrique. `progres` reçoit une fraction 0..1. */
export async function televerser(
  categorieId: IdCategorie,
  fichier: File,
  progres: (part: number) => void = () => {},
  r: Reglages = lireReglages(),
  suivi: SuiviTeleversement = {},
): Promise<Media> {
  const v = validerFichier(
    categorieId,
    fichier.name,
    fichier.size,
    fichier.type,
    definitionGardee(categorieId, r),
  );
  if (!v.ok) throw new ErreurScript(v.erreur, MESSAGES_ENVOI[v.erreur] ?? v.erreur);

  if (estModeDemo(r)) {
    const liste = await mediasDemo();
    const contenu = fichier.slice(0, fichier.size, v.mime);
    const m: MediaDemo = {
      id: `demo-ajout-${Date.now()}-${liste.length}`,
      nom: v.nom,
      mime: v.mime,
      taille: fichier.size,
      modifieLe: new Date().toISOString(),
      categorie: categorieId,
      blob: () => contenu,
    };
    liste.push(m);
    progres(1);
    return versMedia(m);
  }

  let televersement = suivi.reprise?.televersement;
  let position = suivi.reprise?.position ?? 0;
  if (!televersement) {
    const debut = await appelerPost<{ ok: true; televersement: string }>(r.urlScript, {
      action: 'televerserDebut',
      jeton: r.jeton,
      categorie: categorieId,
      nom: v.nom,
      mime: v.mime,
      taille: fichier.size,
    });
    televersement = debut.televersement;
    position = 0;
    suivi.surPosition?.(televersement, 0);
  }
  progres(position / fichier.size);
  for (;;) {
    const fin = Math.min(fichier.size, position + TAILLE_MORCEAU);
    const donnees = await versBase64(fichier.slice(position, fin));
    const rep = await avecReprises(() =>
      appelerPost<{ ok: true; recu?: number; termine?: boolean; media?: Media }>(r.urlScript, {
        action: 'televerserMorceau',
        jeton: r.jeton,
        televersement,
        debut: position,
        donnees,
      }),
    );
    if (rep.termine && rep.media) {
      progres(1);
      return rep.media;
    }
    // Drive indique jusqu'où il a reçu : on repart de là.
    position = typeof rep.recu === 'number' && rep.recu > position ? rep.recu : fin;
    progres(position / fichier.size);
    suivi.surPosition?.(televersement, position);
    if (position >= fichier.size)
      throw new ErreurScript('televersement_echoue', MESSAGES_ENVOI.televersement_echoue!);
  }
}

/** Met un média à la corbeille de Drive (récupérable 30 jours). */
export async function mettreALaCorbeille(m: Media, r: Reglages = lireReglages()): Promise<void> {
  if (estModeDemo(r)) {
    demo = (await mediasDemo()).filter((x) => x.id !== m.id);
    return;
  }
  await appelerPost(r.urlScript, { action: 'corbeille', jeton: r.jeton, id: m.id });
}

/** Relire la liste après un envoi ou une suppression. */
export function useRafraichirMedias() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['medias'] });
}
