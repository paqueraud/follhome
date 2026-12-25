// File d'envoi des médias, gardée sur l'appareil (IndexedDB) : une photo, une vidéo, un mémo
// vocal ou une mise à la corbeille faits sans réseau attendent ici, et partent dès que le
// réseau revient (au démarrage, au retour du réseau, au retour dans l'application, et toutes
// les 30 s). Un envoi interrompu reprend où il s'était arrêté tant que la session Drive vit.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { definitionCategorie, type IdCategorie, type Media } from '../noyau/medias.ts';
import { ErreurScript } from './client.ts';
import { garderEnCache, mettreALaCorbeille, messageEnvoi, televerser } from './medias.ts';
import { estModeDemo, lireReglages } from './reglages.ts';
import * as stockage from './stockage.ts';

interface Commun {
  id: string;
  categorie: IdCategorie;
  creeLe: string;
  /** Refus définitif du script : l'envoi attend une décision (réessayer ou abandonner). */
  erreur?: string;
}

export interface EnvoiFichier extends Commun {
  sorte: 'fichier';
  nom: string;
  mime: string;
  taille: number;
  reprise?: { televersement: string; position: number };
}

export interface EnvoiCorbeille extends Commun {
  sorte: 'corbeille';
  media: Media;
}

export type EnvoiMedia = EnvoiFichier | EnvoiCorbeille;

interface Etat {
  envois: EnvoiMedia[];
  charge: boolean;
  /** Envoi en cours et sa progression (0..1). */
  enCours: string | null;
  part: number;
}

let etat: Etat = { envois: [], charge: false, enCours: null, part: 0 };
const abonnes = new Set<() => void>();
let surTermine: (() => void) | null = null;

function changer(m: Partial<Etat>) {
  etat = { ...etat, ...m };
  abonnes.forEach((f) => f());
}

const PREFIXE_LOCAL = 'local:';

/** Média pas encore envoyé (son contenu est sur l'appareil). */
export function estLocal(m: Pick<Media, 'id'>): boolean {
  return m.id.startsWith(PREFIXE_LOCAL);
}

export function versMediaLocal(e: EnvoiFichier): Media {
  return { id: PREFIXE_LOCAL + e.id, nom: e.nom, mime: e.mime, taille: e.taille, modifieLe: e.creeLe };
}

/** Média local → identifiant Drive une fois envoyé (pour suivre une fiche ouverte). */
const remplacants = new Map<string, string>();
export function remplacantDe(idMedia: string): string | undefined {
  return remplacants.get(idMedia);
}

export async function contenuEnvoi(idMedia: string): Promise<Blob | null> {
  const id = idMedia.startsWith(PREFIXE_LOCAL) ? idMedia.slice(PREFIXE_LOCAL.length) : idMedia;
  return (await stockage.lire<Blob>('contenus', id)) ?? null;
}

let chargement: Promise<void> | null = null;
function charger(): Promise<void> {
  chargement ??= stockage
    .toutLire<EnvoiMedia>('envois')
    .then((liste) => {
      liste.sort((a, b) => a.creeLe.localeCompare(b.creeLe));
      changer({ envois: liste, charge: true });
    })
    .catch(() => changer({ charge: true }));
  return chargement;
}

async function enregistrer(e: EnvoiMedia): Promise<void> {
  await stockage.ecrire('envois', e.id, e);
  changer({ envois: [...etat.envois.filter((x) => x.id !== e.id), e] });
}

async function retirer(id: string): Promise<void> {
  await stockage.supprimer('envois', id);
  await stockage.supprimer('contenus', id);
  changer({ envois: etat.envois.filter((x) => x.id !== id) });
}

function nouvelId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Met un fichier en file d'envoi (il est d'abord rangé sur l'appareil). */
export async function ajouterEnvoi(cat: IdCategorie, fichier: File): Promise<EnvoiFichier> {
  await charger();
  const e: EnvoiFichier = {
    id: nouvelId(),
    sorte: 'fichier',
    categorie: cat,
    nom: fichier.name,
    mime: fichier.type,
    taille: fichier.size,
    creeLe: new Date().toISOString(),
  };
  try {
    await stockage.ecrire('contenus', e.id, fichier);
  } catch {
    throw new Error('Plus de place sur l’appareil pour garder ce fichier.');
  }
  await enregistrer(e);
  void traiterEnvois();
  return e;
}

/** Met un média à la corbeille, tout de suite ou au retour du réseau. Un média pas encore envoyé est simplement oublié. */
export async function demanderCorbeille(cat: IdCategorie, m: Media): Promise<void> {
  await charger();
  if (estLocal(m)) {
    await retirer(m.id.slice(PREFIXE_LOCAL.length));
    return;
  }
  await enregistrer({
    id: nouvelId(),
    sorte: 'corbeille',
    categorie: cat,
    media: m,
    creeLe: new Date().toISOString(),
  });
  void traiterEnvois();
}

export async function reessayer(id: string): Promise<void> {
  const e = etat.envois.find((x) => x.id === id);
  if (!e) return;
  const { erreur: _ignore, ...reste } = e;
  void _ignore;
  await enregistrer(reste as EnvoiMedia);
  void traiterEnvois();
}

