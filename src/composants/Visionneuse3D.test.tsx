import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerGlbDemo } from '../../fixtures/medias-demo.ts';
import type { OptionsMoteur } from './visionneuse3d/moteur.ts';
import type { Point3, Section } from './visionneuse3d/geometrie.ts';
import Visionneuse3D from './Visionneuse3D.tsx';

// three.js demande WebGL : sous jsdom, le moteur est remplacé par un double qui note les appels.
const moteurs: FauxMoteur[] = [];
let echecChargement = false;
let prochainesVisees: Point3[] = [];

class FauxMoteur {
  options: OptionsMoteur;
  sections: Section[] = [];
  edition: Section | null = null;
  rotation = false;
  recentrages = 0;
  libere = false;
  constructor(_conteneur: HTMLElement, options: OptionsMoteur) {
    this.options = options;
    moteurs.push(this);
  }
  async charger(_source: Blob | string, progression: (p: number) => void) {
    progression(0.42);
    await Promise.resolve();
    if (echecChargement) throw new Error('illisible');
  }
  bornes() {
    return { min: [0, 0, 0] as Point3, max: [10, 6, 8] as Point3 };
  }
  recentrer() {
    this.recentrages++;
  }
  rotationAuto(oui: boolean) {
    this.rotation = oui;
  }
  definirSections(sections: Section[], edition: Section | null) {
    this.sections = sections;
    this.edition = edition;
  }
  preparerAimantation() {}
  rafraichir() {}
  viser() {
    const p = prochainesVisees.shift();
    return p ? { point: p, type: 'sommet' as const } : null;
  }
  projeter(p: Point3) {
    return { x: p[0] * 10, y: p[1] * 10, devant: true };
  }
  liberer() {
    this.libere = true;
  }
}

vi.mock('./visionneuse3d/moteur.ts', () => ({ Moteur3D: FauxMoteur }));

const dernierMoteur = () => moteurs[moteurs.length - 1]!;

async function rendre(cle = 'maquette-1') {
  const blob = new Blob([creerGlbDemo()], { type: 'model/gltf-binary' });
  const rendu = render(<Visionneuse3D source={blob} titre="Maison de démonstration" cle={cle} />);
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  return rendu;
}

beforeEach(() => {
  moteurs.length = 0;
  echecChargement = false;
  prochainesVisees = [];
  localStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

describe('Visionneuse3D', () => {
  it('charge la maquette avec ses commandes et son aide', async () => {
    const blob = new Blob([creerGlbDemo()]);
    render(<Visionneuse3D source={blob} titre="Maison" />);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de la maquette… 0 %');
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    for (const nom of [/Recentrer/, /Rotation auto/, /Coupe/, /Mesure/, /Plein écran/])
      expect(screen.getByRole('button', { name: nom })).toBeEnabled();
    expect(screen.getByText(/Un doigt : tourner · Deux doigts : zoomer et déplacer/)).toBeInTheDocument();
  });

  it('signale clairement un fichier illisible', async () => {
    echecChargement = true;
    render(<Visionneuse3D source={new Blob(['x'])} titre="Maison" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/illisible/);
    expect(screen.getByRole('button', { name: /Coupe/ })).toBeDisabled();
  });

  it('recentre, fait tourner et libère le moteur au démontage', async () => {
    const { unmount } = await rendre();
    fireEvent.click(screen.getByRole('button', { name: /Recentrer/ }));
    expect(dernierMoteur().recentrages).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: /Rotation auto/ }));
    expect(dernierMoteur().rotation).toBe(true);
    unmount();
    expect(dernierMoteur().libere).toBe(true);
  });

  it('passe en plein écran simulé sans API plein écran, et en sort', async () => {
    await rendre();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plein écran' }));
    });
    const quitter = await screen.findByRole('button', { name: /Quitter le plein écran/ });
    expect(screen.getByRole('group', { name: /Maquette 3D/ })).toHaveClass('fixed');
    fireEvent.click(quitter);
    expect(screen.getByRole('group', { name: /Maquette 3D/ })).not.toHaveClass('fixed');
  });

  it('bloque le geste du navigateur (actualisation) pendant un glissement sur la maquette', async () => {
    await rendre();
    const zone = screen.getByTestId('scene-3d').parentElement!;
    const evt = new Event('touchmove', { bubbles: true, cancelable: true });
    zone.dispatchEvent(evt);
    expect(evt.defaultPrevented).toBe(true);
    expect(zone.className).toContain('touch-none');
  });
});

