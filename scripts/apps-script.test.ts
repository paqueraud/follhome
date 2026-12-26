// Teste apps-script/Code.gs + Noyau.gs en Node, avec de faux services Google.
// Les classeurs simulés viennent du jeu de démonstration (dates converties en objets Date,
// comme le renvoie getValues()).
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { creerReponseDemo } from '../fixtures/demo.ts';
import type { Cellule, Grille } from '../src/noyau/cellules.ts';

const JETON = 'jeton-de-test-0123456789-abcdefghij';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function versValeursSheets(g: Grille): unknown[][] {
  const largeur = Math.max(1, ...g.map((l) => l.length));
  return g.map((l) =>
    Array.from({ length: largeur }, (_, k) => {
      const c: Cellule | undefined = l[k];
      if (c === null || c === undefined) return '';
      if (typeof c === 'string' && ISO.test(c)) {
        const [a, m, j] = c.split('-').map(Number) as [number, number, number];
        return new Date(a, m - 1, j); // minuit local, comme Sheets
      }
      return c;
    }),
  );
}

/** Cellules contenant une formule, par onglet : « ligne:colonne » (base 1). */
type Formules = Record<string, Set<string>>;

/** Formats de nombre simulés : « onglet!ligne:colonne » → format. */
const formats: Record<string, string> = { 'Synthèse!24:2': '0.00%', 'Synthèse!26:2': '0.000%' };

function fauxClasseur(onglets: Record<string, Grille>, formules: Formules = {}, titre = 'Classeur') {
  const valeurs: Record<string, unknown[][]> = Object.fromEntries(
    Object.entries(onglets).map(([nom, g]) => [nom, versValeursSheets(g)]),
  );
  // Formules par cellule, décalées avec les insertions de lignes comme dans Sheets.
  const f: Record<string, string[][]> = Object.fromEntries(
    Object.keys(valeurs).map((nom) => [
      nom,
      valeurs[nom]!.map((l, i) =>
        l.map((_, k) => (formules[nom]?.has(`${i + 1}:${k + 1}`) ? '=FORMULE()' : '')),
      ),
    ]),
  );
  const largeurDe = (nom: string) => Math.max(1, ...valeurs[nom]!.map((l) => l.length));
  const caseDe = (nom: string, r: number, c: number) => {
    while (valeurs[nom]!.length < r) valeurs[nom]!.push([]);
    while (f[nom]!.length < r) f[nom]!.push([]);
    const v = valeurs[nom]![r - 1]!;
    const fl = f[nom]![r - 1]!;
    while (v.length < c) v.push('');
    while (fl.length < c) fl.push('');
    return { v, fl };
  };
  const inserer = (nom: string, indice: number) => {
    valeurs[nom]!.splice(
      indice,
      0,
      Array.from({ length: largeurDe(nom) }, () => ''),
    );
    f[nom]!.splice(
      indice,
      0,
      Array.from({ length: largeurDe(nom) }, () => ''),
    );
  };
  const feuilles = Object.keys(valeurs).map((nom) => ({
    getName: () => nom,
    getDataRange: () => ({
      getValues: () => valeurs[nom]!.map((l) => [...l]),
      getFormulas: () => f[nom]!.map((l) => [...l]),
      getNumberFormats: () =>
        valeurs[nom]!.map((l, i) => l.map((_, k) => formats[`${nom}!${i + 1}:${k + 1}`] ?? 'General')),
      getDataValidations: () => valeurs[nom]!.map((l) => l.map(() => null)),
    }),
    getLastColumn: () => largeurDe(nom),
    insertRowAfter: (r: number) => inserer(nom, r),
    insertRowBefore: (r: number) => inserer(nom, r - 1),
    deleteRow: (r: number) => {
      valeurs[nom]!.splice(r - 1, 1);
      f[nom]!.splice(r - 1, 1);
    },
    getRange: (r: number, c: number, nl = 1, nc = 1) => ({
      r,
      c,
      getFormula: () => f[nom]![r - 1]?.[c - 1] ?? '',
      getValue: () => valeurs[nom]![r - 1]?.[c - 1] ?? '',
      setValue: (v: unknown) => {
        const x = caseDe(nom, r, c);
        x.v[c - 1] = v;
        x.fl[c - 1] = '';
      },
      setFormula: (formule: string) => {
        const x = caseDe(nom, r, c);
        x.fl[c - 1] = formule;
        x.v[c - 1] = 'FORMULE';
      },
      copyTo: (dest: { r: number; c: number }) => {
        for (let i = 0; i < nl; i++) {
          for (let k = 0; k < nc; k++) {
            const src = caseDe(nom, r + i, c + k);
            const d = caseDe(nom, dest.r + i, dest.c + k);
            d.v[dest.c + k - 1] = src.v[c + k - 1];
            d.fl[dest.c + k - 1] = src.fl[c + k - 1]!;
          }
        }
      },
    }),
  }));
  return {
    getName: () => titre,
    getSpreadsheetTimeZone: () => 'Europe/Paris',
    getSheets: () => feuilles,
    valeurs,
    formules: f,
  };
}

// ---------------------------------------------------------------------------
// Faux Google Drive : DriveApp et API REST v3 (par UrlFetchApp), sur un même stockage.
// ---------------------------------------------------------------------------

const OAUTH = 'ya29.jeton-oauth-secret-de-test';
const SESSION =
  'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=SESSION-SECRETE-';
const DOSSIER = 'application/vnd.google-apps.folder';

interface ElementDrive {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
  modifiedTime: string;
  dossier: boolean;
  contenu: Uint8Array;
  vignette: boolean;
  largeur?: number;
  hauteur?: number;
  /** Durée d'une vidéo (ms) : rend videoMediaMetadata. */
  duree?: number;
}

type Entetes = Record<string, string>;
interface OptionsFetch {
  method?: string;
  headers?: Entetes;
  payload?: string | number[];
  contentType?: string;
  muteHttpExceptions?: boolean;
  followRedirects?: boolean;
}

/** Octets signés, comme les tableaux d'octets Java renvoyés par Apps Script. */
const signes = (o: Uint8Array) => Array.from(o, (b) => (b > 127 ? b - 256 : b));
const nonSignes = (o: ArrayLike<number>) => Uint8Array.from(Array.from(o, (b) => b & 255));

/** Contenu déterministe de `taille` octets. */
function contenu(taille: number, graine = 7): Uint8Array {
  const o = new Uint8Array(taille);
  for (let i = 0; i < taille; i++) o[i] = (i * 31 + graine) & 255;
  return o;
}

