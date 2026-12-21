import { describe, expect, it } from 'vitest';
import {
  ajouter,
  annuler,
  creerFichierDessin,
  dessinerOperations,
  etatInitial,
  lireFichierDessin,
  operationsVisibles,
  peutAnnuler,
  peutRetablir,
  retablir,
  serialiser,
  simplifier,
  texteSous,
  toutEffacer,
  type Contexte2D,
  type Operation,
} from './dessin.ts';

const trait = (id: string): Operation => ({
  type: 'crayon',
  id,
  couleur: '#ef4444',
  epaisseur: 4,
  points: [
    { x: 1, y: 2 },
    { x: 30, y: 40 },
  ],
});

const texte = (id: string, contenu = 'Fissure', remplace?: string): Operation => ({
  type: 'texte',
  id,
  couleur: '#ffffff',
  position: { x: 100, y: 50 },
  contenu,
  taille: 20,
  ...(remplace === undefined ? {} : { remplace }),
});

describe('historique', () => {
  it('ajoute, annule et rétablit', () => {
    let e = etatInitial();
    expect(peutAnnuler(e)).toBe(false);
    expect(peutRetablir(e)).toBe(false);
    e = ajouter(e, trait('a'));
    e = ajouter(e, trait('b'));
    expect(peutAnnuler(e)).toBe(true);
    e = annuler(e);
    expect(e.operations.map((o) => o.id)).toEqual(['a']);
    expect(peutRetablir(e)).toBe(true);
    e = retablir(e);
    expect(e.operations.map((o) => o.id)).toEqual(['a', 'b']);
    expect(peutRetablir(e)).toBe(false);
  });

  it('vide la pile « rétablir » après un nouvel ajout', () => {
    let e = ajouter(ajouter(etatInitial(), trait('a')), trait('b'));
    e = annuler(e);
    e = ajouter(e, trait('c'));
    expect(peutRetablir(e)).toBe(false);
    expect(retablir(e)).toBe(e);
    expect(e.operations.map((o) => o.id)).toEqual(['a', 'c']);
  });

  it('ne permet pas d’annuler le dessin repris', () => {
    let e = etatInitial([trait('repris')]);
    expect(peutAnnuler(e)).toBe(false);
    expect(annuler(e)).toBe(e);
    e = ajouter(e, trait('nouveau'));
    e = annuler(e);
    expect(e.operations.map((o) => o.id)).toEqual(['repris']);
  });

  it('« Tout effacer » vide le dessin et s’annule', () => {
    let e = ajouter(ajouter(etatInitial(), trait('a')), trait('b'));
    e = toutEffacer(e, 'x');
    expect(operationsVisibles(e.operations)).toEqual([]);
    expect(toutEffacer(e)).toBe(e); // rien à effacer
    e = annuler(e);
    expect(operationsVisibles(e.operations).map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('modifie et supprime un texte de façon annulable, à la même place', () => {
    let e = ajouter(ajouter(ajouter(etatInitial(), texte('t1')), trait('a')), texte('t2', 'Humidité', 't1'));
    let vis = operationsVisibles(e.operations);
    expect(vis.map((o) => o.id)).toEqual(['t2', 'a']);
    expect(vis[0]).not.toHaveProperty('remplace');
    expect(vis[0]).toMatchObject({ contenu: 'Humidité' });
    e = ajouter(e, texte('t3', '', 't2'));
    vis = operationsVisibles(e.operations);
    expect(vis.map((o) => o.id)).toEqual(['a']);
    e = annuler(annuler(e));
    expect(operationsVisibles(e.operations).map((o) => o.id)).toEqual(['t1', 'a']);
  });

  it('trouve le texte touché', () => {
    const ops = [texte('t1')];
    expect(texteSous(ops, { x: 105, y: 55 })?.id).toBe('t1');
    expect(texteSous(ops, { x: 5, y: 5 })).toBeNull();
  });
});

describe('simplification', () => {
  it('supprime les points trop proches et garde les extrémités', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 0.2, y: 0.1 },
      { x: 0.5, y: 0.5 },
      { x: 5, y: 0 },
      { x: 5.3, y: 0.2 },
      { x: 10, y: 0 },
      { x: 10.4, y: 0.04 },
    ];
    expect(simplifier(pts, 2)).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10.4, y: 0 },
    ]);
  });

  it('arrondit au dixième et garde un simple toucher', () => {
    expect(simplifier([{ x: 1.234, y: 5.678 }])).toEqual([{ x: 1.2, y: 5.7 }]);
    expect(simplifier([])).toEqual([]);
  });
});

