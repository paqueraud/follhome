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

/** Cellules contenant une formule, par onglet : « ligne:colonne » (base 1). */
type Formules = Record<string, Set<string>>;

/** Formats de nombre simulés : « onglet!ligne:colonne » → format. */
const formats: Record<string, string> = { 'Synthèse!24:2': '0.00%', 'Synthèse!26:2': '0.000%' };

function fauxClasseur(onglets: Record<string, Grille>, formules: Formules = {}) {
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
  return { getSpreadsheetTimeZone: () => 'Europe/Paris', getSheets: () => feuilles, valeurs, formules: f };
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
    'id-travaux': fauxClasseur(demo.travaux),
  };
  let verrouille = false;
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
    classeurs,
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
});