function fauxDrive() {
  const elements = new Map<string, ElementDrive>();
  let compteur = 0;
  let creations = 0;
  const appels: { url: string; options: OptionsFetch }[] = [];
  const sessions = new Map<
    string,
    {
      meta: { name: string; parents: string[]; mimeType: string };
      taille: number;
      recu: Uint8Array[];
      n: number;
    }
  >();

  const ajouter = (e: Partial<ElementDrive> & { name: string; parents: string[] }) => {
    const id = e.id ?? `drv${String(++compteur).padStart(10, '0')}`;
    elements.set(id, {
      mimeType: 'application/octet-stream',
      trashed: false,
      modifiedTime: '2027-01-10T09:00:00.000Z',
      dossier: false,
      contenu: new Uint8Array(0),
      vignette: false,
      ...e,
      id,
    });
    return id;
  };
  const racine = ajouter({ name: 'Mon Drive', parents: [], dossier: true, mimeType: DOSSIER });
  const dossierClasseurs = ajouter({ name: 'Maison', parents: [racine], dossier: true, mimeType: DOSSIER });
  ajouter({
    id: 'id-principal',
    name: 'Classeur principal',
    parents: [dossierClasseurs],
    mimeType: 'application/vnd.google-apps.spreadsheet',
  });

  const iterateur = <T>(liste: T[]) => {
    let i = 0;
    return { hasNext: () => i < liste.length, next: () => liste[i++]! };
  };
  const enfants = (id: string) => [...elements.values()].filter((x) => x.parents.includes(id));
  const dossier = (id: string): unknown => {
    const e = elements.get(id)!;
    return {
      getId: () => id,
      getName: () => e.name,
      setName: (nom: string) => {
        e.name = nom;
      },
      moveTo: (dest: { getId: () => string }) => {
        e.parents = [dest.getId()];
      },
      isTrashed: () => e.trashed,
      getFoldersByName: (nom: string) =>
        iterateur(
          enfants(id)
            .filter((x) => x.dossier && x.name === nom)
            .map((x) => dossier(x.id)),
        ),
      createFolder: (nom: string) => {
        creations++;
        return dossier(ajouter({ name: nom, parents: [id], dossier: true, mimeType: DOSSIER }));
      },
      getFilesByName: (nom: string) =>
        iterateur(
          enfants(id)
            .filter((x) => !x.dossier && x.name === nom)
            .map((x) => fichierTexte(x.id)),
        ),
      createFile: (nom: string, texte: string, mime: string) =>
        fichierTexte(
          ajouter({ name: nom, parents: [id], mimeType: mime, contenu: new TextEncoder().encode(texte) }),
        ),
    };
  };
  const fichierTexte = (id: string) => {
    const e = elements.get(id)!;
    return {
      getId: () => id,
      isTrashed: () => e.trashed,
      getBlob: () => ({ getDataAsString: () => new TextDecoder().decode(e.contenu) }),
      setContent: (texte: string) => {
        e.contenu = new TextEncoder().encode(texte);
      },
    };
  };
  const DriveApp = {
    getFileById: (id: string) => {
      const e = elements.get(id);
      if (!e) throw new Error('Fichier introuvable');
      return { getId: () => id, getParents: () => iterateur(e.parents.map(dossier)) };
    },
    getFolderById: (id: string) => {
      const e = elements.get(id);
      if (!e || !e.dossier) throw new Error('Dossier introuvable');
      return dossier(id);
    },
    getRootFolder: () => dossier(racine),
  };

  const reponse = (code: number, corps: string | Uint8Array = '', entetes: Entetes = {}) => {
    const octets = typeof corps === 'string' ? new TextEncoder().encode(corps) : corps;
    return {
      getResponseCode: () => code,
      getContentText: () => new TextDecoder().decode(octets),
      getContent: () => signes(octets),
      getHeaders: () => entetes,
      getBlob: () => ({
        getBytes: () => signes(octets),
        getContentType: () => entetes['Content-Type'] ?? 'application/octet-stream',
      }),
    };
  };
  const meta = (e: ElementDrive) => ({
    id: e.id,
    name: e.name,
    mimeType: e.mimeType,
    ...(e.dossier ? {} : { size: String(e.contenu.length) }),
    modifiedTime: e.modifiedTime,
    parents: e.parents,
    trashed: e.trashed,
    ...(e.largeur && !e.duree ? { imageMediaMetadata: { width: e.largeur, height: e.hauteur } } : {}),
    ...(e.duree
      ? { videoMediaMetadata: { width: e.largeur, height: e.hauteur, durationMillis: String(e.duree) } }
      : {}),
    ...(e.vignette
      ? { thumbnailLink: `https://lh3.googleusercontent.com/drive-storage/vignette-${e.id}=s220` }
      : {}),
  });

  const UrlFetchApp = {
    fetch: (url: string, options: OptionsFetch = {}) => {
      appels.push({ url, options });
      const methode = (options.method ?? 'get').toLowerCase();
      const u = new URL(url);
      const h = options.headers ?? {};
      if (!options.muteHttpExceptions) throw new Error('muteHttpExceptions attendu');
      if (h.Authorization !== `Bearer ${OAUTH}`) return reponse(401);

      if (u.hostname === 'lh3.googleusercontent.com') {
        const m = /vignette-(.+)=s(\d+)$/.exec(u.pathname);
        if (!m || m[2] !== '480') return reponse(404);
        return reponse(200, Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 250]), {
          'Content-Type': 'image/jpeg',
        });
      }

      // Session de téléversement « resumable ».
      if (url.startsWith(SESSION) && methode === 'put') {
        const s = sessions.get(url);
        if (!s) return reponse(404);
        if (options.followRedirects !== false) throw new Error('le 308 ne doit pas être suivi');
        const plage = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(h['Content-Range'] ?? '');
        const octets = nonSignes(options.payload as number[]);
        if (!plage || Number(plage[1]) !== s.n || Number(plage[3]) !== s.taille) return reponse(400);
        if (Number(plage[2]) - Number(plage[1]) + 1 !== octets.length) return reponse(400);
        s.recu.push(octets);
        s.n += octets.length;
        if (s.n < s.taille) return reponse(308, '', { Range: `bytes=0-${s.n - 1}` });
        sessions.delete(url);
        const id = ajouter({
          ...s.meta,
          contenu: Uint8Array.from(Buffer.concat(s.recu)),
          modifiedTime: '2027-01-12T10:00:00.000Z',
        });
        return reponse(200, JSON.stringify(meta(elements.get(id)!)));
      }
      if (u.pathname === '/upload/drive/v3/files' && methode === 'post') {
        if (u.searchParams.get('uploadType') !== 'resumable') return reponse(400);
        const corps = JSON.parse(options.payload as string);
        const taille = Number(h['X-Upload-Content-Length']);
        if (h['X-Upload-Content-Type'] !== corps.mimeType || !(taille > 0)) return reponse(400);
        const adresse = SESSION + String(sessions.size + 1);
        sessions.set(adresse, { meta: corps, taille, recu: [], n: 0 });
        return reponse(200, '', { Location: adresse });
      }

      if (u.hostname !== 'www.googleapis.com') return reponse(400);
      if (u.pathname === '/drive/v3/files' && methode === 'get') {
        const q = u.searchParams.get('q') ?? '';
        const parent = /^'([^']+)' in parents and trashed=false$/.exec(q)?.[1];
        if (!parent || !u.searchParams.get('fields')?.includes('nextPageToken')) return reponse(400);
        const tous = enfants(parent)
          .filter((e) => !e.trashed)
          .sort((a, b) => a.name.localeCompare(b.name));
        // Pages de 2 pour exercer nextPageToken.
        const debut = Number(u.searchParams.get('pageToken') ?? 0);
        const page = tous.slice(debut, debut + 2);
        return reponse(
          200,
          JSON.stringify({
            files: page.map(meta),
            ...(debut + 2 < tous.length ? { nextPageToken: String(debut + 2) } : {}),
          }),
        );
      }
      const m = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
      if (m) {
        const e = elements.get(m[1]!);
        if (!e) return reponse(404, '{"error":{"code":404}}');
        if (methode === 'patch') {
          Object.assign(e, JSON.parse(options.payload as string));
          return reponse(200, JSON.stringify({ id: e.id, trashed: e.trashed }));
        }
        if (u.searchParams.get('alt') === 'media') {
          const plage = /^bytes=(\d+)-(\d+)$/.exec(h.Range ?? '');
          if (!plage) return reponse(200, e.contenu);
          return reponse(206, e.contenu.subarray(Number(plage[1]), Number(plage[2]) + 1));
        }
        return reponse(200, JSON.stringify(meta(e)));
      }
      return reponse(400);
    },
  };

  return {
    DriveApp,
    UrlFetchApp,
    ScriptApp: { getOAuthToken: () => OAUTH },
    elements,
    appels,
    ajouter,
    dossierClasseurs,
    creations: () => creations,
  };
}

function charger(proprietes: Record<string, string>, formulesEnPlus: Record<string, string[]> = {}) {
  // Le jeu brut contient « Charges » et les revenus : c'est au script de les filtrer.
  const demo = creerReponseDemo('2027-01-13', { revenus: true });
  // Formules réalistes : dates des jalons, « Date cible » de « À faire », statut de « Planification ».
  const formules: Formules = {
    Jalons: new Set(Array.from({ length: 17 }, (_, i) => `${17 + i}:2`)),
    'À faire': new Set(Array.from({ length: 18 }, (_, i) => `${4 + i}:5`)),
    Planification: new Set(Array.from({ length: 18 }, (_, i) => `${3 + i}:5`)),
  };
  for (const [onglet, cellules] of Object.entries(formulesEnPlus)) {
    formules[onglet] = new Set([...(formules[onglet] ?? []), ...cellules]);
  }
  const classeurs: Record<string, ReturnType<typeof fauxClasseur>> = {
    'id-principal': fauxClasseur({ ...demo.principal, Frise: [['ignorée']] }, formules),
    'id-travaux': fauxClasseur(demo.travaux, {}, 'Maison des Tilleuls – suivi des travaux'),
    'id-travaux-vente': fauxClasseur(
      {
        ...demo.travauxVente!,
        // « Synthèse » réaliste : tableau des postes (le jeu de démonstration n'en a qu'un titre).
        Synthèse: [
          ['Sous-total TTC', 3000],
          [],
          ['Lot', 'Total TTC', 'Fournitures HT'],
          ['01 Rafraîchissement avant visites', 1000, 400],
          ['02 Jardin', 1000, 400],
          ['03 Petites réparations', 1000, 400],
        ],
      },
      // Formules : total de chaque tâche (colonne E de « Détail »), totaux des postes de « Synthèse ».
      {
        Détail: new Set(Array.from({ length: 7 }, (_, i) => `${2 + i}:5`)),
        Synthèse: new Set(['4:2', '5:2', '6:2']),
      },
      'Maison des Saules – suivi des travaux',
    ),
  };
  let verrouille = false;
  const props = { ...proprietes };
  const cache = new Map<string, string>();
  const drive = fauxDrive();
  const journal: string[] = [];
  const textes: string[] = [];
  const pad = (n: number) => String(n).padStart(2, '0');
  const contexte = {
    console,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => (k in props ? props[k] : null),
        setProperty: (k: string, v: string) => {
          props[k] = v;
        },
      }),
    },
    SpreadsheetApp: {
      openById: (id: string) => {
        const c = classeurs[id];
        if (!c) throw new Error('Classeur introuvable');
        return c;
      },
      getActiveSpreadsheet: () => null,
      flush: () => {},
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => !verrouille,
        releaseLock: () => {},
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => cache.get(k) ?? null,
        getAll: (ks: string[]) =>
          Object.fromEntries(ks.filter((k) => cache.has(k)).map((k) => [k, cache.get(k)])),
        putAll: (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => cache.set(k, v)),
        put: (k: string, v: string) => {
          if (v.length > 100000) throw new Error('Valeur trop grande');
          cache.set(k, v);
        },
        remove: (k: string) => cache.delete(k),
      }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (texte: string) => ({ setMimeType: () => ({ texte }) }),
    },
    Utilities: {
      formatDate: (d: Date, _fuseau: string, motif: string) => {
        if (motif === 'HH:mm') return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        const jour = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        return motif === 'yyyy-MM-dd' ? jour : `${jour}T${pad(d.getHours())}:${pad(d.getMinutes())}:00+01:00`;
      },
      base64Encode: (o: ArrayLike<number>) => Buffer.from(nonSignes(o)).toString('base64'),
      base64Decode: (t: string) => signes(Uint8Array.from(Buffer.from(t, 'base64'))),
      getUuid: () => randomUUID(),
    },
    Logger: { log: (m: unknown) => journal.push(String(m)) },
    DriveApp: drive.DriveApp,
    UrlFetchApp: drive.UrlFetchApp,
    ScriptApp: drive.ScriptApp,
  };
  vm.createContext(contexte);
  vm.runInContext(readFileSync('apps-script/Noyau.gs', 'utf8'), contexte);
  vm.runInContext(readFileSync('apps-script/Code.gs', 'utf8'), contexte);
  const appeler = (fn: 'doGet' | 'doPost', arg: unknown) => {
    const sortie = (contexte as unknown as Record<string, (a: unknown) => { texte: string }>)[fn]!(arg);
    textes.push(sortie.texte);
    return JSON.parse(sortie.texte);
  };
  return {
    get: (parametres: Record<string, string>) => appeler('doGet', { parameter: parametres }),
    post: (corps: unknown) => appeler('doPost', { postData: { contents: JSON.stringify(corps) } }),
    props,
    cache,
    classeurs,
    drive,
    journal,
    textes,
    lancer: (fn: string) => (contexte as unknown as Record<string, () => unknown>)[fn]!(),
    verrouiller: () => {
      verrouille = true;
    },
  };
}

const PROPS = { JETON, ID_PRINCIPAL: 'id-principal', ID_TRAVAUX: 'id-travaux' };