describe('fichier de dessin', () => {
  const ops: Operation[] = [
    trait('a'),
    { type: 'droite', id: 'b', couleur: '#22C55E', epaisseur: 3, de: { x: 0, y: 0 }, a: { x: 9, y: 9 } },
    { type: 'fleche', id: 'c', couleur: '#000000', epaisseur: 3, de: { x: 0, y: 0 }, a: { x: 9, y: 9 } },
    { type: 'rectangle', id: 'd', couleur: '#3b82f6', epaisseur: 3, de: { x: 1, y: 1 }, a: { x: 9, y: 5 } },
    { type: 'cercle', id: 'e', couleur: '#facc15', epaisseur: 3, de: { x: 1, y: 1 }, a: { x: 9, y: 5 } },
    texte('f'),
    { type: 'gomme', id: 'g', epaisseur: 12, points: [{ x: 3, y: 3 }] },
  ];

  it('fait l’aller-retour JSON', () => {
    const f = creerFichierDessin({
      original: { id: 'id-1', nom: 'facade.jpg' },
      largeur: 800,
      hauteur: 600,
      operations: ops,
      maintenant: new Date('2026-01-02T10:00:00Z'),
    });
    expect(f.modifieLe).toBe('2026-01-02T10:00:00.000Z');
    const relu = lireFichierDessin(serialiser(f));
    expect(relu).not.toBeNull();
    expect(relu?.original).toEqual({ id: 'id-1', nom: 'facade.jpg' });
    expect(relu?.operations).toHaveLength(ops.length);
    expect(relu?.operations[1]).toMatchObject({ couleur: '#22c55e' });
    expect(relu?.operations[0]).toEqual(ops[0]);
  });

  it('enregistre le dessin résolu (sans « effacer » ni remplacement)', () => {
    const f = creerFichierDessin({
      original: { id: 'x', nom: 'x.jpg' },
      largeur: 10,
      hauteur: 10,
      operations: [trait('a'), { type: 'effacer', id: 'z' }, texte('t'), texte('t2', 'B', 't')],
    });
    expect(f.operations.map((o) => o.id)).toEqual(['t2']);
  });

  const valide = () =>
    creerFichierDessin({ original: { id: 'i', nom: 'n.jpg' }, largeur: 10, hauteur: 10, operations: ops });
  const modifie = (m: (o: Record<string, unknown>) => void) => {
    const o = JSON.parse(serialiser(valide())) as Record<string, unknown>;
    m(o);
    return JSON.stringify(o);
  };
  const premiere = (o: Record<string, unknown>) => (o.operations as Record<string, unknown>[])[0]!;

  it.each([
    ['du texte qui n’est pas du JSON', '{pas du json'],
    ['un tableau', '[]'],
    ['un autre format', modifie((o) => (o.format = 'autre'))],
    ['une autre version', modifie((o) => (o.version = 2))],
    ['une largeur nulle', modifie((o) => (o.largeur = 0))],
    ['une hauteur non entière', modifie((o) => (o.hauteur = 10.5))],
    ['une date invalide', modifie((o) => (o.modifieLe = 'hier'))],
    ['un original sans id', modifie((o) => (o.original = { nom: 'a' }))],
    ['une couleur invalide', modifie((o) => (premiere(o).couleur = 'red'))],
    ['une couleur courte', modifie((o) => (premiere(o).couleur = '#fff'))],
    ['une épaisseur négative', modifie((o) => (premiere(o).epaisseur = -1))],
    ['une épaisseur démesurée', modifie((o) => (premiere(o).epaisseur = 1e9))],
    ['un point non fini', modifie((o) => (premiere(o).points = [{ x: 'a', y: 1 }]))],
    ['un tracé vide', modifie((o) => (premiere(o).points = []))],
    ['un type inconnu', modifie((o) => (premiere(o).type = 'pinceau'))],
    ['des identifiants en double', modifie((o) => (premiere(o).id = 'b'))],
    [
      'trop d’opérations',
      modifie(
        (o) => (o.operations = Array.from({ length: 5001 }, (_, i) => ({ type: 'effacer', id: `e${i}` }))),
      ),
    ],
    [
      'trop de points',
      modifie((o) => (premiere(o).points = Array.from({ length: 20_001 }, () => ({ x: 1, y: 1 })))),
    ],
  ])('rejette %s', (_, texteJson) => {
    expect(lireFichierDessin(texteJson)).toBeNull();
  });

  it('rejette un nombre infini (non représentable en JSON, donc null)', () => {
    expect(lireFichierDessin(modifie((o) => (premiere(o).epaisseur = Infinity)))).toBeNull();
  });
});