describe('outil de coupe', () => {
  it('crée une coupe horizontale, règle sa hauteur et l’enregistre', async () => {
    await rendre();
    fireEvent.click(screen.getByRole('button', { name: /Coupe/ }));
    fireEvent.click(screen.getByRole('button', { name: /Nouvelle coupe/ }));
    const m = dernierMoteur();
    expect(m.sections).toHaveLength(1);
    expect(m.sections[0]).toMatchObject({ axe: 'y', position: 1.2, active: true });
    expect(m.edition?.id).toBe(m.sections[0]!.id);

    fireEvent.change(screen.getByRole('slider', { name: /Hauteur de la coupe/ }), {
      target: { value: '2.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: /plus 1 cm/ }));
    expect(m.sections[0]!.position).toBeCloseTo(2.51);
    expect(screen.getByText('2,51 m')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Garder l’autre côté/ }));
    expect(m.sections[0]!.inverse).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    expect(m.edition).toBeNull();

    const enregistre = JSON.parse(localStorage.getItem('follhome:maquette:maquette-1')!);
    expect(enregistre.sections[0]).toMatchObject({ axe: 'y', inverse: true, active: true });
  });

  it('désactive et réactive une coupe enregistrée, même après réouverture', async () => {
    const { unmount } = await rendre();
    fireEvent.click(screen.getByRole('button', { name: /Coupe/ }));
    fireEvent.click(screen.getByRole('button', { name: /Nouvelle coupe/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Terminé' }));
    unmount();

    await rendre();
    expect(dernierMoteur().sections).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Coupe/ }));
    const liste = screen.getByRole('list', { name: 'Coupes enregistrées' });
    const case_ = within(liste).getByRole('checkbox', { name: /Horizontale · 1,20 m/ });
    fireEvent.click(case_);
    expect(dernierMoteur().sections[0]!.active).toBe(false);
    fireEvent.click(case_);
    expect(dernierMoteur().sections[0]!.active).toBe(true);

    fireEvent.click(within(liste).getByRole('button', { name: /Supprimer la coupe/ }));
    expect(dernierMoteur().sections).toHaveLength(0);
    expect(localStorage.getItem('follhome:maquette:maquette-1')).toBeNull();
  });

  it('change l’orientation d’une coupe en la remettant au milieu', async () => {
    await rendre();
    fireEvent.click(screen.getByRole('button', { name: /Coupe/ }));
    fireEvent.click(screen.getByRole('button', { name: /Nouvelle coupe/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Verticale X' }));
    expect(dernierMoteur().sections[0]).toMatchObject({ axe: 'x', position: 5 });
  });
});

describe('outil de mesure', () => {
  async function creerCote(a: Point3, b: Point3) {
    prochainesVisees.push(a, b);
    act(() => dernierMoteur().options.surTouche(1, 1));
    act(() => dernierMoteur().options.surTouche(2, 2));
  }

  it('crée une cote en deux touches et affiche sa longueur', async () => {
    await rendre();
    // Hors de l'outil Mesure, une touche ne crée rien.
    prochainesVisees.push([0, 0, 0]);
    act(() => dernierMoteur().options.surTouche(1, 1));
    prochainesVisees = [];

    fireEvent.click(screen.getByRole('button', { name: /Mesure/ }));
    prochainesVisees.push([0, 0, 0]);
    act(() => dernierMoteur().options.surTouche(1, 1));
    expect(screen.getByText('Touchez le second point de la cote.')).toBeInTheDocument();
    prochainesVisees.push([3, 0, 4]);
    act(() => dernierMoteur().options.surTouche(2, 2));

    expect(screen.getByRole('button', { name: 'Cote 1 : 5,00 m' })).toBeInTheDocument();
    expect(screen.getByText(/horizontale 5,00 m · verticale 0,00 m/)).toBeInTheDocument();
    const enregistre = JSON.parse(localStorage.getItem('follhome:maquette:maquette-1')!);
    expect(enregistre.cotes[0]).toMatchObject({ a: [0, 0, 0], b: [3, 0, 4] });
  });

  it('déplace une extrémité avec la poignée, aimantée par le moteur', async () => {
    await rendre();
    fireEvent.click(screen.getByRole('button', { name: /Mesure/ }));
    await creerCote([0, 0, 0], [3, 0, 4]);
    const poignee = screen.getByRole('button', { name: /Déplacer l’extrémité 2 de la cote 1/ });
    fireEvent.pointerDown(poignee, { pointerId: 1, clientX: 30, clientY: 40 });
    expect(screen.getByText(/Le viseur est au-dessus du doigt/)).toBeInTheDocument();
    prochainesVisees.push([6, 0, 8]);
    fireEvent.pointerMove(poignee, { pointerId: 1, clientX: 60, clientY: 80 });
    fireEvent.pointerUp(poignee, { pointerId: 1 });
    expect(screen.getByRole('button', { name: 'Cote 1 : 10,00 m' })).toBeInTheDocument();
  });

  it('efface une cote, puis toutes les cotes après confirmation', async () => {
    await rendre();
    fireEvent.click(screen.getByRole('button', { name: /Mesure/ }));
    await creerCote([0, 0, 0], [1, 0, 0]);
    await creerCote([0, 0, 0], [2, 0, 0]);
    await creerCote([0, 0, 0], [3, 0, 0]);
    fireEvent.click(screen.getByRole('button', { name: 'Effacer cette cote' }));
    expect(screen.queryByRole('button', { name: /Cote 3/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Cote \d/ })).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Effacer toutes les cotes' }));
    expect(screen.getByText('Effacer les 2 cotes de cette maquette ?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Non' }));
    expect(screen.getAllByRole('button', { name: /^Cote \d/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Effacer toutes les cotes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oui, tout effacer' }));
    expect(screen.queryByRole('button', { name: /^Cote \d/ })).not.toBeInTheDocument();
    expect(localStorage.getItem('follhome:maquette:maquette-1')).toBeNull();
  });
});
