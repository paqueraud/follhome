// Petit accès à IndexedDB (base « follhome ») pour garder des fichiers sur l'appareil :
// photos, vidéos et mémos en attente d'envoi. Sans IndexedDB (tests, navigation privée
// très restreinte), repli en mémoire : le temps de la page seulement.

const NOM_BASE = 'follhome';
const VERSION = 1;
export type Magasin = 'envois' | 'contenus';

let base: Promise<IDBDatabase> | null = null;
const memoire: Record<Magasin, Map<string, unknown>> = { envois: new Map(), contenus: new Map() };

function disponible(): boolean {
  return typeof indexedDB !== 'undefined';
}

function ouvrir(): Promise<IDBDatabase> {
  base ??= new Promise((ok, ko) => {
    const req = indexedDB.open(NOM_BASE, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('envois')) db.createObjectStore('envois');
      if (!db.objectStoreNames.contains('contenus')) db.createObjectStore('contenus');
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => {
      base = null;
      ko(req.error ?? new Error('Stockage de l’appareil indisponible.'));
    };
  });
  return base;
}

function attendre<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((ok, ko) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error ?? new Error('Stockage de l’appareil indisponible.'));
  });
}

async function magasin(nom: Magasin, mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return (await ouvrir()).transaction(nom, mode).objectStore(nom);
}

export async function lire<T>(nom: Magasin, cle: string): Promise<T | undefined> {
  if (!disponible()) return memoire[nom].get(cle) as T | undefined;
  return (await attendre((await magasin(nom, 'readonly')).get(cle))) as T | undefined;
}

export async function ecrire(nom: Magasin, cle: string, valeur: unknown): Promise<void> {
  if (!disponible()) {
    memoire[nom].set(cle, valeur);
    return;
  }
  await attendre((await magasin(nom, 'readwrite')).put(valeur, cle));
}

export async function supprimer(nom: Magasin, cle: string): Promise<void> {
  if (!disponible()) {
    memoire[nom].delete(cle);
    return;
  }
  await attendre((await magasin(nom, 'readwrite')).delete(cle));
}

export async function toutLire<T>(nom: Magasin): Promise<T[]> {
  if (!disponible()) return [...memoire[nom].values()] as T[];
  return (await attendre((await magasin(nom, 'readonly')).getAll())) as T[];
}

/** Pour les tests. */
export function viderMemoire(): void {
  memoire.envois.clear();
  memoire.contenus.clear();
}
