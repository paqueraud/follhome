import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FichierDessin } from '../noyau/dessin.ts';
import EditeurDessin from './EditeurDessin.tsx';

// jsdom n'a ni canvas 2D, ni createImageBitmap, ni ResizeObserver : on les simule.
function fauxContexte() {
  const cible: Record<string, unknown> = {};
  return new Proxy(cible, {
    get(c, cle: string) {
      if (cle in c) return c[cle];
      if (cle === 'measureText') return (t: string) => ({ width: t.length * 10 });
      return () => undefined;
    },
    set(c, cle: string, valeur) {
      c[cle] = valeur;
      return true;
    },
  });
}

class FauxResizeObserver {
  constructor(private readonly rappel: ResizeObserverCallback) {}
  observe() {
    this.rappel([], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
}

// Zone de 400 × 300 px ; image de 800 × 600 : vue ajustée à l'échelle 0,5, sans décalage.
const RECT = { left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, x: 0, y: 0, toJSON() {} };

describe('EditeurDessin', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => fauxContexte() as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (rappel, type) {
      rappel(new Blob(['jpeg'], { type: type ?? 'image/png' }));
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(RECT as DOMRect);
    vi.stubGlobal('ResizeObserver', FauxResizeObserver);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.resolve({ width: 800, height: 600, close: () => undefined })),
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function rendre(props: Partial<Parameters<typeof EditeurDessin>[0]> = {}) {
    const onEnregistrer = vi.fn<(r: { image: Blob; dessin: FichierDessin }) => Promise<void>>(() =>
      Promise.resolve(),
    );
    const onFermer = vi.fn();
    render(
      <EditeurDessin
        image={new Blob(['png'], { type: 'image/png' })}
        titre="facade.jpg"
        original={{ id: 'fichier-1', nom: 'facade.jpg' }}
        onEnregistrer={onEnregistrer}
        onFermer={onFermer}
        {...props}
      />,
    );
    await waitFor(() => expect(screen.queryByText('Chargement de l’image…')).not.toBeInTheDocument());
    const zone = screen.getByRole('application', { name: /Zone de dessin/ });
    return { zone, onEnregistrer, onFermer };
  }

  function tracer(zone: HTMLElement, de: [number, number], a: [number, number], id = 1) {
    fireEvent.pointerDown(zone, { pointerId: id, pointerType: 'touch', clientX: de[0], clientY: de[1] });
    fireEvent.pointerMove(zone, {
      pointerId: id,
      pointerType: 'touch',
      clientX: (de[0] + a[0]) / 2,
      clientY: (de[1] + a[1]) / 2,
    });
    fireEvent.pointerMove(zone, { pointerId: id, pointerType: 'touch', clientX: a[0], clientY: a[1] });
    fireEvent.pointerUp(zone, { pointerId: id, pointerType: 'touch', clientX: a[0], clientY: a[1] });
  }

  const outil = (nom: string) => screen.getByRole('button', { name: nom });

  it('choisit un outil (aria-pressed)', async () => {
    await rendre();
    expect(outil('Crayon')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(outil('Rectangle'));
    expect(outil('Rectangle')).toHaveAttribute('aria-pressed', 'true');
    expect(outil('Crayon')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Couleur bleu' }));
    expect(screen.getByRole('button', { name: 'Couleur bleu' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('un tracé ajoute une opération ; annuler et rétablir', async () => {
    await rendre();
    const annulerBtn = screen.getByRole('button', { name: 'Annuler' });
    const retablirBtn = screen.getByRole('button', { name: 'Rétablir' });
    expect(annulerBtn).toBeDisabled();
    expect(retablirBtn).toBeDisabled();
    tracer(screen.getByRole('application'), [50, 50], [150, 120]);
    expect(annulerBtn).toBeEnabled();
    fireEvent.click(annulerBtn);
    expect(annulerBtn).toBeDisabled();
    expect(retablirBtn).toBeEnabled();
    fireEvent.click(retablirBtn);
    expect(annulerBtn).toBeEnabled();
    expect(retablirBtn).toBeDisabled();
  });

  it('un toucher de forme sans déplacement n’ajoute rien', async () => {
    const { zone } = await rendre();
    fireEvent.click(outil('Droite'));
    tracer(zone, [50, 50], [50, 50]);
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
  });

  it('deux doigts zooment au lieu de dessiner', async () => {
    const { zone } = await rendre();
    fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
    fireEvent.pointerDown(zone, { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 100 });
    fireEvent.pointerMove(zone, { pointerId: 2, pointerType: 'touch', clientX: 300, clientY: 100 });
    fireEvent.pointerUp(zone, { pointerId: 2, pointerType: 'touch' });
    fireEvent.pointerUp(zone, { pointerId: 1, pointerType: 'touch' });
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
  });

  it('ajoute un texte via le champ, puis le modifie', async () => {
    const { zone, onEnregistrer } = await rendre();
    fireEvent.click(outil('Texte'));
    fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 50 });
    fireEvent.pointerUp(zone, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 50 });
    const champ = screen.getByRole('textbox', { name: 'Texte à ajouter' });
    fireEvent.change(champ, { target: { value: 'Fissure' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeEnabled();

    // Toucher le texte existant : modification.
    fireEvent.pointerDown(zone, { pointerId: 2, pointerType: 'touch', clientX: 105, clientY: 55 });
    fireEvent.pointerUp(zone, { pointerId: 2, pointerType: 'touch', clientX: 105, clientY: 55 });
    const modif = screen.getByRole('textbox', { name: 'Texte modifié' });
    expect(modif).toHaveValue('Fissure');
    fireEvent.change(modif, { target: { value: 'Grosse fissure' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(onEnregistrer).toHaveBeenCalledTimes(1));
    const { dessin } = onEnregistrer.mock.calls[0]![0];
    expect(dessin.operations).toHaveLength(1);
    expect(dessin.operations[0]).toMatchObject({
      type: 'texte',
      contenu: 'Grosse fissure',
      position: { x: 200, y: 100 },
    });
  });

  it('avant de valider un texte : le placer au doigt, choisir sa taille et sa couleur', async () => {
    const { zone, onEnregistrer } = await rendre();
    fireEvent.click(outil('Texte'));
    fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 50 });
    fireEvent.pointerUp(zone, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 50 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Texte à ajouter' }), { target: { value: 'Ici' } });
    expect(screen.getByTestId('cadre-texte')).toBeInTheDocument();

    // Glisser : le texte suit le doigt (vue à l'échelle 0,5 : 40 px d'écran = 80 px d'image).
    fireEvent.pointerDown(zone, { pointerId: 2, pointerType: 'touch', clientX: 300, clientY: 300 });
    fireEvent.pointerMove(zone, { pointerId: 2, pointerType: 'touch', clientX: 320, clientY: 310 });
    fireEvent.pointerMove(zone, { pointerId: 2, pointerType: 'touch', clientX: 340, clientY: 320 });
    fireEvent.pointerUp(zone, { pointerId: 2, pointerType: 'touch', clientX: 340, clientY: 320 });
    expect(screen.getByTestId('cadre-texte').style.left).toBe(`${280 * 0.5 - 4}px`);

    // Toucher ailleurs : le texte y vient, sans rien dessiner.
    fireEvent.pointerDown(zone, { pointerId: 3, pointerType: 'touch', clientX: 20, clientY: 30 });
    fireEvent.pointerUp(zone, { pointerId: 3, pointerType: 'touch', clientX: 20, clientY: 30 });

    fireEvent.change(screen.getByRole('slider', { name: 'Taille du texte' }), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Texte plus grand' }));
    fireEvent.click(screen.getByRole('button', { name: 'Texte bleu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(screen.queryByTestId('cadre-texte')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(onEnregistrer).toHaveBeenCalledTimes(1));
    const { dessin } = onEnregistrer.mock.calls[0]![0];
    expect(dessin.operations).toEqual([
      expect.objectContaining({
        type: 'texte',
        contenu: 'Ici',
        position: { x: 40, y: 60 },
        taille: 120,
        couleur: '#3b82f6',
      }),
    ]);
  });

  it('demande confirmation avant de fermer un dessin modifié', async () => {
    const { zone, onFermer } = await rendre();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onFermer).toHaveBeenCalledTimes(1); // rien de modifié : fermeture directe

    tracer(zone, [10, 10], [80, 80]);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onFermer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Fermer sans enregistrer ?');
    fireEvent.click(screen.getByRole('button', { name: 'Continuer le dessin' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fermer sans enregistrer' }));
    expect(onFermer).toHaveBeenCalledTimes(2);
  });

  it('enregistre un JPEG et le dessin en coordonnées de l’image', async () => {
    let terminer: () => void = () => undefined;
    const { zone, onEnregistrer, onFermer } = await rendre();
    onEnregistrer.mockImplementation(() => new Promise<void>((r) => (terminer = r)));
    fireEvent.click(outil('Rectangle'));
    tracer(zone, [50, 40], [150, 140]);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const enCours = await screen.findByRole('button', { name: 'Enregistrement…' });
    expect(enCours).toBeDisabled();
    expect(onEnregistrer).toHaveBeenCalledTimes(1);
    const { image, dessin } = onEnregistrer.mock.calls[0]![0];
    expect(image).toBeInstanceOf(Blob);
    expect(image.type).toBe('image/jpeg');
    expect(dessin.format).toBe('follhome-dessin');
    expect(dessin.original).toEqual({ id: 'fichier-1', nom: 'facade.jpg' });
    expect(dessin.largeur).toBe(800);
    expect(dessin.hauteur).toBe(600);
    expect(dessin.operations).toHaveLength(1);
    expect(dessin.operations[0]).toMatchObject({
      type: 'rectangle',
      de: { x: 100, y: 80 },
      a: { x: 300, y: 280 },
    });
    await act(async () => terminer());
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
    // Enregistré : la fermeture ne demande plus de confirmation.
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onFermer).toHaveBeenCalledTimes(1);
  });

  it('affiche l’erreur d’enregistrement', async () => {
    const { zone, onEnregistrer } = await rendre();
    onEnregistrer.mockRejectedValue(new Error('Drive indisponible'));
    tracer(zone, [10, 10], [80, 80]);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Drive indisponible');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
  });

  it('reprend un dessin existant sans pouvoir l’annuler, et « Tout effacer » s’annule', async () => {
    await rendre({
      initial: [
        {
          type: 'droite',
          id: 'ancien',
          couleur: '#ef4444',
          epaisseur: 4,
          de: { x: 0, y: 0 },
          a: { x: 100, y: 100 },
        },
      ],
    });
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Tout effacer' }));
    expect(screen.getByRole('button', { name: 'Tout effacer' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: 'Tout effacer' })).toBeEnabled();
  });
});