export async function abandonner(id: string): Promise<void> {
  await retirer(id);
}

function horsLigne(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

let traitement: Promise<void> | null = null;

/** Envoie ce qui attend, un fichier après l'autre. */
export function traiterEnvois(): Promise<void> {
  traitement ??= (async () => {
    await charger();
    let fait = false;
    try {
      for (;;) {
        const r = lireReglages();
        if (!estModeDemo(r) && (!r.urlScript || !r.jeton)) return;
        if (horsLigne()) return;
        const e = etat.envois.find((x) => !x.erreur);
        if (!e) return;
        changer({ enCours: e.id, part: 0 });
        try {
          if (e.sorte === 'fichier') remplacants.set(PREFIXE_LOCAL + e.id, (await envoyerFichier(e)).id);
          else await mettreALaCorbeille(e.media, r);
          await retirer(e.id);
          fait = true;
        } catch (x) {
          if (x instanceof ErreurScript && x.code === 'reseau') return; // on réessaiera plus tard
          if (e.sorte === 'corbeille' && x instanceof ErreurScript && x.code === 'fichier_introuvable') {
            await retirer(e.id); // déjà parti
            continue;
          }
          if (e.sorte === 'fichier' && e.reprise) {
            // Session Drive expirée ou désaccord sur la position : on repart du début.
            const { reprise: _r, ...sans } = e;
            void _r;
            await enregistrer(sans);
            continue;
          }
          await enregistrer({ ...e, erreur: messageEnvoi(x) });
        }
      }
    } finally {
      changer({ enCours: null, part: 0 });
      traitement = null;
      if (fait) surTermine?.();
    }
  })();
  return traitement;
}

async function envoyerFichier(e: EnvoiFichier): Promise<Media> {
  const blob = await stockage.lire<Blob>('contenus', e.id);
  if (!blob) throw new Error('Fichier perdu sur l’appareil : il faut le reprendre.');
  const fichier = new File([blob], e.nom, { type: e.mime || blob.type });
  let derniere = 0;
  const media = await televerser(e.categorie, fichier, (part) => changer({ part }), lireReglages(), {
    reprise: e.reprise,
    surPosition: (televersement, position) => {
      // Mémorisé au plus toutes les 4 Mo : assez pour reprendre sans tout renvoyer.
      if (position === 0 || position - derniere >= 4 * 1024 * 1024) {
        derniere = position;
        void enregistrer({ ...e, reprise: { televersement, position } });
      }
    },
  });
  await garderEnCache(media, fichier);
  return media;
}

// ---------------------------------------------------------------------------
// Pour l'interface

export interface VueEnvois {
  envois: EnvoiMedia[];
  attente: number;
  enCours: string | null;
  part: number;
}

function vue(): Etat {
  return etat;
}

export function useEnvois(): Etat {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    vue,
    vue,
  );
}

/**
 * À monter une fois (disposition générale) : charge la file, relance l'envoi au démarrage,
 * au retour du réseau, au retour dans l'application et toutes les 30 s ; relit la liste des
 * médias quand un envoi aboutit.
 */
export function useEnvoisMedias(): VueEnvois {
  const client = useQueryClient();
  const e = useEnvois();
  useEffect(() => {
    surTermine = () => void client.invalidateQueries({ queryKey: ['medias'] });
    void traiterEnvois();
    const relancer = () => void traiterEnvois();
    const surVisibilite = () => {
      if (document.visibilityState === 'visible') relancer();
    };
    window.addEventListener('online', relancer);
    document.addEventListener('visibilitychange', surVisibilite);
    const minuterie = setInterval(() => {
      if (etat.envois.some((x) => !x.erreur)) relancer();
    }, 30_000);
    return () => {
      window.removeEventListener('online', relancer);
      document.removeEventListener('visibilitychange', surVisibilite);
      clearInterval(minuterie);
    };
  }, [client]);
  return { envois: e.envois, attente: e.envois.length, enCours: e.enCours, part: e.part };
}

/** Envois en attente d'une rubrique : fichiers à montrer, médias à masquer (corbeille demandée). */
export function enAttentePour(envois: EnvoiMedia[], cat: IdCategorie) {
  return {
    fichiers: envois.filter((e): e is EnvoiFichier => e.sorte === 'fichier' && e.categorie === cat),
    masques: new Set(
      envois.filter((e): e is EnvoiCorbeille => e.sorte === 'corbeille').map((e) => e.media.id),
    ),
  };
}

/** Nom affiché d'une rubrique, même inconnue (dossier renommé ou supprimé depuis l'envoi). */
export function nomRubrique(id: IdCategorie): string {
  return definitionCategorie(id)?.nom ?? String(id);
}

/** Pour les tests. */
export async function reinitialiserEnvois(): Promise<void> {
  await traitement?.catch(() => {});
  stockage.viderMemoire();
  chargement = null;
  traitement = null;
  etat = { envois: [], charge: false, enCours: null, part: 0 };
}