describe('rendu', () => {
  function fauxContexte() {
    const appels: string[] = [];
    const etat: Record<string, unknown> = { globalCompositeOperation: 'source-over' };
    const pile: Record<string, unknown>[] = [];
    const methode = (nom: string) => () => {
      appels.push(
        `${nom}${nom === 'stroke' || nom === 'fill' ? `:${String(etat.globalCompositeOperation)}` : ''}`,
      );
    };
    const ctx = new Proxy(etat, {
      get(cible, cle: string) {
        if (cle === 'save')
          return () => {
            pile.push({ ...cible });
            appels.push('save');
          };
        if (cle === 'restore')
          return () => {
            Object.assign(cible, pile.pop());
            appels.push('restore');
          };
        if (cle in cible) return cible[cle];
        return methode(cle);
      },
      set(cible, cle: string, valeur) {
        cible[cle] = valeur;
        appels.push(`${cle}=${String(valeur)}`);
        return true;
      },
    }) as unknown as Contexte2D;
    return { ctx, appels, etat };
  }

  it('la gomme dessine en destination-out, les traits en source-over', () => {
    const { ctx, appels, etat } = fauxContexte();
    dessinerOperations(ctx, [
      trait('a'),
      {
        type: 'gomme',
        id: 'g',
        epaisseur: 10,
        points: [
          { x: 0, y: 0 },
          { x: 5, y: 5 },
        ],
      },
      trait('b'),
    ]);
    expect(appels.filter((a) => a.startsWith('stroke:'))).toEqual([
      'stroke:source-over',
      'stroke:destination-out',
      'stroke:source-over',
    ]);
    expect(etat.globalCompositeOperation).toBe('source-over');
  });

  it('dessine chaque forme', () => {
    const { ctx, appels } = fauxContexte();
    dessinerOperations(ctx, [
      { type: 'cercle', id: 'c', couleur: '#000000', epaisseur: 2, de: { x: 0, y: 0 }, a: { x: 10, y: 4 } },
      {
        type: 'rectangle',
        id: 'r',
        couleur: '#000000',
        epaisseur: 2,
        de: { x: 0, y: 0 },
        a: { x: 10, y: 4 },
      },
      { type: 'fleche', id: 'f', couleur: '#000000', epaisseur: 2, de: { x: 0, y: 0 }, a: { x: 50, y: 0 } },
      texte('t'),
    ]);
    expect(appels).toContain('ellipse');
    expect(appels).toContain('rect');
    expect(appels).toContain('fill:source-over');
    expect(appels).toContain('fillText');
    expect(appels).toContain('strokeText');
  });

  it('n’affiche rien après « Tout effacer »', () => {
    const { ctx, appels } = fauxContexte();
    dessinerOperations(ctx, [trait('a'), { type: 'effacer', id: 'z' }]);
    expect(appels).toEqual([]);
  });
});