describe('script Apps Script', () => {
  let s: ReturnType<typeof charger>;
  beforeEach(() => {
    s = charger(PROPS);
  });

  describe('refus', () => {
    it('sans jeton', () => {
      expect(s.get({ action: 'lire' })).toEqual({ ok: false, erreur: 'jeton_invalide' });
    });
    it('avec un mauvais jeton', () => {
      expect(s.get({ action: 'lire', jeton: JETON + 'x' }).erreur).toBe('jeton_invalide');
      expect(s.get({ action: 'diagnostic', jeton: JETON.slice(0, -1) + 'Z' }).erreur).toBe('jeton_invalide');
    });
    it('si le jeton n’est pas configuré, ou trop court', () => {
      expect(charger({ ...PROPS, JETON: '' }).get({ action: 'lire', jeton: '' }).erreur).toBe(
        'jeton_non_configure',
      );
      expect(charger({ ...PROPS, JETON: 'court' }).get({ action: 'lire', jeton: 'court' }).erreur).toBe(
        'jeton_non_configure',
      );
    });
    it('une action inconnue', () => {
      expect(s.get({ action: 'supprimer', jeton: JETON }).erreur).toBe('action_inconnue');
    });
    it('un POST sans jeton', () => {
      expect(s.post({ action: 'ecrire' }).erreur).toBe('jeton_invalide');
    });
  });

  describe('lecture', () => {
    it('renvoie les onglets, dates au format ISO, sans « Frise » ni « Charges »', () => {
      const r = s.get({ action: 'lire', jeton: JETON });
      expect(r.ok).toBe(true);
      expect(r.revenus).toBe(false);
      expect(Object.keys(r.principal)).toContain('Jalons');
      expect(Object.keys(r.principal)).not.toContain('Frise');
      expect(Object.keys(r.principal)).not.toContain('Charges');
      expect(Object.keys(r.travaux)).toContain('Détail');
      const jalons: Grille = r.principal.Jalons;
      expect(jalons.flat()).toContain('2027-01-13');
      expect(jalons.flat()).not.toContain('');
    });

    it('retire les revenus de « Synthèse » et les soldes de « Échéancier »', () => {
      const r = s.get({ action: 'lire', jeton: JETON });
      const texte = JSON.stringify(r.principal['Synthèse']);
      expect(texte).not.toContain('Reste à vivre');
      expect(texte).not.toContain('Salaire net');
      expect(texte).toContain('Coût total du crédit');
      expect(JSON.stringify(r.principal['Échéancier'])).not.toContain('Solde cumulé en fin de prêt');
    });

    it('inclut revenus et « Charges » sur demande', () => {
      const r = s.get({ action: 'lire', jeton: JETON, revenus: '1' });
      expect(r.revenus).toBe(true);
      expect(Object.keys(r.principal)).toContain('Charges');
      expect(JSON.stringify(r.principal['Synthèse'])).toContain('Reste à vivre');
    });

    it('refuse revenus et « Charges » si le propriétaire les bloque', () => {
      const b = charger({ ...PROPS, BLOQUER_REVENUS: 'true' });
      const r = b.get({ action: 'lire', jeton: JETON, revenus: '1' });
      expect(r.revenus).toBe(false);
      expect(Object.keys(r.principal)).not.toContain('Charges');
      expect(JSON.stringify(r.principal['Synthèse'])).not.toContain('Reste à vivre');
      expect(r.avertissements.join(' ')).toMatch(/bloqués/);
    });

    it('met en cache, séparément pour les deux variantes, et vide le cache par génération', () => {
      const a = s.get({ action: 'lire', jeton: JETON });
      expect(s.cache.size).toBeGreaterThan(0);
      expect(s.get({ action: 'lire', jeton: JETON }).luLe).toBe(a.luLe);
      expect(s.get({ action: 'lire', jeton: JETON, revenus: '1' }).revenus).toBe(true);
      expect(s.get({ action: 'lire', jeton: JETON }).revenus).toBe(false);
      s.props.GENERATION_CACHE = '1';
      const avant = s.cache.size;
      s.get({ action: 'lire', jeton: JETON });
      expect(s.cache.size).toBeGreaterThan(avant);
    });

    it('signale un classeur des travaux non configuré sans échouer', () => {
      const r = charger({ JETON, ID_PRINCIPAL: 'id-principal' }).get({ action: 'lire', jeton: JETON });
      expect(r.ok).toBe(true);
      expect(r.travaux).toEqual({});
      expect(r.avertissements.join(' ')).toMatch(/ID_TRAVAUX/);
    });

    it('renvoie une erreur en JSON si un classeur est introuvable', () => {
      const r = charger({ ...PROPS, ID_PRINCIPAL: 'mauvais' }).get({ action: 'lire', jeton: JETON });
      expect(r.ok).toBe(false);
      expect(r.erreur).toBe('erreur_interne');
    });
  });

  describe('diagnostic', () => {
    it('décrit les tableaux sans renvoyer de donnée métier', () => {
      const d = s.get({ action: 'diagnostic', jeton: JETON });
      expect(d.ok).toBe(true);
      expect(d.proprietes).toMatchObject({
        JETON: true,
        ID_PRINCIPAL: true,
        ID_TRAVAUX: true,
        AGENDA_ID: false,
      });
      const jalons = d.tableaux.find((t: { tableau: string }) => t.tableau === 'jalons');
      expect(jalons).toMatchObject({ trouve: true, ligneEnTetes: 16, lignes: 17, manquantes: [] });
      expect(d.synthese.chiffresCles.coutCredit).toBeGreaterThan(0);
      expect(d.synthese.lignesMasquees.length).toBe(10);
      const texte = JSON.stringify(d);
      expect(texte).not.toContain('Envoyer le dossier');
      expect(texte).not.toContain(JETON);
    });
  });
  describe('écriture', () => {
    const jalon = { tableau: 'jalons', cle: { n: '3' }, libelle: 'Signature de la promesse de vente' };
    const ecrire = (corps: Record<string, unknown>) => s.post({ action: 'ecrire', jeton: JETON, ...corps });
    const valeurJalons = (ligne: number, col: number) =>
      s.classeurs['id-principal']!.valeurs.Jalons![ligne - 1]![col - 1];

    it('change le statut d’un jalon et vide le cache', () => {
      s.get({ action: 'lire', jeton: JETON });
      const r = ecrire({ ...jalon, colonne: 'statut', valeur: 'fait' });
      expect(r).toMatchObject({ ok: true, ligne: 19, valeurs: { statut: 'Fait' } });
      expect(valeurJalons(19, 5)).toBe('Fait');
      expect(s.props.GENERATION_CACHE).toBe('1');
      const relu = s.get({ action: 'lire', jeton: JETON });
      expect(JSON.stringify(relu.principal.Jalons[18])).toContain('"Fait"');
    });

    it('passe une démarche à « Fait » avec la date du jour, puis vide « Fait le » au retour', () => {
      const d = {
        tableau: 'aFaire',
        cle: { n: 3 },
        libelle: 'Faire réaliser les diagnostics',
        colonne: 'statut',
      };
      const r = ecrire({ ...d, valeur: 'Fait' });
      expect(r.ok).toBe(true);
      expect(r.valeurs.faitLe).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(ecrire({ ...d, valeur: 'En cours' }).valeurs).toEqual({ statut: 'En cours', faitLe: null });
    });

    it('écrit des notes et un montant de travaux', () => {
      expect(
        ecrire({
          tableau: 'aFaire',
          cle: { n: '2' },
          libelle: 'Ranger et désencombrer pour les photos',
          colonne: 'notes',
          valeur: 'Garage fait',
        }).ok,
      ).toBe(true);
      const t = {
        tableau: 'detail',
        cle: { lot: '04 Plomberie', poste: 'Plomberie – poste 1' },
        libelle: 'Plomberie – poste 1',
      };
      expect(ecrire({ ...t, colonne: 'devis', valeur: '1 234,5' }).valeurs).toEqual({ devis: 1234.5 });
      expect(ecrire({ ...t, colonne: 'datePrevue', valeur: '2027-04-02' }).valeurs).toEqual({
        datePrevue: '2027-04-02',
      });
    });

    it.each([
      [{ colonne: 'date', valeur: '2027-01-01' }, 'colonne_interdite'],
      [{ colonne: 'libelle', valeur: 'Piratage' }, 'colonne_interdite'],
      [{ colonne: 'statut', valeur: 'Terminé' }, 'statut_invalide'],
      [{ tableau: 'planification', colonne: 'statut', valeur: 'Fait' }, 'colonne_interdite'],
      [{ tableau: 'Charges', colonne: 'statut', valeur: 'Fait' }, 'tableau_interdit'],
      [{ tableau: 'echeancier', colonne: 'capitalRestant', valeur: 0 }, 'colonne_interdite'],
    ])('refuse %o', (modif, erreur) => {
      expect(ecrire({ ...jalon, ...modif }).erreur).toBe(erreur);
    });

    it('refuse une ligne dont le libellé a changé, ou disparue', () => {
      expect(ecrire({ ...jalon, libelle: 'Autre libellé', colonne: 'statut', valeur: 'Fait' }).erreur).toBe(
        'ligne_modifiee',
      );
      expect(ecrire({ ...jalon, cle: { n: '999' }, colonne: 'statut', valeur: 'Fait' }).erreur).toBe(
        'ligne_modifiee',
      );
      expect(valeurJalons(19, 5)).toBe('À faire');
    });

    it('refuse une cellule qui contient une formule', () => {
      const f = charger(PROPS, { Jalons: ['19:5'] });
      const r = f.post({ action: 'ecrire', jeton: JETON, ...jalon, colonne: 'statut', valeur: 'Fait' });
      expect(r.erreur).toBe('cellule_formule');
      expect(f.classeurs['id-principal']!.valeurs.Jalons![18]![4]).toBe('À faire');
    });

    it('n’écrase pas une formule dans « Fait le » lors d’un passage à « Fait »', () => {
      // Démarche n° 2 : ligne 5 de « À faire », colonne 7 (« Fait le »).
      const f = charger(PROPS, { 'À faire': ['5:7'] });
      const r = f.post({
        action: 'ecrire',
        jeton: JETON,
        tableau: 'aFaire',
        cle: { n: '2' },
        libelle: 'Ranger et désencombrer pour les photos',
        colonne: 'statut',
        valeur: 'Fait',
      });
      expect(r).toMatchObject({ ok: true, valeurs: { statut: 'Fait' } });
      expect(r.valeurs.faitLe).toBeUndefined();
    });

    it('refuse d’écrire quand le verrou est pris', () => {
      s.verrouiller();
      expect(ecrire({ ...jalon, colonne: 'statut', valeur: 'Fait' }).erreur).toBe('occupe');
    });
  });

  describe('ajout', () => {
    const ajouter = (ajout: Record<string, unknown>) => s.post({ action: 'ajouter', jeton: JETON, ajout });
    const principal = () => s.classeurs['id-principal']!;
    const ligneOu = (onglet: string, libelle: string) =>
      principal().valeurs[onglet]!.findIndex((l) => l.includes(libelle)) + 1;

    it('insère un jalon dans l’ordre chronologique, avec une formule calée sur le repère', () => {
      const avant = principal().valeurs.Jalons!.length;
      const r = ajouter({
        type: 'jalon',
        libelle: 'Visite de pré-réception',
        date: { mode: 'repere', repere: 'Acte d’achat', decalage: -2 },
        statut: 'À faire',
        qui: 'Les deux',
        regle: 'Deux jours avant l’acte',
      });
      expect(r).toMatchObject({ ok: true, numero: 18, onglet: 'Jalons', date: '2027-03-12' });
      expect(principal().valeurs.Jalons!.length).toBe(avant + 1);
      const l = ligneOu('Jalons', 'Visite de pré-réception');
      expect(l).toBe(r.ligne);
      // Formule de date relative au repère « Acte d’achat » (B11), sans préfixe d'onglet.
      expect(principal().formules.Jalons![l - 1]![1]).toBe('=$B$11-2');
      const ligne = principal().valeurs.Jalons![l - 1]!;
      expect(ligne[0]).toBe(18);
      expect(ligne[3]).toBe('Les deux');
      expect(ligne[4]).toBe('À faire');
      // La ligne qui précède porte une date antérieure ou égale, la suivante une date postérieure.
      expect(s.cache.size).toBe(0);
      const relu = s.get({ action: 'lire', jeton: JETON });
      expect(JSON.stringify(relu.principal.Jalons)).toContain('Visite de pré-réception');
    });

    it('insère un point de vigilance à date fixe', () => {
      const r = ajouter({
        type: 'vigilance',
        libelle: 'Vérifier le compteur d’eau',
        date: { mode: 'fixe', valeur: '20/01/2027' },
        statut: 'À faire',
        qui: 'Vous',
        risque: 'Facture surprise',
        parade: 'Relever à l’état des lieux',
      });
      expect(r).toMatchObject({ ok: true, onglet: 'Points de vigilance', date: '2027-01-20' });
      const l = ligneOu('Points de vigilance', 'Vérifier le compteur d’eau');
      const v = principal().valeurs['Points de vigilance']![l - 1]!;
      expect(Object.prototype.toString.call(v[1])).toBe('[object Date]'); // Date du contexte vm
      expect(v[5]).toBe('Facture surprise');
    });

    it('insère une démarche à la fin de sa catégorie, et sa ligne dans Planification', () => {
      const r = ajouter({
        type: 'demarche',
        libelle: 'Résilier l’abonnement internet',
        categorie: '5. Déménagement',
        date: { mode: 'repere', repere: 'Déménagement', decalage: -10 },
        statut: 'À faire',
        qui: 'Vous',
        avecQui: 'Fournisseur',
        commentFaire: 'Par courrier recommandé',
        impact: 'Double abonnement',
      });
      expect(r).toMatchObject({ ok: true, onglet: 'À faire', numero: 19 });
      const af = principal().valeurs['À faire']!;
      const l = ligneOu('À faire', 'Résilier l’abonnement internet');
      expect(af[l - 2]![1]).toBe('5. Déménagement');
      expect(af[l - 1]![1]).toBe('5. Déménagement');
      expect(af[l]![1]).not.toBe('5. Déménagement');
      // Date cible : formule copiée, gardée.
      expect(principal().formules['À faire']![l - 1]![4]).toBe('=FORMULE()');
      const lp = ligneOu('Planification', 'Résilier l’abonnement internet');
      expect(lp).toBe(r.lignePlanification);
      const p = principal().valeurs.Planification![lp - 1]!;
      expect(p[0]).toBe(19);
      expect(p.slice(6, 11)).toEqual([
        'Fournisseur',
        'Par courrier recommandé',
        'Double abonnement',
        'Déménagement',
        -10,
      ]);
      // Statut de Planification : formule copiée, gardée.
      expect(principal().formules.Planification![lp - 1]![4]).toBe('=FORMULE()');
    });

    it.each([
      [{ type: 'autre' }, 'type_invalide'],
      [{ libelle: '  ' }, 'libelle_manquant'],
      [{ date: { mode: 'repere', repere: 'Inconnu', decalage: 0 } }, 'repere_introuvable'],
      [{ date: { mode: 'repere', repere: 'Acte d’achat', decalage: 1.5 } }, 'decalage_invalide'],
      [{ type: 'demarche', categorie: 'Inventée' }, 'categorie_inconnue'],
      [
        { type: 'demarche', date: { mode: 'fixe', valeur: '2027-01-01' }, categorie: '3. Achat' },
        'date_invalide',
      ],
    ])('refuse %o', (modif, erreur) => {
      const base = {
        type: 'jalon',
        libelle: 'Essai',
        date: { mode: 'repere', repere: 'Acte d’achat', decalage: 0 },
        statut: 'À faire',
        qui: '',
      };
      const avant = JSON.stringify(principal().valeurs);
      expect(ajouter({ ...base, ...modif }).erreur).toBe(erreur);
      expect(JSON.stringify(principal().valeurs)).toBe(avant);
    });
  });

  describe('saisie des données d’entrée', () => {
    const synthese = () => s.classeurs['id-principal']!.valeurs['Synthèse']!;
    const saisir = (entree: Record<string, unknown>, revenus = false) =>
      s.post({ action: 'saisir', jeton: JETON, entree, revenus });
    const cle = (onglet: string, libelle: string, v = 'b') =>
      `${onglet.toLowerCase()}|${libelle.toLowerCase()}|${v}`;

    it('expose les métadonnées de saisie dans la lecture', () => {
      const r = s.get({ action: 'lire', jeton: JETON });
      expect(r.saisies).toEqual(
        expect.arrayContaining([
          { onglet: 'Synthèse', ligne: 24, colonne: 2, formule: false, format: '0.00%', choix: null },
        ]),
      );
    });

    it('modifie le taux nominal et vide le cache', () => {
      s.get({ action: 'lire', jeton: JETON });
      const r = saisir({ cle: cle('Synthèse', 'Taux nominal'), libelle: 'Taux nominal', valeur: 0.0342 });
      expect(r).toMatchObject({ ok: true, valeur: 0.0342 });
      expect(synthese()[23]![1]).toBe(0.0342);
      expect(s.props.GENERATION_CACHE).toBe('1');
    });

    it('modifie une hypothèse de calendrier (date)', () => {
      const r = saisir({
        cle: cle('Jalons', 'Date de la promesse de vente', 'valeur'),
        libelle: 'Date de la promesse de vente',
        valeur: '2027-02-01',
      });
      expect(r).toMatchObject({ ok: true, valeur: '2027-02-01' });
    });

    it('refuse une formule, un libellé changé, une valeur invalide, les revenus non demandés', () => {
      const f = charger(PROPS, { Synthèse: ['17:2'] });
      expect(
        f.post({
          action: 'saisir',
          jeton: JETON,
          entree: { cle: cle('Synthèse', 'Apport personnel'), libelle: 'Apport personnel', valeur: 1 },
        }).erreur,
      ).toBe('cellule_formule');
      expect(saisir({ cle: cle('Synthèse', 'Taux nominal'), libelle: 'Autre', valeur: 0.03 }).erreur).toBe(
        'ligne_modifiee',
      );
      expect(
        saisir({ cle: cle('Synthèse', 'Taux nominal'), libelle: 'Taux nominal', valeur: 'beaucoup' }).erreur,
      ).toBe('nombre_invalide');
      expect(
        saisir({ cle: cle('Synthèse', 'Taux nominal'), libelle: 'Taux nominal', valeur: 5 }).erreur,
      ).toBe('nombre_invalide');
      const salaire = {
        cle: cle('Synthèse', 'Salaire net mensuel – personne A'),
        libelle: 'Salaire net mensuel – personne A',
        valeur: 2700,
      };
      expect(saisir(salaire).erreur).toBe('revenus_bloques');
      expect(saisir(salaire, true).ok).toBe(true);
      const bloque = charger({ ...PROPS, BLOQUER_REVENUS: 'true' });
      expect(bloque.post({ action: 'saisir', jeton: JETON, entree: salaire, revenus: true }).erreur).toBe(
        'revenus_bloques',
      );
      // Une cellule hors des données d'entrée n'est pas atteignable.
      expect(
        saisir({ cle: cle('Synthèse', 'Coût total du crédit'), libelle: 'Coût total du crédit', valeur: 1 })
          .erreur,
      ).toBe('ligne_modifiee');
    });
  });

  describe('photos et maquettes 3D', () => {
    const MIO = 1024 * 1024;
    const CLES = [
      'DOSSIER_MEDIAS_VISITE',
      'DOSSIER_MEDIAS_PHOTOS_AVANT',
      'DOSSIER_MEDIAS_PHOTOS_TRAVAUX',
      'DOSSIER_MEDIAS_3D',
    ];
    const medias = () => s.get({ action: 'medias', jeton: JETON });
    /** Dépose un fichier directement dans Drive (comme un glisser-déposer depuis l'ordinateur). */
    const deposer = (cleDossier: string, name: string, taille: number, autres: Partial<ElementDrive> = {}) =>
      s.drive.ajouter({ name, parents: [s.props[cleDossier]!], contenu: contenu(taille), ...autres });
    const preparer = () => {
      medias();
      return {
        photo: deposer('DOSSIER_MEDIAS_PHOTOS_AVANT', 'salon.jpg', 1000, {
          mimeType: 'image/jpeg',
          vignette: true,
          largeur: 4000,
          hauteur: 3000,
        }),
        glb: deposer('DOSSIER_MEDIAS_3D', 'maison.glb', 5 * MIO + 123, { mimeType: 'model/gltf-binary' }),
      };
    };

    it('crée les dossiers au premier appel, sous le dossier du classeur, puis les réutilise', () => {
      const r = medias();
      expect(r.ok).toBe(true);
      expect(r.categories.map((c: { id: string }) => c.id)).toEqual([
        'visite',
        'photos-avant',
        'photos-travaux',
        '3d',
      ]);
      // Chaque rubrique arrive avec sa définition complète.
      expect(r.categories[3]).toEqual({
        id: '3d',
        nom: 'Maquettes 3D',
        description: 'Modèles 3D de la maison au format GLB.',
        dossier: '3d',
        genre: 'modele3d',
        extensions: ['glb'],
        tailleMax: 300 * MIO,
        fichiers: [],
      });
      expect(s.drive.creations()).toBe(6); // follhome, medias, quatre rubriques
      expect(s.drive.elements.get(s.props.DOSSIER_MEDIAS!)!.name).toBe('medias');
      const follhome = [...s.drive.elements.values()].find((e) => e.name === 'follhome')!;
      expect(follhome.parents).toEqual([s.drive.dossierClasseurs]);
      const avant = s.drive.elements.get(s.props.DOSSIER_MEDIAS_PHOTOS_AVANT!)!;
      expect(avant.name).toBe('photos-avant');
      expect(s.drive.elements.get(avant.parents[0]!)!.name).toBe('medias');
      for (const cle of CLES) expect(s.props[cle]).toMatch(/^drv/);
      medias();
      expect(s.drive.creations()).toBe(6);
    });

    it('recrée seulement un dossier mis à la corbeille, en retrouvant follhome/medias', () => {
      medias();
      const ancien = s.props.DOSSIER_MEDIAS_3D!;
      s.drive.elements.get(ancien)!.trashed = true;
      medias();
      expect(s.drive.creations()).toBe(7);
      expect(s.props.DOSSIER_MEDIAS_3D).not.toBe(ancien);
      expect(s.drive.elements.get(s.props.DOSSIER_MEDIAS_3D!)!.name).toBe('3d');
    });

    it('liste les fichiers de chaque catégorie, filtrés par extension, sur plusieurs pages', () => {
      const { photo, glb } = preparer();
      deposer('DOSSIER_MEDIAS_PHOTOS_AVANT', 'cuisine.PNG', 10, { mimeType: 'image/png' });
      deposer('DOSSIER_MEDIAS_PHOTOS_AVANT', 'notes.txt', 10);
      deposer('DOSSIER_MEDIAS_PHOTOS_AVANT', 'ancienne.jpg', 10, { trashed: true });
      deposer('DOSSIER_MEDIAS_PHOTOS_AVANT', 'vue.webp', 10);
      deposer('DOSSIER_MEDIAS_3D', 'maison.gltf', 10);
      deposer('DOSSIER_MEDIAS_3D', 'photo.jpg', 10);
      const r = medias();
      const [visite, avant, travaux, trois] = r.categories;
      expect(visite.fichiers).toEqual([]);
      expect(avant.fichiers.map((f: { nom: string }) => f.nom)).toEqual([
        'cuisine.PNG',
        'salon.jpg',
        'vue.webp',
      ]);
      expect(avant.fichiers[1]).toEqual({
        id: photo,
        nom: 'salon.jpg',
        mime: 'image/jpeg',
        taille: 1000,
        modifieLe: '2027-01-10T09:00:00.000Z',
        largeur: 4000,
        hauteur: 3000,
      });
      expect(avant.fichiers[0].largeur).toBeUndefined();
      expect(travaux.fichiers).toEqual([]);
      expect(trois.fichiers.map((f: { id: string }) => f.id)).toEqual([glb]);
    });

    it('visite : vidéos (avec durée), sons et dessins modifiables, pas les autres fichiers', () => {
      medias();
      deposer('DOSSIER_MEDIAS_VISITE', 'Visite 2027-01-10 10-00-00 – vidéo.mp4', 50, {
        mimeType: 'video/mp4',
        largeur: 1920,
        hauteur: 1080,
        duree: 12500,
      });
      deposer('DOSSIER_MEDIAS_VISITE', 'Mémo 2027-01-10 10-05-00.m4a', 20, { mimeType: 'audio/mp4' });
      deposer('DOSSIER_MEDIAS_VISITE', 'Salon – annotée.dessin', 20, { mimeType: 'application/json' });
      deposer('DOSSIER_MEDIAS_VISITE', 'contrat.pdf', 20);
      const visite = medias().categories[0];
      expect(visite.id).toBe('visite');
      expect(visite.fichiers.map((f: { nom: string }) => f.nom).sort()).toEqual([
        'Mémo 2027-01-10 10-05-00.m4a',
        'Salon – annotée.dessin',
        'Visite 2027-01-10 10-00-00 – vidéo.mp4',
      ]);
      const video = visite.fichiers.find((f: { nom: string }) => f.nom.endsWith('.mp4'));
      expect(video).toMatchObject({ largeur: 1920, hauteur: 1080, duree: 12500 });
      // Une vidéo de 500 Mo passe, pas au-delà ; un dessin s'envoie aussi dans les photos.
      const debut = (o: Record<string, unknown>) => s.post({ action: 'televerserDebut', jeton: JETON, ...o });
      expect(debut({ categorie: 'visite', nom: 'v.mov', taille: 500 * MIO + 1 }).erreur).toBe(
        'fichier_trop_gros',
      );
      expect(debut({ categorie: 'photos-avant', nom: 'v.mp4', taille: 10 }).erreur).toBe('extension_refusee');
      expect(debut({ categorie: 'photos-avant', nom: 'Salon – annotée.dessin', taille: 10 }).ok).toBe(true);
      const appel = s.drive.appels.at(-1)!;
      expect(appel.options.headers!['X-Upload-Content-Type']).toBe('application/json');
    });

    describe('sous-dossiers créés à la main', () => {
      const creerDossier = (name: string, parent = s.props.DOSSIER_MEDIAS!) =>
        s.drive.ajouter({ name, parents: [parent], dossier: true, mimeType: DOSSIER });

      it('liste chaque sous-dossier comme une rubrique, avec sa définition, après les rubriques connues', () => {
        medias();
        const plans = creerDossier('photos-plans');
        creerDossier('photos-projections');
        creerDossier('mes_croquis');
        creerDossier('.cache'); // dossier caché : ignoré
        creerDossier('visite'); // doublon d'une rubrique connue : ignoré
        s.drive.ajouter({
          name: 'Vieux',
          parents: [s.props.DOSSIER_MEDIAS!],
          dossier: true,
          mimeType: DOSSIER,
          trashed: true,
        });
        s.drive.ajouter({
          name: 'plan-a.pdf',
          parents: [plans],
          mimeType: 'application/pdf',
          contenu: contenu(30),
        });
        s.drive.ajouter({
          name: 'facade.jpg',
          parents: [plans],
          mimeType: 'image/jpeg',
          contenu: contenu(10),
        });
        s.drive.ajouter({ name: 'notes.txt', parents: [plans], contenu: contenu(10) });
        creerDossier('sous-dossier', plans); // pas de rubrique imbriquée
        const r = medias();
        expect(r.categories.map((c: { id: string }) => c.id)).toEqual([
          'visite',
          'photos-avant',
          'photos-travaux',
          '3d',
          'mes_croquis',
          'photos-plans',
          'photos-projections',
        ]);
        const p = r.categories[5];
        expect(p).toMatchObject({
          id: 'photos-plans',
          nom: 'Plans',
          dossier: 'photos-plans',
          genre: 'dossier',
          tailleMax: 200 * MIO,
        });
        expect(p.extensions).toEqual(expect.arrayContaining(['jpg', 'mp4', 'pdf', 'dessin']));
        expect(p.fichiers.map((f: { nom: string }) => f.nom)).toEqual(['facade.jpg', 'plan-a.pdf']);
        expect(r.categories[4].nom).toBe('Mes croquis');
        expect(r.categories[0].fichiers).toEqual([]);
        expect(s.drive.creations()).toBe(6); // rien de créé pour les dossiers ajoutés à la main
      });

      it('téléverse un PDF dans un dossier créé à la main, puis le lit et le met à la corbeille', () => {
        medias();
        const plans = creerDossier('photos-plans');
        const taille = 3000;
        const d = s.post({
          action: 'televerserDebut',
          jeton: JETON,
          categorie: 'photos-plans',
          nom: 'Plan RDC.pdf',
          mime: 'application/pdf',
          taille,
        });
        expect(d.ok).toBe(true);
        const appel = s.drive.appels.at(-1)!;
        expect(JSON.parse(appel.options.payload as string)).toEqual({
          name: 'Plan RDC.pdf',
          parents: [plans],
          mimeType: 'application/pdf',
        });
        const fin = s.post({
          action: 'televerserMorceau',
          jeton: JETON,
          televersement: d.televersement,
          debut: 0,
          donnees: Buffer.from(contenu(taille)).toString('base64'),
        });
        expect(fin).toMatchObject({
          ok: true,
          termine: true,
          media: { nom: 'Plan RDC.pdf', mime: 'application/pdf' },
        });
        const lu = s.get({
          action: 'morceau',
          jeton: JETON,
          id: fin.media.id,
          debut: '0',
          fin: String(taille),
        });
        expect(lu).toMatchObject({ ok: true, taille });
        expect(medias().categories[4].fichiers.map((f: { id: string }) => f.id)).toEqual([fin.media.id]);
        expect(s.post({ action: 'corbeille', jeton: JETON, id: fin.media.id })).toEqual({ ok: true });
        expect(s.drive.elements.get(fin.media.id)!.trashed).toBe(true);
      });

      it('refuse un dossier qui n’existe pas, un format refusé, un fichier hors des rubriques', () => {
        medias();
        const plans = creerDossier('photos-plans');
        const debut = (o: Record<string, unknown>) =>
          s.post({ action: 'televerserDebut', jeton: JETON, ...o });
        expect(debut({ categorie: 'inexistant', nom: 'a.pdf', taille: 10 }).erreur).toBe(
          'categorie_inconnue',
        );
        expect(debut({ categorie: '.cache', nom: 'a.pdf', taille: 10 }).erreur).toBe('categorie_inconnue');
        expect(debut({ categorie: { id: 'x' }, nom: 'a.pdf', taille: 10 }).erreur).toBe('categorie_inconnue');
        expect(debut({ categorie: 'photos-plans', nom: 'a.exe', taille: 10 }).erreur).toBe(
          'extension_refusee',
        );
        expect(debut({ categorie: 'photos-plans', nom: 'a.m4a', taille: 10 }).erreur).toBe(
          'extension_refusee',
        );
        expect(debut({ categorie: 'photos-plans', nom: 'a.mp4', taille: 200 * MIO + 1 }).erreur).toBe(
          'fichier_trop_gros',
        );
        expect(s.drive.appels.some((a) => a.url.includes('/upload/'))).toBe(false);
        // Fichiers hors des rubriques : à la racine de medias, dans un sous-sous-dossier,
        // dans un doublon d'une rubrique connue, dans un dossier caché, ou ailleurs dans Drive.
        const racine = s.drive.ajouter({ name: 'a.pdf', parents: [s.props.DOSSIER_MEDIAS!] });
        const sous = creerDossier('sous', plans);
        const imbrique = s.drive.ajouter({ name: 'b.pdf', parents: [sous] });
        const doublon = creerDossier('visite');
        const dansDoublon = s.drive.ajouter({ name: 'c.jpg', parents: [doublon] });
        const cache = creerDossier('.cache');
        const dansCache = s.drive.ajouter({ name: 'd.jpg', parents: [cache] });
        const ailleurs = s.drive.ajouter({ name: 'e.pdf', parents: [s.drive.dossierClasseurs] });
        for (const id of [racine, imbrique, dansDoublon, dansCache, ailleurs, plans, sous]) {
          expect(s.get({ action: 'morceau', jeton: JETON, id, debut: '0', fin: '1' }).erreur).toBe(
            'fichier_interdit',
          );
          expect(s.post({ action: 'corbeille', jeton: JETON, id }).erreur).toBe('fichier_interdit');
        }
        const pdf = s.drive.ajouter({ name: 'ok.pdf', parents: [plans], contenu: contenu(5) });
        expect(s.get({ action: 'morceau', jeton: JETON, id: pdf, debut: '0', fin: '5' }).ok).toBe(true);
      });

      it('diagnostic et initialiserMedias comptent aussi ces rubriques', () => {
        medias();
        const plans = creerDossier('photos-plans');
        s.drive.ajouter({ name: 'plan.pdf', parents: [plans], contenu: contenu(5) });
        const d = s.get({ action: 'diagnostic', jeton: JETON });
        expect(d.medias.dossiers['photos-plans']).toBe(true);
        expect(d.medias.fichiers['photos-plans']).toBe(1);
        expect(JSON.stringify(d)).not.toMatch(/drv\d/);
        s.lancer('initialiserMedias');
        expect(s.journal.at(-1)).toBe(
          'Dossier prêt : follhome/medias/photos-plans (1 fichier(s) reconnu(s)).',
        );
      });
    });

    it('refuse sans jeton', () => {
      expect(s.get({ action: 'medias' }).erreur).toBe('jeton_invalide');
      expect(s.get({ action: 'vignette', id: 'drv0000000001' }).erreur).toBe('jeton_invalide');
      expect(s.post({ action: 'televerserDebut', categorie: '3d', nom: 'a.glb', taille: 1 }).erreur).toBe(
        'jeton_invalide',
      );
      expect(s.post({ action: 'corbeille', id: 'drv0000000001', jeton: 'faux' }).erreur).toBe(
        'jeton_invalide',
      );
      expect(s.drive.appels).toEqual([]);
    });

    it('refuse un identifiant hors des dossiers de médias, ou mal formé', () => {
      const { photo } = preparer();
      const appelsAvant = s.drive.appels.length;
      for (const id of ['', 'court', '../../etc', "drv' or '1'='1", 'a'.repeat(9)]) {
        expect(s.get({ action: 'vignette', jeton: JETON, id }).erreur).toBe('fichier_interdit');
      }
      expect(s.drive.appels.length).toBe(appelsAvant); // refusés avant tout appel à Drive
      const ailleurs = s.drive.ajouter({ name: 'secret.jpg', parents: [s.drive.dossierClasseurs] });
      expect(s.get({ action: 'vignette', jeton: JETON, id: ailleurs }).erreur).toBe('fichier_interdit');
      expect(
        s.get({ action: 'morceau', jeton: JETON, id: 'id-principal', debut: '0', fin: '10' }).erreur,
      ).toBe('fichier_interdit');
      expect(s.post({ action: 'corbeille', jeton: JETON, id: s.props.DOSSIER_MEDIAS_3D }).erreur).toBe(
        'fichier_interdit',
      );
      const texte = deposer('DOSSIER_MEDIAS_PHOTOS_AVANT', 'notes.txt', 10);
      expect(s.get({ action: 'morceau', jeton: JETON, id: texte, debut: '0', fin: '10' }).erreur).toBe(
        'fichier_interdit',
      );
      expect(s.get({ action: 'vignette', jeton: JETON, id: 'drvInexistant01' }).erreur).toBe(
        'fichier_introuvable',
      );
      expect(s.drive.elements.get(ailleurs)!.trashed).toBe(false);
      expect(s.get({ action: 'vignette', jeton: JETON, id: photo }).ok).toBe(true);
    });

    it('renvoie une vignette de 480 px, mise en cache', () => {
      const { photo, glb } = preparer();
      const r = s.get({ action: 'vignette', jeton: JETON, id: photo });
      expect(r).toEqual({
        ok: true,
        mime: 'image/jpeg',
        donnees: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 250]).toString('base64'),
      });
      const lh3 = s.drive.appels.filter((a) => a.url.includes('lh3.'));
      expect(lh3.map((a) => a.url)).toEqual([
        `https://lh3.googleusercontent.com/drive-storage/vignette-${photo}=s480`,
      ]);
      expect(s.get({ action: 'vignette', jeton: JETON, id: photo })).toEqual(r);
      expect(s.drive.appels.filter((a) => a.url.includes('lh3.')).length).toBe(1);
      // Une modification du fichier change la clé du cache.
      s.drive.elements.get(photo)!.modifiedTime = '2027-02-01T00:00:00.000Z';
      s.get({ action: 'vignette', jeton: JETON, id: photo });
      expect(s.drive.appels.filter((a) => a.url.includes('lh3.')).length).toBe(2);
      expect(s.get({ action: 'vignette', jeton: JETON, id: glb }).erreur).toBe('pas_de_vignette');
    });

    it('renvoie un morceau, dans les bornes, avec la taille totale', () => {
      const { glb } = preparer();
      const total = 5 * MIO + 123;
      const attendu = contenu(total);
      const lire = (debut: number, fin: number) =>
        s.get({ action: 'morceau', jeton: JETON, id: glb, debut: String(debut), fin: String(fin) });
      const a = lire(0, 4 * MIO);
      expect(a.ok).toBe(true);
      expect(a.taille).toBe(total);
      expect(Buffer.from(a.donnees, 'base64').equals(Buffer.from(attendu.subarray(0, 4 * MIO)))).toBe(true);
      expect(s.drive.appels.at(-1)!.options.headers!.Range).toBe(`bytes=0-${4 * MIO - 1}`);
      // Dernier morceau : la fin est ramenée à la taille du fichier.
      const b = lire(4 * MIO, 8 * MIO);
      expect(Buffer.from(b.donnees, 'base64').equals(Buffer.from(attendu.subarray(4 * MIO)))).toBe(true);
      expect(lire(0, 4 * MIO + 1).erreur).toBe('morceau_invalide');
      expect(lire(10, 10).erreur).toBe('morceau_invalide');
      expect(lire(-1, 10).erreur).toBe('morceau_invalide');
      expect(lire(total, total + 10).erreur).toBe('morceau_invalide');
      expect(s.get({ action: 'morceau', jeton: JETON, id: glb, debut: 'x', fin: '10' }).erreur).toBe(
        'morceau_invalide',
      );
    });

    it('téléverse un fichier en deux morceaux jusqu’à « termine »', () => {
      medias();
      const taille = 4 * MIO + 1000;
      const octets = contenu(taille, 3);
      const d = s.post({
        action: 'televerserDebut',
        jeton: JETON,
        categorie: '3d',
        nom: 'C:\\maquettes\\maison v2.glb',
        mime: '',
        taille,
      });
      expect(d).toEqual({ ok: true, televersement: expect.stringMatching(/^[0-9a-f-]{36}$/) });
      const debutAppel = s.drive.appels.at(-1)!;
      expect(debutAppel.options.headers!['X-Upload-Content-Type']).toBe('model/gltf-binary');
      expect(JSON.parse(debutAppel.options.payload as string)).toEqual({
        name: 'maison v2.glb',
        parents: [s.props.DOSSIER_MEDIAS_3D],
        mimeType: 'model/gltf-binary',
      });
      const envoyer = (debut: number, fin: number) =>
        s.post({
          action: 'televerserMorceau',
          jeton: JETON,
          televersement: d.televersement,
          debut,
          donnees: Buffer.from(octets.subarray(debut, fin)).toString('base64'),
        });
      // Un morceau intermédiaire qui n'est pas un multiple de 256 Kio est refusé.
      expect(envoyer(0, 1000).erreur).toBe('morceau_invalide');
      expect(envoyer(0, 4 * MIO)).toEqual({ ok: true, recu: 4 * MIO });
      const fin = envoyer(4 * MIO, taille);
      expect(fin).toMatchObject({
        ok: true,
        termine: true,
        media: { nom: 'maison v2.glb', mime: 'model/gltf-binary', taille },
      });
      const cree = s.drive.elements.get(fin.media.id)!;
      expect(cree.parents).toEqual([s.props.DOSSIER_MEDIAS_3D]);
      expect(Buffer.from(cree.contenu).equals(Buffer.from(octets))).toBe(true);
      // La session est oubliée.
      expect(envoyer(4 * MIO, taille).erreur).toBe('televersement_inconnu');
      expect(medias().categories[3].fichiers.map((f: { id: string }) => f.id)).toEqual([fin.media.id]);
    });

    it('refuse un morceau trop gros, hors du fichier, ou une session inconnue', () => {
      medias();
      const d = s.post({
        action: 'televerserDebut',
        jeton: JETON,
        categorie: '3d',
        nom: 'a.glb',
        taille: 9 * MIO,
      });
      const envoyer = (debut: number, n: number, televersement = d.televersement) =>
        s.post({
          action: 'televerserMorceau',
          jeton: JETON,
          televersement,
          debut,
          donnees: Buffer.from(contenu(n)).toString('base64'),
        });
      expect(envoyer(0, 4 * MIO + 256 * 1024).erreur).toBe('morceau_invalide');
      expect(envoyer(8 * MIO, 2 * MIO).erreur).toBe('morceau_invalide');
      expect(envoyer(-1, 10).erreur).toBe('morceau_invalide');
      expect(envoyer(0, 10, 'inconnu-0000-0000-0000').erreur).toBe('televersement_inconnu');
      expect(envoyer(0, 10, 'https://exemple.test/x').erreur).toBe('televersement_inconnu');
    });

    it.each([
      [{ categorie: 'photos-avant', nom: 'virus.exe', taille: 10 }, 'extension_refusee'],
      [{ categorie: '3d', nom: 'maison.gltf', taille: 10 }, 'extension_refusee'],
      [{ categorie: 'photos-travaux', nom: 'plan.jpg', taille: 40 * 1024 * 1024 + 1 }, 'fichier_trop_gros'],
      [{ categorie: '3d', nom: 'maison.glb', taille: 300 * 1024 * 1024 + 1 }, 'fichier_trop_gros'],
      [{ categorie: 'autre', nom: 'a.jpg', taille: 10 }, 'categorie_inconnue'],
      [{ categorie: '', nom: 'a.jpg', taille: 10 }, 'categorie_inconnue'],
      [{ categorie: '3d', nom: 'a.glb', taille: 1.5 }, 'taille_invalide'],
    ])('refuse le téléversement %o', (fichier, erreur) => {
      expect(s.post({ action: 'televerserDebut', jeton: JETON, ...fichier }).erreur).toBe(erreur);
      expect(s.drive.appels.some((a) => a.url.includes('/upload/'))).toBe(false);
    });

    it('met un fichier à la corbeille', () => {
      const { photo } = preparer();
      expect(s.post({ action: 'corbeille', jeton: JETON, id: photo })).toEqual({ ok: true });
      expect(s.drive.elements.get(photo)!.trashed).toBe(true);
      expect(s.drive.appels.at(-1)!.options.method).toBe('patch');
      expect(medias().categories[1].fichiers).toEqual([]);
      expect(s.post({ action: 'corbeille', jeton: JETON, id: photo }).erreur).toBe('fichier_introuvable');
    });

    it('diagnostic : dossiers et nombre de fichiers, sans identifiant', () => {
      let d = s.get({ action: 'diagnostic', jeton: JETON });
      expect(d.version).toBe('1.10.1');
      expect(d.medias.dossiers).toEqual({
        visite: false,
        'photos-avant': false,
        'photos-travaux': false,
        '3d': false,
      });
      expect(s.drive.creations()).toBe(0); // le diagnostic ne crée rien
      preparer();
      d = s.get({ action: 'diagnostic', jeton: JETON });
      expect(d.medias).toEqual({
        dossiers: { visite: true, 'photos-avant': true, 'photos-travaux': true, '3d': true },
        fichiers: { visite: 0, 'photos-avant': 1, 'photos-travaux': 0, '3d': 1 },
      });
      expect(JSON.stringify(d)).not.toMatch(/drv\d/);
    });

    it('initialiserMedias crée les dossiers et ne journalise que leurs noms', () => {
      s.lancer('initialiserMedias');
      expect(s.drive.creations()).toBe(6);
      expect(s.journal).toEqual([
        'Dossier prêt : follhome/medias/visite (0 fichier(s) reconnu(s)).',
        'Dossier prêt : follhome/medias/photos-avant (0 fichier(s) reconnu(s)).',
        'Dossier prêt : follhome/medias/photos-travaux (0 fichier(s) reconnu(s)).',
        'Dossier prêt : follhome/medias/3d (0 fichier(s) reconnu(s)).',
      ]);
    });

    it('aucune réponse ne contient l’adresse de session ni le jeton OAuth', () => {
      const { photo, glb } = preparer();
      const d = s.post({
        action: 'televerserDebut',
        jeton: JETON,
        categorie: 'photos-avant',
        nom: 'a.jpg',
        taille: 300,
      });
      s.post({
        action: 'televerserMorceau',
        jeton: JETON,
        televersement: d.televersement,
        debut: 0,
        donnees: Buffer.from(contenu(300)).toString('base64'),
      });
      s.get({ action: 'vignette', jeton: JETON, id: photo });
      s.get({ action: 'morceau', jeton: JETON, id: glb, debut: '0', fin: '100' });
      s.get({ action: 'diagnostic', jeton: JETON });
      s.lancer('initialiserMedias');
      const tout = [...s.textes, ...s.journal].join('\n');
      expect(s.textes.length).toBeGreaterThan(4);
      for (const secret of ['SESSION-SECRETE', 'upload_id', OAUTH, JETON]) expect(tout).not.toContain(secret);
    });
  });

  describe('notes partagées entre appareils', () => {
    const envoyer = (notes: unknown, cle = 'compromis') =>
      s.post({ action: 'notes', jeton: JETON, cle, notes });

    it('fusionne les notes du PC et du téléphone dans follhome/notes/compromis.json', () => {
      const pc = envoyer({ reponses: { a: { fait: true, note: 'Taux plafond', modifieLe: 10 } }, perso: [] });
      expect(pc.ok).toBe(true);
      const tel = envoyer({
        reponses: { b: { fait: true, note: '', modifieLe: 20 } },
        perso: [{ id: 'p1', question: 'Clés ?', modifieLe: 30 }],
      });
      expect(tel.notes.reponses).toEqual({
        a: { fait: true, note: 'Taux plafond', modifieLe: 10 },
        b: { fait: true, note: '', modifieLe: 20 },
      });
      expect(tel.notes.perso).toEqual([{ id: 'p1', question: 'Clés ?', modifieLe: 30 }]);
      const fichiers = [...s.drive.elements.values()].filter((e) => e.name === 'compromis.json');
      expect(fichiers).toHaveLength(1);
      const dossier = s.drive.elements.get(fichiers[0]!.parents[0]!)!;
      expect(dossier.name).toBe('notes');
      expect(s.drive.elements.get(dossier.parents[0]!)!.name).toBe('follhome');
      // La version la plus récente l'emporte ; une vieille saisie n'écrase rien.
      const r = envoyer({ reponses: { a: { fait: false, note: '', modifieLe: 5 } }, perso: [] });
      expect(r.notes.reponses.a.note).toBe('Taux plafond');
    });

    it('refuse une clé inconnue et sans jeton', () => {
      expect(envoyer({}, '../autre').erreur).toBe('cle_inconnue');
      expect(envoyer({}, 'Courtier.json').erreur).toBe('cle_inconnue');
      expect(envoyer({}, 'courtier').ok).toBe(true);
      expect([...s.drive.elements.values()].some((e) => e.name === 'courtier.json')).toBe(true);
      expect(s.post({ action: 'notes', cle: 'compromis', notes: {} }).erreur).toBe('jeton_invalide');
    });
  });

  describe('travaux des deux maisons (1.8.0)', () => {
    const avecVente = () => charger({ ...PROPS, ID_TRAVAUX_VENTE: 'id-travaux-vente' });
    const vente = (x: ReturnType<typeof charger>) => x.classeurs['id-travaux-vente']!;
    const colonneA = (x: ReturnType<typeof charger>, onglet: string) =>
      vente(x).valeurs[onglet]!.map((l) => l[0]);

    it('lit le classeur de la maison vendue et le nom des maisons', () => {
      expect(s.get({ action: 'lire', jeton: JETON }).travauxVente).toBeUndefined();
      const x = avecVente();
      const r = x.get({ action: 'lire', jeton: JETON });
      expect(r.nomsTravaux).toEqual({ achat: 'Maison des Tilleuls', vente: 'Maison des Saules' });
      expect(JSON.stringify(r.travauxVente.Détail)).toContain('Jardin – tâche 1');
      expect(x.get({ action: 'diagnostic', jeton: JETON }).proprietes.ID_TRAVAUX_VENTE).toBe(true);
    });

    it('écrit une colonne de « Détail » dans le classeur de la maison choisie', () => {
      const x = avecVente();
      const r = x.post({
        action: 'ecrire',
        jeton: JETON,
        maison: 'vente',
        tableau: 'detail',
        cle: { lot: '02 Jardin', poste: 'Jardin – tâche 1' },
        libelle: 'Jardin – tâche 1',
        colonne: 'quantite',
        valeur: '4,5',
      });
      expect(r).toMatchObject({ ok: true, valeurs: { quantite: 4.5 } });
      const sans = x.post({
        action: 'ecrire',
        jeton: JETON,
        tableau: 'detail',
        cle: { lot: '02 Jardin', poste: 'Jardin – tâche 1' },
        libelle: 'Jardin – tâche 1',
        colonne: 'quantite',
        valeur: 2,
      });
      expect(sans.erreur).toBe('ligne_modifiee'); // tâche absente du classeur de la maison achetée
    });

    it('ajoute une tâche après la dernière de son poste, formules gardées', () => {
      const x = avecVente();
      const r = x.post({
        action: 'ajouterTravaux',
        jeton: JETON,
        ajout: {
          sorte: 'poste',
          maison: 'vente',
          lot: '02 Jardin',
          poste: 'Tailler la haie',
          quantite: 1,
          tva: 0.1,
        },
      });
      expect(r).toMatchObject({ ok: true, onglet: 'Détail' });
      const detail = vente(x).valeurs['Détail']!;
      expect(detail[r.ligne - 1]!.slice(0, 4)).toEqual(['02 Jardin', 'Tailler la haie', 1, '']);
      expect(detail[r.ligne - 2]![0]).toBe('02 Jardin');
      expect(detail[r.ligne]![0]).toBe('03 Petites réparations');
      // Formule du total recopiée depuis la ligne voisine ; statut par défaut.
      expect(vente(x).formules['Détail']![r.ligne - 1]![4]).toBe('=FORMULE()');
      expect(detail[r.ligne - 1]![14]).toBe('À chiffrer');
      expect(x.cache.size).toBe(0);
      // En double : refusé.
      const double = x.post({
        action: 'ajouterTravaux',
        jeton: JETON,
        ajout: { sorte: 'poste', maison: 'vente', lot: '02 Jardin', poste: 'tailler la haie' },
      });
      expect(double.erreur).toBe('poste_existant');
    });

    it('ajoute un poste après le dernier, dans « Synthèse » et « Suivi », sans toucher aux autres', () => {
      const x = avecVente();
      const r = x.post({
        action: 'ajouterTravaux',
        jeton: JETON,
        ajout: { sorte: 'lot', maison: 'vente', nom: '04 Cave', enveloppe: 300 },
      });
      expect(r).toMatchObject({ ok: true, ligneSynthese: 7 });
      expect(colonneA(x, 'Synthèse').slice(3)).toEqual([
        '01 Rafraîchissement avant visites',
        '02 Jardin',
        '03 Petites réparations',
        '04 Cave',
      ]);
      // La ligne copiée garde la formule du dernier poste, la nouvelle aussi.
      expect(vente(x).formules['Synthèse']![5]![1]).toBe('=FORMULE()');
      expect(vente(x).formules['Synthèse']![6]![1]).toBe('=FORMULE()');
      const suivi = vente(x).valeurs.Suivi!;
      const i = suivi.findIndex((l) => l[0] === '04 Cave');
      expect(suivi[i - 1]![0]).toBe('03 Petites réparations');
      expect(suivi[i + 1]![0]).toBe('Aléas et imprévus');
      expect(suivi[i]![1]).toBe(300);
      const avant = charger({ ...PROPS, ID_TRAVAUX_VENTE: 'id-travaux-vente' });
      const enveloppe03 = vente(avant).valeurs.Suivi!.find((l) => l[0] === '03 Petites réparations')![1];
      expect(suivi[i - 1]![1]).toBe(enveloppe03);
    });

    it('refuse un poste si la structure n’est pas celle attendue, sans rien modifier', () => {
      const x = avecVente();
      const avant = JSON.stringify(x.classeurs['id-travaux']!.valeurs);
      // Le classeur de la maison achetée du jeu d'essai n'a pas de tableau de postes dans « Synthèse ».
      const r = x.post({
        action: 'ajouterTravaux',
        jeton: JETON,
        ajout: { sorte: 'lot', maison: 'achat', nom: '11 Garage' },
      });
      expect(r.erreur).toBe('structure_inattendue');
      expect(JSON.stringify(x.classeurs['id-travaux']!.valeurs)).toBe(avant);
      expect(
        s.post({
          action: 'ajouterTravaux',
          jeton: JETON,
          ajout: { sorte: 'lot', maison: 'vente', nom: 'X Y' },
        }).erreur,
      ).toBe('classeur_non_configure');
      expect(s.post({ action: 'ajouterTravaux', jeton: JETON, ajout: { sorte: 'lot' } }).erreur).toBe(
        'maison_invalide',
      );
    });
  });
  describe('modification et suppression de travaux (1.9.0)', () => {
    const avecVente = () => charger({ ...PROPS, ID_TRAVAUX_VENTE: 'id-travaux-vente' });
    const vente = (x: ReturnType<typeof charger>) => x.classeurs['id-travaux-vente']!;
    const colonne = (x: ReturnType<typeof charger>, onglet: string, k = 0) =>
      vente(x).valeurs[onglet]!.map((l) => l[k]);
    const modif = (x: ReturnType<typeof charger>, m: Record<string, unknown>) =>
      x.post({ action: 'modifierTravaux', jeton: JETON, modif: { maison: 'vente', ...m } });

    it('renomme une tâche et la change de poste, formules gardées', () => {
      const x = avecVente();
      const r = modif(x, {
        sorte: 'modifierTache',
        lot: '02 Jardin',
        poste: 'Jardin – tâche 1',
        nouveauLot: '03 Petites réparations',
        nouveauPoste: 'Tailler la haie',
      });
      expect(r.ok).toBe(true);
      const ligne = vente(x).valeurs['Détail']![r.ligne - 1]!;
      expect(ligne.slice(0, 2)).toEqual(['03 Petites réparations', 'Tailler la haie']);
      expect(vente(x).formules['Détail']![r.ligne - 1]![4]).toBe('=FORMULE()');
      expect(x.cache.size).toBe(0);
      // L'ancienne tâche n'existe plus.
      expect(modif(x, { sorte: 'supprimerTache', lot: '02 Jardin', poste: 'Jardin – tâche 1' }).erreur).toBe(
        'tache_inconnue',
      );
    });

    it('supprime une tâche', () => {
      const x = avecVente();
      const avant = colonne(x, 'Détail', 1).length;
      const r = modif(x, { sorte: 'supprimerTache', lot: '02 Jardin', poste: 'Jardin – tâche 1' });
      expect(r.ok).toBe(true);
      expect(colonne(x, 'Détail', 1)).not.toContain('Jardin – tâche 1');
      expect(colonne(x, 'Détail', 1).length).toBe(avant - 1);
    });

    it('renomme un poste partout et change son enveloppe', () => {
      const x = avecVente();
      const nb = colonne(x, 'Détail').filter((v) => v === '02 Jardin').length;
      const r = modif(x, {
        sorte: 'modifierLot',
        lot: '02 Jardin',
        nouveauNom: '02 Jardin et haies',
        enveloppe: 750,
      });
      expect(r).toMatchObject({ ok: true, tachesRenommees: nb });
      expect(colonne(x, 'Synthèse')).toContain('02 Jardin et haies');
      expect(colonne(x, 'Détail').filter((v) => v === '02 Jardin et haies').length).toBe(nb);
      expect(colonne(x, 'Détail')).not.toContain('02 Jardin');
      const suivi = vente(x).valeurs.Suivi!.find((l) => l[0] === '02 Jardin et haies');
      expect(suivi?.[1]).toBe(750);
      expect(modif(x, { sorte: 'modifierLot', lot: '02 Jardin et haies', nouveauNom: 'TOTAL' }).erreur).toBe(
        'nom_reserve',
      );
    });

    it('supprime un poste avec ses tâches, dans « Détail », « Suivi » et « Synthèse »', () => {
      const x = avecVente();
      const r = modif(x, { sorte: 'supprimerLot', lot: '02 Jardin' });
      expect(r.ok).toBe(true);
      expect(r.tachesSupprimees).toBeGreaterThan(0);
      expect(colonne(x, 'Détail')).not.toContain('02 Jardin');
      expect(colonne(x, 'Suivi')).not.toContain('02 Jardin');
      expect(colonne(x, 'Synthèse')).not.toContain('02 Jardin');
      expect(colonne(x, 'Synthèse')).toContain('03 Petites réparations');
    });

    it('refuse un poste absent de « Synthèse », sans rien modifier', () => {
      const x = avecVente();
      const avant = JSON.stringify(x.classeurs['id-travaux']!.valeurs);
      const lot = x
        .get({ action: 'lire', jeton: JETON })
        .travaux.Suivi.find((l: unknown[]) => typeof l[0] === 'string' && /^\d/.test(l[0]))[0];
      const r = x.post({
        action: 'modifierTravaux',
        jeton: JETON,
        modif: { sorte: 'supprimerLot', maison: 'achat', lot },
      });
      expect(r.erreur).toBe('structure_inattendue');
      expect(JSON.stringify(x.classeurs['id-travaux']!.valeurs)).toBe(avant);
    });
  });
  describe('pièces jointes des tâches (1.10.0)', () => {
    const avecVente = () => charger({ ...PROPS, ID_TRAVAUX_VENTE: 'id-travaux-vente' });
    const ID = 'tache:' + JSON.stringify(['vente', '02 Jardin', 'Jardin – tâche 1']);
    const nomDe = (x: ReturnType<typeof charger>, id: string) => x.drive.elements.get(id)!.name;
    const chemin = (x: ReturnType<typeof charger>, id: string): string[] => {
      const e = x.drive.elements.get(id)!;
      return e.parents[0] ? [...chemin(x, e.parents[0]), e.name] : [e.name];
    };
    const envoyer = (x: ReturnType<typeof charger>, categorie: string, nom: string, mime: string) => {
      const taille = 2000;
      const d = x.post({ action: 'televerserDebut', jeton: JETON, categorie, nom, mime, taille });
      if (!d.ok) return d;
      return x.post({
        action: 'televerserMorceau',
        jeton: JETON,
        televersement: d.televersement,
        debut: 0,
        donnees: Buffer.from(contenu(taille)).toString('base64'),
      });
    };

    it('liste vide sans rien créer tant qu’aucune pièce n’a été envoyée', () => {
      const x = avecVente();
      const r = x.post({ action: 'piecesTache', jeton: JETON, categorie: ID });
      expect(r).toMatchObject({ ok: true, categorie: { id: ID, genre: 'dossier', fichiers: [] } });
      expect(r.categorie.extensions).toContain('docx');
      expect(x.drive.creations()).toBe(0);
      expect(x.props.DOSSIER_TRAVAUX_VENTE).toBeUndefined();
    });

    it('range une pièce dans <maison>/<poste>/<tâche>, la liste, la sert et la met à la corbeille', () => {
      const x = avecVente();
      const fin = envoyer(x, ID, 'Devis haie.docx', '');
      expect(fin).toMatchObject({ ok: true, termine: true, media: { nom: 'Devis haie.docx' } });
      const e = x.drive.elements.get(fin.media.id)!;
      expect(chemin(x, e.parents[0]!)).toEqual([
        'Mon Drive',
        'Maison',
        'follhome',
        'travaux',
        'Maison vendue',
        '02 Jardin',
        'Jardin – tâche 1',
      ]);
      expect(e.mimeType).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      expect(x.props.DOSSIER_TRAVAUX_VENTE).toBeTruthy();
      const liste = x.post({ action: 'piecesTache', jeton: JETON, categorie: ID });
      expect(liste.categorie.fichiers.map((f: { id: string }) => f.id)).toEqual([fin.media.id]);
      expect(x.get({ action: 'morceau', jeton: JETON, id: fin.media.id, debut: '0', fin: '2000' }).ok).toBe(
        true,
      );
      expect(x.post({ action: 'corbeille', jeton: JETON, id: fin.media.id })).toEqual({ ok: true });
      // Seconde pièce : même dossier, rien de recréé.
      const avant = x.drive.creations();
      envoyer(x, ID, 'Haie.jpg', 'image/jpeg');
      expect(x.drive.creations()).toBe(avant);
    });

    it('utilise le dossier de la maison donné dans les propriétés', () => {
      const x = avecVente();
      const maison = x.drive.ajouter({
        name: 'Maison des Saules',
        parents: [x.drive.dossierClasseurs],
        dossier: true,
        mimeType: DOSSIER,
      });
      x.props.DOSSIER_TRAVAUX_VENTE = maison;
      const fin = envoyer(x, ID, 'Haie.jpg', 'image/jpeg');
      expect(chemin(x, x.drive.elements.get(fin.media.id)!.parents[0]!).slice(-3)).toEqual([
        'Maison des Saules',
        '02 Jardin',
        'Jardin – tâche 1',
      ]);
    });

    it('refuse une tâche inconnue, un format refusé et une maison inconnue', () => {
      const x = avecVente();
      const inconnue = 'tache:' + JSON.stringify(['vente', '02 Jardin', 'Rien']);
      expect(envoyer(x, inconnue, 'a.jpg', 'image/jpeg').erreur).toBe('tache_inconnue');
      expect(envoyer(x, ID, 'a.exe', '').erreur).toBe('extension_refusee');
      expect(envoyer(x, 'tache:["ailleurs","a","b"]', 'a.jpg', 'image/jpeg').erreur).toBe(
        'categorie_inconnue',
      );
      expect(x.post({ action: 'piecesTache', jeton: JETON, categorie: 'visite' }).erreur).toBe(
        'categorie_inconnue',
      );
      expect(x.drive.creations()).toBe(0);
    });

    it('suit le renommage d’une tâche, son changement de poste et le renommage d’un poste', () => {
      const x = avecVente();
      const fin = envoyer(x, ID, 'Haie.jpg', 'image/jpeg');
      const dossierTache = x.drive.elements.get(fin.media.id)!.parents[0]!;
      const r = x.post({
        action: 'modifierTravaux',
        jeton: JETON,
        modif: {
          sorte: 'modifierTache',
          maison: 'vente',
          lot: '02 Jardin',
          poste: 'Jardin – tâche 1',
          nouveauLot: '03 Petites réparations',
          nouveauPoste: 'Tailler la haie',
        },
      });
      expect(r.ok).toBe(true);
      expect(chemin(x, dossierTache).slice(-2)).toEqual(['03 Petites réparations', 'Tailler la haie']);
      x.post({
        action: 'modifierTravaux',
        jeton: JETON,
        modif: {
          sorte: 'modifierLot',
          maison: 'vente',
          lot: '03 Petites réparations',
          nouveauNom: '03 Réparations',
        },
      });
      expect(nomDe(x, x.drive.elements.get(dossierTache)!.parents[0]!)).toBe('03 Réparations');
      const nouvelId = 'tache:' + JSON.stringify(['vente', '03 Réparations', 'Tailler la haie']);
      const liste = x.post({ action: 'piecesTache', jeton: JETON, categorie: nouvelId });
      expect(liste.categorie.fichiers).toHaveLength(1);
    });
  });
  it('répond « noyau_absent » quand Noyau.gs manque, plutôt que « Noyau is not defined »', () => {
    const sortie: string[] = [];
    const ctx = {
      PropertiesService: { getScriptProperties: () => ({ getProperty: () => JETON }) },
      ContentService: {
        MimeType: { JSON: 'json' },
        createTextOutput: (t: string) => ({ setMimeType: () => (sortie.push(t), {}) }),
      },
    };
    vm.createContext(ctx);
    vm.runInContext(readFileSync('apps-script/Code.gs', 'utf8'), ctx);
    (ctx as unknown as Record<string, (a: unknown) => unknown>).doGet!({
      parameter: { action: 'lire', jeton: JETON },
    });
    expect(JSON.parse(sortie[0]!)).toEqual({ ok: false, erreur: 'noyau_absent' });
  });
});
