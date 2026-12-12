// Teste apps-script/Code.gs + Noyau.gs en Node, avec de faux services Google.
// Les classeurs simulés viennent du jeu de démonstration (dates converties en objets Date,
// comme le renvoie getValues()).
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

function fauxClasseur(onglets: Record<string, Grille>) {
  return {
    getSpreadsheetTimeZone: () => 'Europe/Paris',
    getSheets: () =>
      Object.entries(onglets).map(([nom, g]) => ({
        getName: () => nom,
        getDataRange: () => ({ getValues: () => versValeursSheets(g) }),
      })),
  };
}

function charger(proprietes: Record<string, string>) {
  // Le jeu brut contient « Charges » et les revenus : c'est au script de les filtrer.
  const demo = creerReponseDemo('2027-01-13', { revenus: true });
  const classeurs: Record<string, ReturnType<typeof fauxClasseur>> = {
    'id-principal': fauxClasseur({ ...demo.principal, Frise: [['ignorée']] }),
    'id-travaux': fauxClasseur(demo.travaux),
  };
  const props = { ...proprietes };
  const cache = new Map<string, string>();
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
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => cache.get(k) ?? null,
        getAll: (ks: string[]) =>
          Object.fromEntries(ks.filter((k) => cache.has(k)).map((k) => [k, cache.get(k)])),
        putAll: (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => cache.set(k, v)),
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
    },
    Logger: { log: () => {} },
  };
  vm.createContext(contexte);
  vm.runInContext(readFileSync('apps-script/Noyau.gs', 'utf8'), contexte);
  vm.runInContext(readFileSync('apps-script/Code.gs', 'utf8'), contexte);
  const appeler = (fn: 'doGet' | 'doPost', arg: unknown) => {
    const sortie = (contexte as unknown as Record<string, (a: unknown) => { texte: string }>)[fn]!(arg);
    return JSON.parse(sortie.texte);
  };
  return {
    get: (parametres: Record<string, string>) => appeler('doGet', { parameter: parametres }),
    post: (corps: unknown) => appeler('doPost', { postData: { contents: JSON.stringify(corps) } }),
    props,
    cache,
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
    it('un POST sans jeton ou mal formé', () => {
      expect(s.post({ action: 'ecrire' }).erreur).toBe('jeton_invalide');
      expect(s.post({ action: 'ecrire', jeton: JETON }).erreur).toBe('ecriture_pas_encore_disponible');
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
});
