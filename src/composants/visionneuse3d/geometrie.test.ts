import { beforeEach, describe, expect, it } from 'vitest';
import {
  chargerAnnotations,
  choisirAimant,
  composantes,
  enregistrerAnnotations,
  formaterLongueur,
  libelleSection,
  planDeSection,
  pointVisible,
  positionInitiale,
  type Section,
} from './geometrie.ts';

const bornes = {
  min: [-2, 0.5, -3] as [number, number, number],
  max: [2, 6.5, 3] as [number, number, number],
};

describe('longueurs', () => {
  it('formate en mètres avec la virgule française', () => {
    expect(formaterLongueur(3.4219)).toBe('3,42 m');
    expect(formaterLongueur(0.004)).toBe('0,00 m');
    expect(formaterLongueur(12)).toBe('12,00 m');
  });

  it('sépare les composantes horizontale et verticale', () => {
    const c = composantes([0, 0, 0], [3, 4, 4]);
    expect(c.horizontale).toBe(5);
    expect(c.verticale).toBe(4);
  });
});

describe('plans de coupe', () => {
  const s = (modif: Partial<Section>): Section => ({
    id: 's',
    axe: 'y',
    position: 1.5,
    inverse: false,
    active: true,
    ...modif,
  });

  it('garde ce qui est sous la hauteur, ou au-dessus une fois inversé', () => {
    expect(planDeSection(s({}))).toEqual({ normale: [0, -1, 0], constante: 1.5 });
    expect(pointVisible([0, 1, 0], [s({})])).toBe(true);
    expect(pointVisible([0, 2, 0], [s({})])).toBe(false);
    expect(pointVisible([0, 2, 0], [s({ inverse: true })])).toBe(true);
    expect(pointVisible([0, 1, 0], [s({ inverse: true })])).toBe(false);
  });

  it('ignore les coupes désactivées et cumule les autres', () => {
    expect(pointVisible([0, 2, 0], [s({ active: false })])).toBe(true);
    const verticale = s({ axe: 'x', position: 0 });
    expect(pointVisible([1, 1, 0], [s({}), verticale])).toBe(false);
    expect(pointVisible([-1, 1, 0], [s({}), verticale])).toBe(true);
  });

  it('se nomme par sa distance au bas de la maquette', () => {
    expect(libelleSection(s({ position: 1.7 }), bornes)).toBe('Horizontale · 1,20 m');
    expect(positionInitiale('y', bornes)).toBeCloseTo(1.7);
    expect(positionInitiale('x', bornes)).toBe(0);
  });
});

describe('aimantation', () => {
  it('préfère un sommet proche, puis une arête, puis la surface', () => {
    const surface: [number, number, number] = [0, 0, 0];
    const sommet = { type: 'sommet' as const, point: [1, 1, 1] as [number, number, number], ecart: 20 };
    const arete = { type: 'arete' as const, point: [2, 2, 2] as [number, number, number], ecart: 3 };
    expect(choisirAimant([arete, sommet], surface)).toEqual({ point: [1, 1, 1], type: 'sommet' });
    expect(choisirAimant([arete, { ...sommet, ecart: 40 }], surface)).toEqual({
      point: [2, 2, 2],
      type: 'arete',
    });
    expect(choisirAimant([{ ...arete, ecart: 30 }], surface)).toEqual({ point: surface, type: 'surface' });
    expect(choisirAimant([], null)).toBeNull();
  });

  it('prend le sommet le plus proche', () => {
    const r = choisirAimant(
      [
        { type: 'sommet', point: [1, 0, 0], ecart: 12 },
        { type: 'sommet', point: [2, 0, 0], ecart: 4 },
      ],
      null,
    );
    expect(r?.point).toEqual([2, 0, 0]);
  });
});

describe('enregistrement sur l’appareil', () => {
  beforeEach(() => localStorage.clear());

  it('relit ce qui a été enregistré et écarte le reste', () => {
    enregistrerAnnotations('m1', {
      sections: [{ id: 's', axe: 'y', position: 1, inverse: false, active: true }],
      cotes: [{ id: 'c', a: [0, 0, 0], b: [1, 0, 0] }],
    });
    expect(chargerAnnotations('m1').cotes).toHaveLength(1);
    expect(chargerAnnotations('m2')).toEqual({ sections: [], cotes: [] });

    localStorage.setItem(
      'follhome:maquette:m3',
      JSON.stringify({ sections: [{ id: 1 }], cotes: [{ id: 'c', a: [0, 0], b: [1, 0, 0] }] }),
    );
    expect(chargerAnnotations('m3')).toEqual({ sections: [], cotes: [] });
    localStorage.setItem('follhome:maquette:m4', '{pas du json');
    expect(chargerAnnotations('m4')).toEqual({ sections: [], cotes: [] });
  });

  it('efface la clé quand il ne reste rien', () => {
    enregistrerAnnotations('m1', { sections: [], cotes: [{ id: 'c', a: [0, 0, 0], b: [1, 0, 0] }] });
    enregistrerAnnotations('m1', { sections: [], cotes: [] });
    expect(localStorage.getItem('follhome:maquette:m1')).toBeNull();
  });
});
